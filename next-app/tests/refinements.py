"""Perfil público, histórico, ajuda, compartilhamento e recuperação no Next local.

Com o Next em :3187, execute npm run test:refinements. O teste usa Edge com
respostas simuladas e copia apenas endereços do ambiente de teste.
"""
import re

from playwright.sync_api import expect, sync_playwright

from details import base, button, layout, mock_services, published


NAME = "Canal dos Torcedores Independentes do Futebol Brasileiro"
TITLE = "Projeção otimista para o Brasileirão com todos os jogos difíceis fora de casa"
BIO = ("Acompanhamos o clube rodada a rodada, revisamos as partidas e contamos o que mudou na temporada. " * 3)[:280]
INSTAGRAM = "canal_dos_torcedores_2027"
MAIN = dict(published(1, "Flamengo", TITLE, "V"), byline=NAME, pinned=True)
RIVAL = dict(published(2, "Bahia", "Projeção para o Bahia", "E"), byline=NAME, creator_id=MAIN["creator_id"])
PUBLIC = [MAIN, RIVAL]


def services(page):
    mock_services(page, PUBLIC)
    failures = set()

    def team_publications(route):
        args = route.request.post_data_json
        team = args["p_team"]
        if team in failures:
            route.fulfill(status=503, json={"message": "Falha temporária no teste"})
        else:
            route.fulfill(json=[item for item in PUBLIC if item["team"] == team and args["p_season"] == 2027])

    page.route("**/rest/v1/rpc/fc_publications", team_publications)
    page.route("**/rest/v1/rpc/fc_catalog", lambda route: route.fulfill(
        json=PUBLIC if route.request.post_data_json["p_season"] == 2027 else []))
    page.route("**/rest/v1/rpc/fc_public_details", lambda route: route.fulfill(json={
        "name": NAME, "bio": BIO, "verified": True,
        "channel": "https://www.youtube.com/@canal", "instagram": INSTAGRAM,
    }))
    return failures


def open_main(page):
    page.goto(base + "/equipes/Flamengo/2027", wait_until="domcontentloaded")
    button(page, "Ver detalhes de " + TITLE).click()
    expect(page.locator(".scenario-meta")).to_contain_text(TITLE)


def profile(page, failures, width):
    open_main(page)
    failures.add("Bahia")
    profile_link = page.get_by_role("link", name="Ver perfil", exact=True)
    profile_link.click()
    expect(page).to_have_url(re.compile(r"/criador/" + MAIN["creator_id"] + "$"))
    screen = page.locator(".creator-page")
    expect(screen.get_by_role("heading", name=NAME, exact=False)).to_be_visible()
    warning = screen.get_by_role("alert")
    expect(warning).to_contain_text("Não conseguimos carregar todas as projeções.")
    cards = screen.locator(".projection-card")
    expect(cards).to_have_count(1)
    expect(cards.first).to_contain_text(TITLE)
    biography = screen.locator(".creator-bio")
    toggle = button(biography, "Ver biografia completa")
    expect(toggle).to_have_attribute("aria-expanded", "false")
    expect(biography).not_to_contain_text(BIO)
    toggle.click()
    expect(biography).to_contain_text(BIO.strip())
    expect(button(biography, "Mostrar menos")).to_have_attribute("aria-expanded", "true")
    if width < 768:
        inner = screen.locator(".creator-identity").bounding_box()
        content = biography.bounding_box()
        assert abs(content["x"] - inner["x"]) <= 1 and abs(content["width"] - inner["width"]) <= 1
    button(biography, "Mostrar menos").click()

    links = screen.locator(".social-links")
    expect(links.get_by_role("link", name="YouTube", exact=False)).to_be_visible()
    expect(links.get_by_role("link", name="@" + INSTAGRAM, exact=False)).to_be_visible()
    button(links, "Copiar link do perfil").click()
    expect(links.get_by_role("status")).to_have_text("Link copiado.")
    assert page.evaluate("navigator.clipboard.readText()") == base + "/criador/" + MAIN["creator_id"]
    failures.clear()
    button(warning, "Tentar novamente").click()
    expect(cards).to_have_count(2)
    expect(warning).to_have_count(0)
    if width < 768:
        assert cards.first.bounding_box()["y"] + page.evaluate("scrollY") < 620
    layout(page)
    button(screen, "Voltar à projeção").click()
    expect(profile_link).to_be_focused()


def help_dialog(page):
    trigger = button(page, "Como funciona?")
    if not trigger.is_visible():
        button(page, "Menu").click()
    trigger.click()
    guide = page.get_by_role("dialog", name="Como funciona?")
    topics = guide.get_by_role("group", name="Assuntos da ajuda")
    expect(topics).to_be_visible()
    button(topics, "Salvamento e visibilidade").press("Enter")
    target = guide.get_by_role("heading", name="Quem pode ver sua projeção?")
    expect(target).to_be_focused()
    area = guide.locator(".guide-content")
    assert area.evaluate("el => el.scrollTop") > 0
    assert area.bounding_box()["y"] <= target.bounding_box()["y"] < area.bounding_box()["y"] + area.bounding_box()["height"]
    button(guide, "Voltar aos assuntos").click()
    expect(topics).to_be_focused()
    button(topics, "Comparar projeções").click()
    expect(guide.get_by_role("heading", name="Compare as curvas")).to_be_focused()
    button(guide, "Entendi").click()
    expect(guide).not_to_be_visible()
    expect(trigger).to_be_focused()
    trigger.click()
    assert area.evaluate("el => el.scrollTop") == 0
    page.keyboard.press("Escape")
    expect(trigger).to_be_focused()
    if button(page, "Menu").is_visible():
        page.keyboard.press("Escape")


