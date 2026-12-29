"""Jornadas do editor e da publicação em 390 e 1366 px.

Execute com Next em :3187 e Vite em :5187. Usa Edge e simula o Supabase no
navegador. A sessão e a publicação de teste não acessam contas reais.
"""
import base64
import json
import os
import re
import time
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

NEXT = os.getenv("PROJETA_NEXT_URL", "http://127.0.0.1:3187")
VITE = os.getenv("PROJETA_VITE_URL", "http://localhost:5187")
for origin in (NEXT, VITE):
    assert urlparse(origin).hostname in ("localhost", "127.0.0.1"), origin

PLAN_ID = "11111111-1111-4111-8111-111111111111"
PUBLIC_ID = "22222222-2222-4222-8222-222222222222"
STAMP = "2026-12-20T12:00:00Z"


def button(page, name):
    return page.get_by_role("button", name=name, exact=True).first


def layout(page):
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    dialog = page.locator("dialog[open]").last
    if dialog.count():
        assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth")


def start_editor(page, title):
    button(page, "Criar projeção").click()
    page.get_by_role("textbox", name="Nome da projeção").fill(title)


def review(page):
    button(page, "Preencher em lote").click()
    page.get_by_role("button", name=re.compile(r"^Preencher \d+ jogos pendentes$")).click()
    button(page, "Revisar projeção").click()
    return page.get_by_role("dialog", name="Revisar projeção")


def mock_session():
    claims = json.dumps({"exp": int(time.time()) + 3600}).encode()
    token = "eyJhbGciOiJIUzI1NiJ9." + base64.urlsafe_b64encode(claims).decode().rstrip("=") + ".YWJj"
    return {
        "access_token": token,
        "refresh_token": "mock",
        "expires_in": 3600,
        "token_type": "bearer",
        "user": {"id": "mock", "user_metadata": {"full_name": "Criador de teste"}},
    }


def mock_services(page, origin):
    plan = {}
    public = []
    owned = []
    page.route("**/*", lambda route: route.continue_()
               if route.request.url.startswith(origin + "/") else route.abort())
    page.route("**/api/calendar", lambda route: route.fulfill(status=503, json={}))
    page.route("**/auth/v1/authorize**", lambda route: route.fulfill(body="Google (simulado)"))
    page.route("**/auth/v1/token**", lambda route: route.fulfill(json=mock_session()))

    def rest(route):
        request = route.request
        op = urlparse(request.url).path.rsplit("/", 1)[-1]
        args = request.post_data_json
        if op == "projections":
            if request.method == "GET":
                return route.fulfill(json=[plan] if plan else [])
            if request.method in ("POST", "PATCH"):
                plan.update(args)
                plan.update(id=PLAN_ID, created_at=STAMP)
                return route.fulfill(json={"id": PLAN_ID})
        if op == "predictions" and request.method == "POST":
            plan["predictions"] = args
            return route.fulfill(status=204)
        if op == "fc_publish":
            assert args["p_source"] == PLAN_ID
            picks = {f'{item["opponent"]}/{item["venue"]}': item["result"] for item in plan["predictions"]}
            public[:] = [{
                "version": PUBLIC_ID, "creator_id": "a" * 64, "title": plan["name"],
                "byline": "Criador de teste", "picks": picks, "preferred": True, "pinned": False,
                "team": plan["team"], "published_at": STAMP,
            }]
            owned[:] = [{
                "version": PUBLIC_ID, "source": PLAN_ID, "title": plan["name"],
                "team": plan["team"], "season": plan["season"], "pinned": False,
            }]
            return route.fulfill(json=PUBLIC_ID)
        responses = {
            "fc_role": "creator", "fc_publications": public, "fc_catalog": public,
            "fc_public_details": {"verified": True}, "fc_my_publications": owned,
            "fc_author_profile": {"name": "Criador de teste"}, "fc_accuracy": [],
        }
        return route.fulfill(json=responses.get(op, []))

    page.route("**/rest/v1/**", rest)
    return plan, public


