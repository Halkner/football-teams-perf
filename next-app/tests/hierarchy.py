"""Verifica alinhamento, hierarquia e alvos de toque com Edge e dados simulados.

Execute npm run test:hierarchy com Next em :3187 e Vite em :5187.
"""
import json
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

from details import base, button, mock_services as public_services, published, picks
from saving import VITE, STAMP, PLAN_ID, PUBLIC_ID, layout, mock_services as signed_services, mock_session


TITLE = "Projeção otimista para o Brasileirão com todos os jogos difíceis fora de casa"
CREATOR = "Canal dos Torcedores Independentes do Futebol Brasileiro"
BIO = " ".join(["Acompanhamos nosso clube rodada a rodada."] * 6)
PUBLIC = published(1, "Flamengo", TITLE, "V")


def box(node):
    expect(node).to_be_visible()
    return node.bounding_box()


def same_line(locators, *, tolerance=2):
    positions = [box(locator)["y"] for locator in locators]
    assert max(positions) - min(positions) <= tolerance, positions


def equal_heights(locators):
    heights = [box(locator)["height"] for locator in locators]
    assert min(heights) >= 44 and max(heights) - min(heights) <= 1, heights


def public_pages(page, width):
    public_services(page, [PUBLIC])
    page.goto(base + "/equipes/Vila%20Nova/2027", wait_until="domcontentloaded")
    empty = page.locator(".empty-team")
    expect(empty.get_by_role("button", name="Criar projeção", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Criar projeção", exact=True)).to_have_count(1)
    layout(page)

    page.goto(base + "/equipes/Flamengo/2027", wait_until="domcontentloaded")
    card = page.locator(".projection-card")
    heading = page.locator(".hero h1")
    origin = box(page.locator("header .brand"))["x"]
    assert abs(box(card)["x"] - origin) <= 2
    assert abs(box(heading)["x"] - origin) <= 2
    expect(page.get_by_role("button", name="Criar projeção", exact=True)).to_have_count(1)
    button(card, "Ver detalhes de " + TITLE).click()
    chart = page.get_by_role("region", name="Evolução dos pontos")
    assert abs(box(chart)["x"] - origin) <= 2
    creation = page.get_by_role("group", name="Criar projeção", exact=True)
    choices = [button(creation, name) for name in ("Criar a partir desta", "Criar do zero")]
    same_line(choices)
    equal_heights(choices)
    choices[0].click()
    editor = page.get_by_role("dialog", name="Nova projeção")
    expect(editor.get_by_role("combobox", name="Começar com")).to_have_value("public:" + PUBLIC["version"])
    button(editor, "Voltar").click()
    expect(editor).not_to_be_visible()
    choices[1].click()
    expect(editor.get_by_role("combobox", name="Começar com")).to_have_value("")
    if 680 <= width <= 900:
        assert box(editor.locator(".ed-sticky"))["height"] <= 120
    if width <= 900:
        last_round_is_clear(editor)
    editor.get_by_role("textbox", name="Nome da projeção").fill(TITLE)
    button(editor, "Voltar").click()
    confirm = page.get_by_role("dialog", name="Confirmar ação")
    equal_heights([button(confirm, "Cancelar"), button(confirm, "Sair sem salvar")])
    button(confirm, "Cancelar").click()
    expect(editor.get_by_role("textbox", name="Nome da projeção")).to_have_value(TITLE)
    layout(page)

    page.goto(base + "/equipes/Flamengo/2027/calendario", wait_until="domcontentloaded")
    filters = page.locator(".cal-filters")
    expect(filters).to_be_visible()
    equal_heights(filters.get_by_role("combobox").all())
    expect(page.locator(".next-match").get_by_text("Data provisória", exact=True)).to_have_count(0)
    expect(button(page, "Mostrar palpites")).to_be_visible()
    first = page.get_by_role("table").first.get_by_role("row").first
    if width < 768:
        assert box(filters)["height"] <= 100
        assert box(first)["y"] < 740
    filters.get_by_role("combobox", name="Situação dos jogos").select_option("played")
    expect(page.get_by_text("Nenhum jogo com estes filtros.")).to_be_visible()
    button(filters, "Limpar filtros").click()
    expect(first).to_be_visible()
    layout(page)

    page.goto(base + "/classificacao/2026?equipe=Flamengo", wait_until="domcontentloaded")
    standings = page.locator(".all-clubs")
    expect(standings).to_be_visible()
    first_crest, second_crest = standings.locator(".rank-team img").all()[:2]
    assert abs(box(first_crest)["x"] - box(second_crest)["x"]) <= 2
    scores = standings.locator("tbody tr td:nth-child(3)").all()[:2]
    right_edges = [item["x"] + item["width"] for item in map(box, scores)]
    assert abs(right_edges[0] - right_edges[1]) <= 2
    expect(standings.locator("tr.selected").get_by_role("button", name="Flamengo")).to_be_visible()
    layout(page)


def last_round_is_clear(editor):
    footer = editor.locator(".ed-foot")
    last = editor.locator(".ed-game[data-round='38'] .ed-chips button").first
    editor.evaluate("el => el.scrollTop = el.scrollHeight")
    target = box(last)
    assert target["y"] + target["height"] <= box(footer)["y"] - 4
    assert last.evaluate("""button => {
        const {x, y, width, height} = button.getBoundingClientRect()
        return document.elementFromPoint(x + width / 2, y + height / 2) === button
    }""")


def short_editor(page):
    public_services(page, [])
    page.goto(base + "/equipes/Flamengo/2027", wait_until="domcontentloaded")
    button(page, "Criar projeção").click()
    editor = page.get_by_role("dialog", name="Nova projeção")
    expect(editor.locator(".ed-sticky")).to_have_css("position", "static")
    last_round_is_clear(editor)
    layout(page)


def staff_pages(page, width):
    signed_services(page, VITE)
    session = mock_session()
    session["user"]["user_metadata"]["full_name"] = CREATOR
    page.route("**/auth/v1/token**", lambda route: route.fulfill(json=session))
    page.route("**/rest/v1/rpc/fc_role", lambda route: route.fulfill(json="admin"))
    page.route("**/rest/v1/rpc/fc_author_profile", lambda route: route.fulfill(json={"name": CREATOR, "bio": BIO}))
    other_id = "33333333-3333-4333-8333-333333333333"
    owned = dict(version=PUBLIC_ID, source=PLAN_ID, team="Athletico-PR", season=2027, title=TITLE, pinned=False)
    page.route("**/rest/v1/rpc/fc_my_publications", lambda route: route.fulfill(json=[owned]))
    rows = []
    for id, team, name in ((PLAN_ID, "Athletico-PR", TITLE), (other_id, "Flamengo", "Cenário curto")):
        matches = [dict(opponent=key.rsplit("/", 1)[0], venue=key.rsplit("/", 1)[1], result=result)
                   for key, result in picks(team, "V").items()]
        rows.append(dict(id=id, team=team, name=name, season=2027, predictions=matches, created_at=STAMP))

    def projections(route):
        assert route.request.method == "GET", "O teste de layout só consulta projeções"
        route.fulfill(json=rows)

    page.route("**/rest/v1/projections?**", projections)
    draft = json.dumps(dict(name=TITLE, picks={}))
    page.add_init_script(f"localStorage.setItem('projeta:draft:mock:2027:Bahia:new:edit', {json.dumps(draft)})")
    page.goto(VITE, wait_until="domcontentloaded")
    button(page, "Entrar com Google").click()
    page.wait_for_url("**/auth/v1/authorize**")
    assert urlparse(VITE).hostname in ("127.0.0.1", "localhost")
    page.goto(VITE + "/?code=test", wait_until="domcontentloaded")
    expect(button(page, "Sair")).to_be_visible()
    if width < 768:
        menu, logout, brand = map(lambda name: box(button(page, name)), ("Menu", "Sair", "Projeta FC"))
        assert brand["x"] + brand["width"] <= logout["x"]
        assert logout["x"] + logout["width"] < menu["x"]
        assert menu["x"] + menu["width"] <= width
    if 768 <= width <= 1100:
        button(page, "Menu").click()
    page.get_by_role("button", name="Minhas projeções", exact=True).filter(visible=True).click()
    expect(page.locator(".draft-entry")).to_contain_text(TITLE)
    filters = page.locator(".pc-filters")
    expect(filters).to_be_visible()
    equal_heights(filters.get_by_role("combobox").all())
    long_card = page.locator(".projection-card").filter(has_text=TITLE)
    short_card = page.locator(".projection-card").filter(has_text="Cenário curto")
    expect(long_card.locator(".pc-badges > *")).to_have_count(2)
    expect(long_card.locator(".pc-club")).to_contain_text("Athletico-PR")
    if width >= 1024:
        for selector in (".pc-club", ".pc-badges", ".pc-score", ".pc-foot"):
            same_line([long_card.locator(selector), short_card.locator(selector)])
    filters.get_by_role("combobox", name="Filtrar equipe").select_option("Flamengo")
    expect(page.locator(".projection-card")).to_have_count(1)
    button(filters, "Limpar filtros").click()
    expect(page.locator(".projection-card")).to_have_count(2)
    layout(page)

    actions = button(long_card, "Ações de " + TITLE)
    actions.click()
    button(page.get_by_role("dialog", name="Ações de " + TITLE), "Atualizar publicação").click()
    preview = page.get_by_role("dialog", name="Prévia da publicação")
    scroll_area = preview.get_by_role("region")
    expect(scroll_area).to_contain_text(BIO)
    expect(scroll_area).to_contain_text(TITLE)
    cancel = button(preview, "Cancelar")
    confirm = button(preview, "Confirmar atualização")
    equal_heights([cancel, confirm])
    same_line([cancel, confirm])
    end_before = box(confirm)["y"] + box(confirm)["height"]
    assert end_before < page.evaluate("innerHeight")
    scroll_area.evaluate("element => element.scrollTop = element.scrollHeight")
    assert scroll_area.evaluate("element => element.scrollTop > 0")
    assert box(confirm)["y"] + box(confirm)["height"] == end_before
    layout(page)
    cancel.click()
    expect(preview).not_to_be_visible()
    expect(actions).to_be_focused()

    actions.click()
    button(page.get_by_role("dialog", name="Ações de " + TITLE), "Excluir").click()
    deletion = page.get_by_role("dialog", name="Excluir projeção")
    expect(deletion).to_contain_text(TITLE)
    equal_heights([button(deletion, "Cancelar"), button(deletion, "Confirmar exclusão")])
    button(deletion, "Cancelar").click()
    expect(actions).to_be_focused()

    if width <= 1100:
        button(page, "Menu").click()
    button(page, "Administração").click()
    panels = page.locator(".admin .lower > .card")
    expect(panels).to_have_count(2)
    if width >= 860:
        same_line(panels.all())
    else:
        assert box(panels.first)["y"] < box(panels.last)["y"]
    equal_heights(page.locator(".admin .filters").get_by_role("combobox").all())
    layout(page)


def visit(browser, width, height, check):
    page = browser.new_page(viewport={"width": width, "height": height},
                            is_mobile=width < 768, has_touch=width < 768,
                            reduced_motion="reduce")
    page.set_default_timeout(15000)
    page.set_default_navigation_timeout(45000)
    try:
        check(page)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge")
        expect.set_options(timeout=15000)
        for width in (1366, 1024, 768, 390, 320):
            visit(browser, width, 844, lambda page: public_pages(page, width))
            print(f"{width} px: início, detalhe, calendário, classificação e editor OK", flush=True)
        for width in (1366, 1024, 390, 320):
            visit(browser, width, 844, lambda page: staff_pages(page, width))
            print(f"{width} px: biblioteca, administração e diálogos com textos longos OK", flush=True)
        for width in (768, 320):
            visit(browser, width, 480, short_editor)
            print(f"{width} × 480 px: último jogo acima da barra fixa OK", flush=True)
