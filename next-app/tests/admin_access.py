"""Teste de /admin com Next isolado e contas simuladas.

Rode npm run test:admin-access em next-app. Requer Node e Playwright com Edge.
O teste prepara uma cópia local e nunca usa a sessão ou o banco de produção.
"""
import base64
import json
import os
import shutil
import socket
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

app = Path(__file__).resolve().parents[1]
roles = {"viewer": "user", "creator": "creator", "manager": "admin"}


def encode(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")


def session(account):
    exp = int(time.time()) + 3600
    user = {"id": account, "aud": "authenticated", "user_metadata": {"full_name": account}}
    token = ".".join([encode({"alg": "HS256", "typ": "JWT"}), encode({"sub": account, "exp": exp}), "dGVzdA"])
    return {
        "access_token": token, "refresh_token": account, "expires_in": 3600,
        "expires_at": exp, "token_type": "bearer", "user": user,
    }


sessions = {name: session(name) for name in roles}


class Provider(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, payload=None, status=200):
        body = json.dumps(payload).encode() if status != 204 else b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", self.headers.get("Access-Control-Request-Headers", "*"))
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        if body:
            try:
                self.wfile.write(body)
            except ConnectionError:
                # Navigation or page cleanup can cancel an in-flight request.
                pass

    def account(self):
        header = self.headers.get("Authorization")
        return next((name for name, value in sessions.items()
                     if header == "Bearer " + value["access_token"]), None)

    def do_OPTIONS(self):
        self.reply(status=204)

    def do_GET(self):
        path = urlsplit(self.path).path
        account = self.account()
        if path == "/auth/v1/user" and account:
            return self.reply(sessions[account]["user"])
        if path == "/rest/v1/projections":
            return self.reply([])
        self.reply({}, 404)

    def do_POST(self):
        path = urlsplit(self.path).path
        account = self.account()
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if path == "/rest/v1/rpc/fc_role":
            return self.reply(roles.get(account, "user"))
        if path == "/rest/v1/rpc/fc_staff_list":
            self.server.staff_accounts.append(account)
            if account != "manager":
                return self.reply({"message": "Restrito"}, 403)
        self.reply([])


def clear_layout(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def home(page, base, action):
    action.click()
    expect(page.get_by_role("button", name="Criar projeção", exact=True).first).to_be_visible()
    assert not urlsplit(page.url).path.startswith("/admin")
    assert page.url.startswith(base)


def visit(browser, base, width, account=None, legacy=False):
    page = browser.new_page(viewport={"width": width, "height": 844},
                            is_mobile=width < 768, has_touch=width < 768)
    try:
        if account:
            page.context.add_cookies([{
                "name": "sb-127-auth-token",
                "value": "base64-" + encode(sessions[account]),
                "url": base,
            }])
        url = base + ("/#/admin/2027/Bahia" if legacy else "/admin?temporada=2027&equipe=Bahia")
        response = page.goto(url, wait_until="domcontentloaded", timeout=60000)
        assert response and response.ok
        if account == "manager":
            expect(page.get_by_role("heading", name="Administração", exact=True)).to_be_visible()
            expect(page.get_by_role("heading", name="Criadores", exact=True)).to_be_visible()
            expect(page.get_by_text("Nenhum criador cadastrado.", exact=True)).to_be_visible()
        elif account:
            notice = page.locator("main section.admin-restriction:visible")
            expect(notice.get_by_role("heading", name="Acesso restrito", exact=True)).to_be_visible()
            expect(notice.get_by_text("Só administradores podem acessar esta área.", exact=True)).to_be_visible()
            expect(page.get_by_role("heading", name="Criadores", exact=True)).to_have_count(0)
            expect(page.get_by_role("button", name="Criar projeção", exact=True)).to_have_count(0)
            assert (urlsplit(page.url).fragment.startswith("/admin/") if legacy
                    else urlsplit(page.url).path == "/admin")
            clear_layout(page)
            if not legacy:
                expect(notice.get_by_role("button", name="Sair", exact=True)).to_be_visible()
            role = "button" if legacy else "link"
            home(page, base, notice.get_by_role(role, name="Voltar às projeções", exact=True))
        else:
            expect(page.get_by_text("Entre com uma conta administradora para acessar esta área.", exact=True)).to_be_visible()
            expect(page.get_by_role("button", name="Entrar com Google", exact=True)).to_be_visible()
            home(page, base, page.get_by_role("link", name="Voltar às projeções", exact=True))
        clear_layout(page)
        print(f"{width} px: {account or 'visitante'} {'via link antigo ' if legacy else ''}OK", flush=True)
    finally:
        page.close()


def available_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


with tempfile.TemporaryDirectory(prefix=".admin-access-", dir=app) as folder, \
        ThreadingHTTPServer(("127.0.0.1", 0), Provider) as api, sync_playwright() as playwright:
    api.staff_accounts = []
    threading.Thread(target=api.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{available_port()}"
    port = urlsplit(base).port
    project = Path(folder)
    subprocess.run(["node", "fixture.mjs"], cwd=app, check=True)
    subprocess.run(["node", "generate-ui.mjs"], cwd=app, check=True)
    for folder_name in ("app", "auth", "ui", "public", "generated-ui"):
        shutil.copytree(app / folder_name, project / folder_name)
    for file_name in ("next.config.mjs", "package.json", "proxy.ts", "tsconfig.json"):
        shutil.copy(app / file_name, project / file_name)
    env = dict(os.environ, SITE_URL=base, NEXT_TELEMETRY_DISABLED="1", PROJETA_PUBLIC_RPC="0",
               NEXT_PUBLIC_SUPABASE_URL=f"http://127.0.0.1:{api.server_port}",
               NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="sb_publishable_admin_access_test")
    cli = app / "node_modules" / "next" / "dist" / "bin" / "next"
    subprocess.run(["node", str(cli), "build"], cwd=project, env=env, check=True)
    server = subprocess.Popen(["node", str(cli), "start", "-H", "127.0.0.1", "-p", str(port)],
                              cwd=project, env=env)
    try:
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            assert server.poll() is None, "Next encerrou antes do teste"
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=0.5):
                    break
            except OSError:
                time.sleep(0.1)
        else:
            raise TimeoutError("Next não abriu a porta de teste")
        browser = playwright.chromium.launch(channel="msedge" if os.name == "nt" else None)
        expect.set_options(timeout=15000)
        for width in (1366, 390):
            for account in (None, "viewer", "creator", "manager"):
                visit(browser, base, width, account)
            visit(browser, base, width, "creator", legacy=True)
        assert api.staff_accounts and set(api.staff_accounts) == {"manager"}, api.staff_accounts
        browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
        api.shutdown()
