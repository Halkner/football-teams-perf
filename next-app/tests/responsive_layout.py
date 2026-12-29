"""Cobre nomes longos nos seletores e o rodapé no Next local.

Com o Next na porta 3187, execute npm run test:responsive em next-app.
"""
from pathlib import Path
import json

from playwright.sync_api import expect, sync_playwright

from details import base, button, layout, mock_services, published


first = published(1, "Flamengo", "Projeção otimista para o Brasileirão com todos os jogos difíceis fora de casa", "V")
second = published(2, "Flamengo", "Campanha alternativa com os confrontos mais equilibrados do segundo turno", "E")
rival = published(3, "Bahia", "Projeção de campanha fora de casa com todos os confrontos do campeonato", "D")
first["byline"] = "Canal Independente dos Torcedores do Futebol Brasileiro"
# Mesmo criador para navegar entre as duas opções do mesmo grupo por teclado.
second.update(creator_id=first["creator_id"], byline=first["byline"])
first["pinned"] = True
version = json.loads((Path(__file__).resolve().parents[1] / "package.json").read_text(encoding="utf-8"))["version"]


def value(plan):
    return "public:" + plan["version"]


def check_closed(select, title, points, *, clipped=False):
    expect(select).to_be_visible()
    expect(select).to_have_css("color", "rgba(0, 0, 0, 0)")
    display = select.locator("+ .plan-select-display")
    expect(display.locator(".plan-select-name")).to_contain_text(title)
    expect(display.locator(".plan-select-points")).to_have_text(points)
    geometry = display.evaluate("""display => {
      const [name, points, icon] = display.children
      return {
        clipped: name.scrollWidth > name.clientWidth,
        ellipsis: getComputedStyle(name).textOverflow,
        nameEnd: name.getBoundingClientRect().right,
        nameBottom: name.getBoundingClientRect().bottom,
        pointsTop: points.getBoundingClientRect().top,
        pointsStart: points.getBoundingClientRect().left,
        pointsEnd: points.getBoundingClientRect().right,
        arrowStart: icon.getBoundingClientRect().left,
        arrowEnd: icon.getBoundingClientRect().right,
        width: innerWidth,
      }
    }""")
    assert (geometry["nameEnd"] + 4 <= geometry["pointsStart"]
            or geometry["nameBottom"] < geometry["pointsTop"]), geometry
    assert geometry["pointsEnd"] + 4 <= geometry["arrowStart"] < geometry["arrowEnd"] <= geometry["width"], geometry
    assert geometry["ellipsis"] == "ellipsis", geometry
    if clipped:
        assert geometry["clipped"], geometry


def check_footer(page, *, short):
    footer = page.get_by_role("contentinfo")
    expect(footer).to_have_count(1)
    author = footer.get_by_role("link", name="Matheus Adriano Martins", exact=False)
    release = footer.locator("[data-app-version]")
    expect(release).to_have_text("v" + version)
    expect(footer).not_to_contain_text("Atualizado em")
    expect(footer).not_to_contain_text("Datas sujeitas a alteração")
    if short:
        assert page.evaluate("document.documentElement.scrollHeight <= innerHeight + 2")
    else:
        assert footer.bounding_box()["y"] > page.evaluate("innerHeight")
    page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
    line = footer.bounding_box()
    nav = page.get_by_role("navigation", name="Atalhos")
    boundary = nav.bounding_box()["y"] if nav.is_visible() else page.evaluate("innerHeight")
    assert -1 <= boundary - (line["y"] + line["height"]) <= 20, (line, boundary)
    assert author.bounding_box()["x"] < release.bounding_box()["x"]
    layout(page)


def check_selects(page, width):
    page.goto(base + "/equipes/Flamengo/2027", wait_until="domcontentloaded")
    button(page, "Ver detalhes de " + first["title"]).click()
    scenario = page.get_by_role("combobox", name="Projeção", exact=True)
    check_closed(scenario, "★ " + first["title"], "114 pts", clipped=True)
    scenario.focus()
    page.keyboard.press("Space")
    expect(scenario.and_(page.locator(":open"))).to_have_count(1)
    option = scenario.get_by_role("option", name="★ " + first["title"] + " · 114 pts")
    expect(option).to_be_visible()
    box = option.bounding_box()
    assert 8 <= box["x"] and box["x"] + box["width"] <= width - 8, box
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(scenario).to_be_focused()
    expect(scenario).to_have_value(value(second))
    check_closed(scenario, second["title"], "38 pts")
    scenario.select_option(value(first))

    comparison = page.get_by_role("combobox", name="Comparar projeções")
    comparison.select_option(value(second))
    check_closed(comparison, second["title"], "38 pts")
    comparison.select_option("club:Bahia")
    expect(comparison).to_have_value("rival:" + value(rival))
    check_closed(comparison, "Bahia · ★ " + rival["title"], "0 pts")
    if width < 768:
        assert comparison.bounding_box()["width"] >= width - 50
    comparison.select_option("")
    check_footer(page, short=False)

    button(page, "Criar do zero").click()
    editor = page.get_by_role("dialog", name="Nova projeção")
    source = editor.get_by_role("combobox", name="Começar com")
    source.select_option(value(first))
    check_closed(source, first["title"], "114 pts")
    expect(source.locator("optgroup").first).to_have_attribute("label", "Criador · " + first["byline"])
    layout(page)

    page.goto(base + "/equipes/Flamengo/2027/calendario", wait_until="domcontentloaded")
    button(page, "Mostrar palpites").click()
    calendar = page.get_by_role("combobox", name="Projeção do calendário")
    check_closed(calendar, first["title"], "114 pts")
    expect(page.get_by_text("podem mudar.", exact=False).first).to_be_visible()
    check_footer(page, short=False)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge")
    expect.set_options(timeout=15000)
    for width in (1366, 1024, 768, 390, 320):
        page = browser.new_page(viewport={"width": width, "height": 844},
                                is_mobile=width < 768, has_touch=width < 768)
        page.set_default_timeout(15000)
        page.set_default_navigation_timeout(45000)
        try:
            mock_services(page, [first, second, rival])
            check_selects(page, width)
            page.goto(base + "/pagina-de-teste-inexistente", wait_until="domcontentloaded")
            expect(page.get_by_role("heading", name="Página indisponível")).to_be_visible()
            check_footer(page, short=True)
            print(f"{width} px: seletores, teclado e rodapé em páginas curtas e longas OK", flush=True)
        finally:
            page.close()