def sharing(page, width):
    trigger = button(page, "Compartilhar projeção")
    trigger.click()
    dialog = page.get_by_role("dialog", name="Compartilhar projeção")
    field = dialog.get_by_role("textbox", name="Link da projeção")
    url = base + "/projecao/" + MAIN["version"]
    expect(field).to_have_value(url)
    copy = button(dialog, "Copiar link")
    download = button(dialog, "Baixar imagem")
    socials = dialog.locator(".share-actions a").all()
    controls = [node.bounding_box() for node in [copy, download, *socials]]
    assert min(node["height"] for node in controls) >= 44
    assert controls[2]["y"] == controls[3]["y"]
    if width < 521:
        assert controls[0]["y"] < controls[2]["y"] < controls[1]["y"]
        assert abs(controls[1]["width"] - field.bounding_box()["width"]) <= 2
    copy.click()
    expect(dialog.get_by_role("status")).to_have_text("Link copiado.")
    assert page.evaluate("navigator.clipboard.readText()") == url
    with page.expect_download() as image:
        download.click()
    assert image.value.suggested_filename == "projeta-fc-Flamengo-2027.png"
    with image.value.path().open("rb") as png:
        assert png.read(8) == b"\x89PNG\r\n\x1a\n"
    page.evaluate("""() => Object.defineProperty(navigator.clipboard, 'writeText', {
        value: () => Promise.reject(new Error('Área de transferência simulada'))
    })""")
    copy.click()
    expect(field).to_be_focused()
    expect(dialog.get_by_role("status")).to_contain_text("O endereço está selecionado.")
    assert field.evaluate("el => el.selectionStart === 0 && el.selectionEnd === el.value.length")
    assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth")
    page.keyboard.press("Escape")
    expect(trigger).to_be_focused()


def history(page, mobile):
    page.goto(base + "/equipes/Flamengo/2026", wait_until="domcontentloaded")
    expect(page.get_by_role("region", name="Resumo da temporada")).to_be_visible()
    button(page, "Ver detalhes de Projeção 2026").click()
    section = page.locator(".scenario-section")
    expect(section.get_by_role("heading", name="Histórico de 2026", exact=True)).to_be_visible()
    expect(section.get_by_text("Arquivo", exact=True)).to_have_count(0)
    expect(page.get_by_role("region", name="Resumo da temporada")).to_have_count(0)
    metrics = section.locator(".metrics")
    expect(metrics.get_by_text("Pontos reais", exact=True)).to_be_visible()
    expect(metrics.get_by_text("Pontos projetados", exact=True)).to_be_visible()
    assert metrics.locator("strong").all_text_contents()[:2] == ["82 pts", "83 pts"]
    chart = section.get_by_role("region", name="Evolução dos pontos")
    expect(chart.locator(".legend")).to_contain_text("Pontos reais")
    expect(chart.locator(".legend")).to_contain_text("Pontos projetados")
    if mobile:
        assert chart.bounding_box()["y"] < 560
        expect(chart.get_by_role("region", name="Detalhes da rodada")).to_be_visible()
    button(section, "Ver palpites por confronto").click()
    matches = page.get_by_role("dialog", name=re.compile("^Palpites por confronto"))
    expect(matches).to_be_visible()
    page.keyboard.press("Escape")
    expect(button(section, "Ver palpites por confronto")).to_be_focused()
    button(page, "Voltar às projeções").click()
    expect(page.get_by_role("region", name="Resumo da temporada")).to_be_visible()
    layout(page)


def errors(page, failures):
    for path, title in (
        ("/pagina-de-teste-inexistente", "Página indisponível"),
        ("/projecao/~~", "Esta publicação não está mais disponível"),
        ("/admin", "Acesso restrito"),
    ):
        page.goto(base + path, wait_until="domcontentloaded")
        card = page.locator(".page-notice")
        expect(card.get_by_role("heading", name=title, exact=True)).to_be_visible()
        back = card.get_by_role("link", name="Voltar às projeções")
        expect(back).to_be_visible()
        expect(card.get_by_role("button", name="Tentar novamente")).to_have_count(0)
        expect(page.get_by_role("button", name="Minha conta", exact=True)).to_have_count(0)
        footer = page.get_by_role("contentinfo")
        expect(footer.locator("[data-app-version]")).to_be_visible()
        assert footer.bounding_box()["y"] >= 700
        layout(page)
        back.click()
        expect(page.locator("#root main")).to_be_visible()
    failures.add("Flamengo")
    page.goto(base + "/#/projecoes/2027/Flamengo/" + MAIN["version"], wait_until="domcontentloaded")
    error = page.get_by_role("alert").filter(has_text="Não conseguimos abrir esta publicação agora.")
    expect(error).to_be_visible()
    expect(button(error, "Voltar às projeções")).to_be_visible()
    failures.clear()
    button(error, "Tentar novamente").click()
    expect(page.locator(".scenario-meta")).to_contain_text(TITLE)
    expect(error).to_have_count(0)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge")
        expect.set_options(timeout=15000)
        for width in (1366, 1024, 768, 390, 320):
            page = browser.new_page(viewport={"width": width, "height": 844},
                                    is_mobile=width < 768, has_touch=width < 768)
            page.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=base)
            page.set_default_timeout(15000)
            page.set_default_navigation_timeout(45000)
            try:
                failures = services(page)
                profile(page, failures, width)
                help_dialog(page)
                sharing(page, width)
                history(page, width < 768)
                errors(page, failures)
                print(f"{width} px: perfil, ajuda, compartilhamento, histórico e recuperação OK", flush=True)
            finally:
                page.close()
