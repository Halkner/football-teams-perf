"""Testa a CSP aplicada em um build do Next.

O modo local inclui a gravação pela Server Action com Supabase simulado.
O modo remoto usa PROJETA_CSP_PREVIEW_URL e PROJETA_CSP_SUPABASE_ORIGIN.
PROJETA_CSP_COOKIE_JAR pode apontar para um cookie jar da prévia autorizada.
"""
import http.cookiejar
import json
import os
import re
import shutil
import socket
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

from details import picks
from saving import PLAN_ID, PUBLIC_ID, STAMP, button, mock_session, review, start_editor


APP = Path(__file__).resolve().parents[1]
TEAM = "Flamengo"
TITLE = "Projeção da prévia CSP"


def projection(title, votes):
    return dict(id=PLAN_ID, team=TEAM, season=2027, name=title, created_at=STAMP,
                predictions=[dict(opponent=key.rsplit("/", 1)[0], venue=key.rsplit("/", 1)[1], result=vote)
                             for key, vote in votes.items()])


class Fixture:
    def __init__(self, local):
        self.local = local
        self.session = mock_session()
        self.plan = None if local else projection(TITLE, picks(TEAM, "V"))
        self.public = []
        self.saved = False

    def auth(self):
        return "Bearer " + self.session["access_token"]

    def rest(self, path, authorization, args):
        own = authorization == self.auth()
        if path in ("/auth/v1/user", "/rest/v1/rpc/fc_role"):
            if path.endswith("/user"):
                return (200, self.session["user"]) if own else (401, {"message": "Sessão ausente"})
            return 200, "creator" if own else "user"
        if path == "/rest/v1/projections":
            return 200, [self.plan] if own and self.plan else []
        if path.endswith("/fc_save_plan_versioned"):
            assert own and self.local
            assert args["p_team"] == TEAM and args["p_title"] == TITLE
            assert args["p_picks"] == picks(TEAM, "V")
            self.plan = projection(TITLE, args["p_picks"])
            self.saved = True
            return 200, dict(id=PLAN_ID, createdAt=STAMP, updatedAt=None)
        if path.endswith("/fc_publish"):
            assert own and self.plan and args["p_source"] == PLAN_ID
            self.public = [dict(version=PUBLIC_ID, creator_id="a" * 64, byline="Criador de teste",
                                team=TEAM, season=2027, title=TITLE, picks=picks(TEAM, "V"),
                                preferred=True, pinned=False, published_at=STAMP)]
            return 200, PUBLIC_ID
        if path.endswith("/fc_my_publications"):
            return 200, [dict(item, source=PLAN_ID) for item in self.public] if own else []
        if path.endswith("/fc_author_profile"):
            return 200, {"name": "Criador de teste"} if own else None
        if path.endswith("/fc_public_details"):
            return 200, {"verified": True}
        if path.endswith(("/fc_publications", "/fc_catalog", "/fc_public_plan")):
            return 200, self.public
        if path.endswith("/fc_calendar"):
            return 404, {}
        return 200, []