def guest(page):
    mock_services(page, NEXT)
    page.goto(NEXT, wait_until="domcontentloaded")
    expect(page.locator("#root main")).to_be_visible()
    help_button = button(page, "Como funciona?")
    opened_menu = not help_button.is_visible()
    if opened_menu:
        button(page, "Menu").click()
    help_button.click()
    guide = page.get_by_role("dialog", name="Como funciona?")
    expect(guide.get_by_role("heading", name="Quem pode ver sua projeção?")).to_be_visible()
    for label in ("Neste dispositivo.", "Na sua conta.", "Publicada."):
        expect(guide.get_by_text(label, exact=True)).to_be_visible()
    button(guide, "Fechar ajuda").click()
    if opened_menu:
        button(page, "Menu").click()
    layout(page)
    name = "Simulação de teste"
    start_editor(page, name)
    page.get_by_role("button", name="Salvar rascunho neste dispositivo").click()
    notice = page.locator(".draft-saved")
    expect(notice).to_be_visible()
    button(notice, "Continuar editando").click()
    expect(page.get_by_role("textbox", name="Nome da projeção")).to_have_value(name)
    sheet = review(page)
    expect(sheet.get_by_text("Neste dispositivo", exact=True)).to_be_visible()
    layout(page)
    button(sheet, "Salvar e ver simulação").click()
    expect(page.locator(".scenario-meta").get_by_text("Neste dispositivo", exact=True)).to_be_visible()
    expect(page.get_by_text("Simulação salva neste navegador.", exact=True)).to_be_visible()
    button(page, "Minhas projeções").click()
    expect(page.locator(".projection-card").filter(has_text=name).get_by_text("Neste dispositivo", exact=True)).to_be_visible()
    layout(page)


def creator(page):
    plan, public = mock_services(page, VITE)
    page.goto(VITE, wait_until="domcontentloaded")
    button(page, "Entrar com Google").click()
    page.wait_for_url("**/auth/v1/authorize**")
    page.goto(VITE + "/?code=test", wait_until="domcontentloaded")
    expect(page.get_by_text("Criador de teste", exact=True).first).to_be_visible()
    title = "Projeção da conta"
    start_editor(page, title)
    sheet = review(page)
    expect(sheet.get_by_text("Na sua conta", exact=True)).to_be_visible()
    expect(sheet.get_by_text("Só você pode ver o que salvar na sua conta.", exact=False)).to_be_visible()
    layout(page)
    button(sheet, "Salvar projeção").click()
    detail = page.locator(".scenario-meta")
    expect(detail.get_by_text("Na sua conta", exact=True)).to_be_visible()
    expect(detail.get_by_text("Versão privada", exact=True)).to_be_visible()
    assert plan["name"] == title and not public
    button(page, "Minhas projeções").click()
    card = page.locator(".projection-card").filter(has_text=title)
    expect(card.get_by_text("Na sua conta", exact=True)).to_be_visible()
    button(card, "Ações de " + title).click()
    button(page.get_by_role("dialog", name="Ações de " + title), "Publicar").click()
    preview = page.get_by_role("dialog", name="Prévia da publicação")
    expect(preview.get_by_text("Versão pública", exact=True)).to_be_visible()
    button(preview, "Confirmar publicação").click()
    expect(card.get_by_text("Publicada", exact=True)).to_be_visible()
    expect(card.get_by_text("Na sua conta", exact=True)).to_be_visible()
    layout(page)
    button(card, "Ações de " + title).click()
    button(page.get_by_role("dialog", name="Ações de " + title), "Editar").click()
    page.get_by_role("textbox", name="Nome da projeção").fill("Edição privada")
    button(page, "Revisar projeção").click()
    button(page.get_by_role("dialog", name="Revisar projeção"), "Salvar alterações").click()
    expect(page.get_by_text("Alterações salvas na sua conta.", exact=False)).to_be_visible()
    expect(page.locator(".projection-card").filter(has_text="Edição privada")
           .get_by_text("Alterações pendentes", exact=True)).to_be_visible()
    assert public[0]["title"] == title
    button(page, "Projeções").click()
    button(page, "Ver detalhes de " + title).click()
    expect(detail.get_by_text("Publicada", exact=True)).to_be_visible()
    expect(detail.get_by_text("Na sua conta", exact=True)).to_have_count(0)
    layout(page)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge")
        for width in (1366, 390):
            for journey in (guest, creator):
                page = browser.new_page(viewport={"width": width, "height": 844},
                                        is_mobile=width < 600, has_touch=width < 600)
                page.set_default_timeout(15000)
                page.set_default_navigation_timeout(45000)
                expect.set_options(timeout=12000)
                try:
                    journey(page)
                    print(f"{width} px: {journey.__name__} OK", flush=True)
                finally:
                    page.close()
