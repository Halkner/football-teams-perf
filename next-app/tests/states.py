"""Estados do Next local em desktop e mobile, com respostas simuladas.

Execute npm run test:states em next-app com o servidor local na porta 3187.
"""
import json
import os
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

base = os.getenv("PROJETA_NEXT_URL", "http://127.0.0.1:3187").rstrip("/")
assert urlparse(base).hostname in ("127.0.0.1", "localhost")
version = "00000000-0000-4000-8000-000000000018"
publication = {
    "version": version,
    "creator_id": "a" * 64,
    "byline": "Criador de teste",
    "title": "Uma projeção disponível",
    "team": "Flamengo",
    "picks": {"Vila Nova/FORA": "V"},
    "published_at": "2026-12-20T12:00:00Z",
}


def button(parent, name):
    return parent.get_by_role("button", name=name, exact=True).first


def layout(page):
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")


class Publications:
    def __init__(self, page):
        self.pending = []
        page.route("**/*", lambda route: route.continue_()
                   if route.request.url.startswith(base + "/") else route.abort())
        page.route("**/api/calendar", lambda route: route.fulfill(status=503, json={}))
        page.route("**/rest/v1/rpc/fc_catalog", lambda route: route.fulfill(json=[]))
        page.route("**/rest/v1/rpc/fc_public_details", lambda route: route.fulfill(json={}))
        page.route("**/rest/v1/rpc/fc_publications", lambda route: self.pending.append(route))

    def answer(self, page, *plans, status=200):
        page.wait_for_function("document.querySelector('#root main') !== null")
        for _ in range(100):
            if self.pending:
                break
            page.wait_for_timeout(50)
        assert self.pending, "Nenhuma busca de projeções recebida"
        # O modo de desenvolvimento pode montar o efeito duas vezes.
        while self.pending:
            route = self.pending.pop(0)
            route.fulfill(status=status, json=list(plans) if status == 200 else {"message": "Falha simulada"})


def home(page, api, width):
    page.goto(base + "/equipes/Flamengo/2027", wait_until="domcontentloaded")
    screen = page.locator("#root main")
    loading = screen.get_by_role("status").filter(has_text="Carregando projeções de Flamengo")
    expect(loading).to_be_visible()
    expect(screen.locator(".card-placeholder:visible")).to_have_count(1 if width < 768 else 2)
    upcoming = screen.get_by_role("heading", name="Próximos jogos")
    expect(upcoming).to_be_visible()
    expect(screen.locator(".empty-team")).to_have_count(0)
    layout(page)

    api.answer(page, status=503)
    warning = screen.get_by_role("alert").filter(has_text="Não conseguimos carregar as projeções públicas")
    expect(warning).to_be_visible()
    expect(upcoming).to_be_visible()
    expect(screen.locator(".empty-team")).to_have_count(0)

    button(warning, "Tentar novamente").click()
    expect(loading).to_be_visible()
    api.answer(page, publication)
    expect(screen.get_by_role("button", name="Ver detalhes de " + publication["title"])).to_be_visible()
    expect(warning).to_have_count(0)
    expect(screen.locator(".loading-cards")).to_have_count(0)

    screen.get_by_role("combobox", name="Equipe", exact=True).select_option("Bahia")
    api.answer(page)
    expect(screen.get_by_role("heading", name="Ainda não há projeções para Bahia")).to_be_visible()
    expect(button(screen, "Criar projeção")).to_be_visible()
    expect(screen.get_by_role("alert")).to_have_count(0)