class Provider(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def respond(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        status, body = self.server.fixture.rest(urlsplit(self.path).path, self.headers.get("Authorization"),
                                                json.loads(raw) if raw else {})
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    do_GET = respond
    do_POST = respond


def prepare_browser(page, origin, provider, fixture):
    def handle(route):
        request = route.request
        if request.url.startswith(origin + "/"):
            headers = {"x-vercel-skip-toolbar": "1", **request.headers} if not fixture.local else request.headers
            route.continue_(headers=headers)
            return
        if not request.url.startswith(provider + "/"):
            route.abort()
            return
        path = urlsplit(request.url).path
        if path == "/auth/v1/authorize":
            query = parse_qs(urlsplit(request.url).query)
            assert query["provider"] == ["google"]
            assert query["code_challenge_method"][0].lower() == "s256"
            assert query["code_challenge"][0]
            route.fulfill(status=302, headers={"Location": origin + "/?code=csp-fixture"})
        elif path == "/auth/v1/token":
            assert request.post_data_json["code_verifier"]
            route.fulfill(json=fixture.session)
        else:
            status, value = fixture.rest(path, request.headers.get("authorization"), request.post_data_json or {})
            route.fulfill(status=status, json=value)

    page.route("**/*", handle)
    page.add_init_script("""window.cspViolations = [];
      document.addEventListener('securitypolicyviolation', event => {
        if (event.disposition === 'enforce') window.cspViolations.push(event.effectiveDirective);
      });""")


def check_policy(response):
    assert response and response.ok, response.status if response else "sem resposta"
    policy = response.headers.get("content-security-policy", "")
    scripts = next((item for item in policy.split("; ") if item.startswith("script-src ")), "")
    nonce = re.search(r"'nonce-([^']+)'", scripts)
    assert nonce and "'strict-dynamic'" in scripts
    assert "'unsafe-inline'" not in scripts and "'unsafe-eval'" not in scripts
    assert "object-src 'none'" in policy and "frame-ancestors 'none'" in policy
    assert "no-store" in response.headers.get("cache-control", "")
    return nonce[1]


def check_scripts(page, nonce):
    inline_nonces = page.locator("script:not([src])").evaluate_all(
        "scripts => scripts.filter(script => script.textContent.includes('self.__next_f')).map(script => script.nonce)"
    )
    assert inline_nonces and all(value == nonce for value in inline_nonces)
    assert page.evaluate("window.cspViolations") == []


def add_preview_cookie(context, origin):
    jar_path = os.getenv("PROJETA_CSP_COOKIE_JAR")
    if not jar_path:
        return
    jar = http.cookiejar.MozillaCookieJar(jar_path)
    jar.load(ignore_discard=True)
    host = urlsplit(origin).hostname
    cookies = [dict(name=c.name, value=c.value, domain=host, path=c.path, secure=True, httpOnly=True)
               for c in jar if c.domain.lstrip(".") == host]
    assert cookies, "Cookie de acesso à prévia ausente"
    context.add_cookies(cookies)


def visit(browser, origin, provider, width, api=None):
    fixture = Fixture(local=api is not None)
    if api:
        api.fixture = fixture
    page = browser.new_page(viewport={"width": width, "height": 844},
                            is_mobile=width < 768, has_touch=width < 768)
    page.set_default_timeout(15000)
    add_preview_cookie(page.context, origin)
    prepare_browser(page, origin, provider, fixture)
    try:
        first = check_policy(page.goto(origin + "/", wait_until="domcontentloaded"))
        expect(page.locator("#root main")).to_be_visible()
        check_scripts(page, first)
        second = check_policy(page.reload(wait_until="domcontentloaded"))
        assert second != first
        expect(page.locator("#root main")).to_be_visible()

        start_editor(page, "Rascunho CSP no dispositivo")
        expect(review(page).get_by_text("Neste dispositivo", exact=True)).to_be_visible()
        button(page, "Salvar e ver simulação").click()
        expect(page.get_by_text("Simulação salva neste navegador.", exact=True)).to_be_visible()
        assert page.evaluate("window.cspViolations") == []

        button(page, "Entrar com Google").click()
        expect(button(page, "Sair")).to_be_visible()
        assert page.evaluate("window.cspViolations") == []

        if fixture.local:
            button(page, "Projeta FC").click()
            start_editor(page, TITLE)
            sheet = review(page)
            expect(sheet.get_by_text("Na sua conta", exact=True)).to_be_visible()
            button(sheet, "Salvar projeção").click()
            expect(page.get_by_text("Projeção salva na sua conta.", exact=False)).to_be_visible()
            assert fixture.saved and not fixture.public

        button(page, "Minhas projeções").click()
        card = page.locator(".projection-card").filter(has_text=TITLE)
        button(card, "Ações de " + TITLE).click()
        actions = page.get_by_role("dialog", name="Ações de " + TITLE)
        button(actions, "Publicar").click()
        preview = page.get_by_role("dialog", name="Prévia da publicação")
        expect(preview.get_by_text("Versão pública", exact=True)).to_be_visible()
        button(preview, "Confirmar publicação").click()
        expect(card.get_by_text("Publicada", exact=True)).to_be_visible()
        assert fixture.public[0]["title"] == TITLE
        assert page.evaluate("window.cspViolations") == []
        print(f"{width} px: CSP aplicada, login simulado, editor e publicação OK", flush=True)
    finally:
        page.close()


def local_preview(browser, validate=visit, environment=None):
    with tempfile.TemporaryDirectory(prefix=".csp-preview-", dir=APP) as folder, \
            ThreadingHTTPServer(("127.0.0.1", 0), Provider) as api:
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        origin = f"http://127.0.0.1:{port}"
        provider = f"http://127.0.0.1:{api.server_port}"
        project = Path(folder)
        env = dict(os.environ, SITE_URL=origin, NEXT_TELEMETRY_DISABLED="1", PROJETA_PUBLIC_RPC="0",
                   NEXT_PUBLIC_SUPABASE_URL=provider, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="sb_publishable_csp_fixture")
        env.update(environment or {})
        subprocess.run(["node", "fixture.mjs"], cwd=APP, check=True)
        subprocess.run(["node", "generate-ui.mjs"], cwd=APP, check=True)
        for name in ("app", "auth", "ui", "public", "generated-ui"):
            shutil.copytree(APP / name, project / name)
        for name in ("next.config.mjs", "package.json", "proxy.ts", "tsconfig.json"):
            shutil.copy(APP / name, project / name)
        cli = str(APP / "node_modules" / "next" / "dist" / "bin" / "next")
        subprocess.run(["node", cli, "build"], cwd=project, env=env, check=True)
        provider_thread = threading.Thread(target=api.serve_forever, daemon=True)
        provider_thread.start()
        server = subprocess.Popen(["node", cli, "start", "-H", "127.0.0.1", "-p", str(port)], cwd=project, env=env)
        try:
            for _ in range(120):
                if server.poll() is not None:
                    raise RuntimeError("A prévia local encerrou")
                try:
                    with socket.create_connection(("127.0.0.1", port), timeout=0.25):
                        break
                except OSError:
                    time.sleep(0.1)
            else:
                raise RuntimeError("A prévia local não abriu")
            for width in (1366, 390):
                validate(browser, origin, provider, width, api)
        finally:
            server.terminate()
            server.wait(timeout=10)
            api.shutdown()
            provider_thread.join()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge" if os.name == "nt" else None)
        remote = os.getenv("PROJETA_CSP_PREVIEW_URL", "").rstrip("/")
        if remote:
            provider = os.environ["PROJETA_CSP_SUPABASE_ORIGIN"].rstrip("/")
            assert urlsplit(remote).hostname.endswith(".vercel.app")
            assert urlsplit(provider).hostname.endswith(".supabase.co")
            for width in (1366, 390):
                visit(browser, remote, provider, width)
        else:
            local_preview(browser)
