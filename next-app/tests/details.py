"""Testa detalhe e comparação do Next local com publicações simuladas.

Com o Next rodando na porta 3187, execute npm run test:details em next-app.
O teste usa Edge via Playwright e roda em 1366, 390 e 320 px.
"""
import json
import os
import re
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

base = os.getenv("PROJETA_NEXT_URL", "http://127.0.0.1:3187").rstrip("/")
assert urlparse(base).hostname in ("127.0.0.1", "localhost")
calendar_path = Path(__file__).resolve().parents[2] / "frontend" / "data" / "2027" / "calendar.json"
calendar = json.loads(calendar_path.read_text(encoding="utf-8"))["matches"]
stamp = "2026-12-20T12:00:00Z"


def picks(team, result):
    return {
        game["visitante"] + "/CASA" if game["mandante"] == team else game["mandante"] + "/FORA": result
        for game in calendar
        if team in (game["mandante"], game["visitante"])
    }


def published(number, team, title, result):
    return {
        "version": f"00000000-0000-4000-8000-{number:012d}",
        "creator_id": str(number) * 64,
        "byline": f"Criador {number}",
        "team": team,
        "title": title,
        "picks": picks(team, result),
        "published_at": stamp,
        "pinned": False,
        "preferred": False,
    }


main = published(1, "Flamengo", "Cenário da temporada", "V")
alternate = published(2, "Flamengo", "Cenário alternativo", "E")
bahia = published(3, "Bahia", "Bahia em 38 rodadas", "E")
bahia_other = published(4, "Bahia", "Bahia sem derrotas", "V")
catalog = [main, alternate, bahia, bahia_other]


def mock_services(page, publications=catalog):
    page.route("**/*", lambda route: route.continue_()
               if route.request.url.startswith(base + "/") else route.abort())
    page.route("**/api/calendar", lambda route: route.fulfill(status=503, json={}))
    page.route("**/rest/v1/rpc/fc_catalog", lambda route: route.fulfill(json=publications))
    page.route("**/rest/v1/rpc/fc_public_details", lambda route: route.fulfill(json={"verified": True}))

    def team_publications(route):
        team = route.request.post_data_json.get("p_team")
        route.fulfill(json=[plan for plan in publications if plan["team"] == team])

    page.route("**/rest/v1/rpc/fc_publications", team_publications)
    local = {"id": "local-santos", "name": "Minha simulação do Santos", "picks": picks("Santos", "E")}
    page.add_init_script(
        f"localStorage.setItem('projeta:guest:2027:Santos', {json.dumps(json.dumps([local]))})"
    )


def button(page, name):
    return page.get_by_role("button", name=name, exact=True).first


def layout(page):
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")


def open_detail(page):
    page.goto(base + "/equipes/Flamengo/2027", wait_until="domcontentloaded")
    button(page, "Ver detalhes de " + main["title"]).click()
    page.wait_for_url("**/projecao/" + main["version"])
    expect(page.locator(".scenario-meta")).to_contain_text(main["title"])
    return page.get_by_role("region", name="Evolução dos pontos")


def check_detail(page, chart, width):
    compare = chart.get_by_role("combobox", name="Comparar projeções")
    expect(chart.get_by_text("Comparar projeções", exact=True)).to_be_visible()
    expect(compare).to_be_visible()
    assert compare.bounding_box()["height"] >= 44
    layout(page)
    axis = page.locator(".recharts-xAxis-tick-labels text")
    expect(axis.first).to_be_visible()
    if width < 768:
        assert chart.bounding_box()["y"] - page.locator(".source").bounding_box()["y"] <= 250
        assert chart.locator(".chart-heading").bounding_box()["y"] < 735
        expect(axis.filter(has_text=re.compile(r"^R1$"))).to_be_visible()
        expect(axis.filter(has_text="Vila Nova")).to_have_count(0)
        expect(button(page, "Ver palpites por confronto").locator(".detail-narrow")).to_be_visible()
        panel = chart.get_by_role("region", name="Detalhes da rodada")
        expect(panel).to_contain_text("1ª rodada")
        button(panel, "Próxima rodada").click()
        expect(panel).to_contain_text("2ª rodada")
        button(panel, "Rodada anterior").click()
        expect(panel).to_contain_text("1ª rodada")
    else:
        expect(axis.filter(has_text="Vila Nova (F)")).to_be_visible()
        expect(chart.get_by_role("region", name="Detalhes da rodada")).to_have_count(0)
        assert "Ver palpites por confronto" in button(page, "Ver palpites por confronto").inner_text()
    button(page, "Ver palpites por confronto").click()
    matches = page.get_by_role("dialog", name=re.compile("^Palpites por confronto"))
    expect(matches).to_be_visible()
    expect(matches.get_by_text("Vila Nova", exact=False).first).to_be_visible()
    button(matches, "Fechar").click()
    expect(button(page, "Ver palpites por confronto")).to_be_focused()
    button(page, "Compartilhar projeção").click()
    sharing = page.get_by_role("dialog", name="Compartilhar projeção")
    expect(sharing.get_by_role("textbox", name="Link da projeção")).to_have_value(
        re.compile(main["version"] + "$")
    )
    page.keyboard.press("Escape")
    expect(sharing).not_to_be_visible()


def check_comparison(page, chart):
    picker = chart.get_by_role("combobox", name="Comparar projeções")
    legend = chart.locator(".legend .comparison")
    summary = page.get_by_role("region", name="Comparação das projeções")
    assert [c.strip() for c in picker.locator(".compare-club").all_text_contents()] == ["Bahia", "Santos"]
    picker.select_option("public:" + alternate["version"])
    expect(legend).to_contain_text(alternate["title"])
    expect(chart.locator(".comparison-note")).to_contain_text("38 palpites diferentes")
    expect(summary).to_contain_text("de concordância")
    button(summary, "Palpites divergentes").click()
    differences = page.get_by_role("dialog", name="Palpites divergentes")
    expect(differences.locator("li")).to_have_count(38)
    page.keyboard.press("Escape")
    button(summary, "Remover comparação").click()
    expect(legend).to_have_count(0)
    picker.select_option("club:Bahia")
    expect(legend).to_contain_text(bahia["title"])
    expect(summary.get_by_text("de concordância", exact=False)).to_have_count(0)
    picker.select_option("rival:public:" + bahia_other["version"])
    expect(legend).to_contain_text(bahia_other["title"])
    picker.select_option("club:Santos")
    expect(legend).to_contain_text("Minha simulação do Santos")
    picker.select_option("")
    expect(legend).to_have_count(0)
    expect(picker).to_have_value("")
    layout(page)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge")
        for width in (1366, 390, 320):
            page = browser.new_page(viewport={"width": width, "height": 844},
                                    is_mobile=width < 768, has_touch=width < 768)
            page.set_default_timeout(15000)
            page.set_default_navigation_timeout(45000)
            expect.set_options(timeout=15000)
            try:
                mock_services(page)
                chart = open_detail(page)
                check_detail(page, chart, width)
                check_comparison(page, chart)
                button(page, "Voltar às projeções").click()
                expect(button(page, "Ver detalhes de " + main["title"])).to_be_visible()
                print(f"{width} px: detalhe, rodadas, ações, comparação e retorno OK", flush=True)
            finally:
                page.close()