def calendar(page, api):
    page.goto(base + "/equipes/Flamengo/2027/calendario", wait_until="domcontentloaded")
    screen = page.locator("#root .schedule")
    expect(screen.locator(".cal-month tr")).to_have_count(38)
    expect(button(screen, "Mostrar palpites")).to_be_visible()
    assert not api.pending, "Calendário começou a buscar palpites antes do pedido"
    expect(screen.get_by_text("Carregando palpites…", exact=True)).to_have_count(0)

    button(screen, "Mostrar palpites").click()
    expect(screen.get_by_text("Carregando palpites…", exact=True)).to_be_visible()
    screen.get_by_role("combobox", name="Situação dos jogos").select_option("played")
    expect(screen.get_by_role("status").filter(has_text="Nenhum jogo com estes filtros.")).to_be_visible()
    button(screen, "Limpar filtros").click()
    expect(screen.locator(".cal-month tr")).to_have_count(38)

    api.answer(page, status=503)
    warning = screen.get_by_role("alert").filter(has_text="Você ainda pode consultar os jogos.")
    expect(warning).to_be_visible()
    expect(screen.locator(".cal-month tr")).to_have_count(38)
    button(warning, "Tentar novamente").click()
    api.answer(page, publication)
    expect(screen.get_by_role("combobox", name="Projeção do calendário")).to_be_visible()
    expect(screen.get_by_text("Palpite · Vitória", exact=True)).to_be_visible()
    expect(warning).to_have_count(0)
    layout(page)

    page.context.set_offline(True)
    expect(page.get_by_role("status").filter(has_text="Você está sem internet.")).to_be_visible()
    expect(screen.locator(".cal-month tr")).to_have_count(38)
    page.context.set_offline(False)
    expect(page.get_by_role("status").filter(has_text="Você está sem internet.")).to_have_count(0)


def missing_publication(page, api):
    page.goto(base + "/#/projecoes/2027/Flamengo/" + version, wait_until="domcontentloaded")
    screen = page.locator("#root main")
    expect(screen.get_by_role("status").filter(has_text="Carregando publicação…")).to_be_visible()
    api.answer(page, status=503)
    warning = screen.get_by_role("alert").filter(has_text="Não conseguimos abrir esta publicação agora.")
    expect(warning).to_be_visible()
    gone = screen.get_by_role("heading", name="Esta publicação não está mais disponível")
    expect(gone).to_have_count(0)

    button(warning, "Tentar novamente").click()
    api.answer(page)
    expect(gone).to_be_visible()
    expect(warning).to_have_count(0)
    expect(button(screen, "Criar projeção")).to_be_visible()

    # Um endereço inválido também oferece saída pelo estado de erro do Next.
    page.goto(base + "/projecao/~~", wait_until="domcontentloaded")
    expect(page.get_by_role("heading", name="Esta publicação não está mais disponível")).to_be_visible()
    expect(page.get_by_role("link", name="Voltar às projeções")).to_be_visible()
    layout(page)


def library(page):
    page.goto(base + "/minhas", wait_until="domcontentloaded")
    screen = page.locator("#root .pc-library")
    expect(screen.get_by_role("status").filter(has_text="Você ainda não criou nenhuma projeção.")).to_be_visible()
    expect(button(screen, "Criar projeção")).to_be_visible()
    local = [{"id": "local-teste", "name": "Minha simulação", "picks": {}, "local": True}]
    page.evaluate("(data) => localStorage.setItem('projeta:guest:2027:Flamengo', JSON.stringify(data))", local)
    page.reload(wait_until="domcontentloaded")
    card = screen.locator(".projection-card").filter(has_text="Minha simulação")
    expect(card).to_be_visible()
    screen.get_by_role("combobox", name="Filtrar temporada").select_option("2026")
    expect(screen.get_by_role("status").filter(has_text="Nenhuma projeção para estes filtros.")).to_be_visible()
    button(screen, "Limpar filtros").click()
    expect(card).to_be_visible()
    layout(page)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge")
    for width in (1366, 390):
        page = browser.new_page(viewport={"width": width, "height": 844},
                                is_mobile=width < 768, has_touch=width < 768)
        page.set_default_timeout(15000)
        page.set_default_navigation_timeout(60000)
        expect.set_options(timeout=15000)
        try:
            api = Publications(page)
            home(page, api, width)
            calendar(page, api)
            missing_publication(page, api)
            library(page)
            print(f"{width} px: carregamento, vazio, erro, nova tentativa e navegação OK", flush=True)
        finally:
            page.close()
