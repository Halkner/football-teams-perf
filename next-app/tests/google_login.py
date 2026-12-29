"""Exercita a navegação de login com respostas simuladas do Google e Supabase."""
import hashlib
import json
import os
from urllib.parse import urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

from csp import Fixture, local_preview
from details import picks


GOOGLE = "https://accounts.google.com/gsi/client"
PATH = "/entrar"
GUEST_ID = "39c58251-c1fd-4ebe-a2b9-e2f9fb322984"
LIBRARY = "/minhas?temporada=2027&equipe=Flamengo"

GOOGLE_FIXTURE = """
let options;
window.google = {accounts: {id: {
  initialize(config) { options = config; },
  renderButton(container, style) {
    const button = document.createElement('button');
    button.textContent = 'Continuar com Google';
    button.dataset.theme = style.theme;
    button.style.width = style.width + 'px';
    button.onclick = () => options.callback({credential: options.nonce});
    container.append(button);
  }
}}};
"""


def visit(browser, origin, provider, width, api):
    api.fixture = Fixture(local=True)
    page = browser.new_page(viewport={"width": width, "height": 844},
                            is_mobile=width < 768, has_touch=width < 768)
    tokens = []
    allow_google = False

    def route_request(route):
        request = route.request
        if request.url == GOOGLE:
            if allow_google:
                route.fulfill(content_type="application/javascript", body=GOOGLE_FIXTURE)
            else:
                route.abort()
        elif request.url.startswith(origin + "/"):
            route.continue_()
        elif request.url.startswith(provider + "/"):
            path = urlsplit(request.url).path
            data = request.post_data_json or {}
            if path == "/auth/v1/token":
                assert data["provider"] == "google"
                assert data["id_token"] == hashlib.sha256(data["nonce"].encode()).hexdigest()
                tokens.append(data["provider"])
                route.fulfill(json=api.fixture.session)
            else:
                status, content = api.fixture.rest(path, request.headers.get("authorization"), data)
                route.fulfill(status=status, json=content)
        else:
            route.abort()

    page.route("**/*", route_request)
    try:
        html = page.request.get(origin + PATH)
        assert html.ok and "Carregando o Google" in html.text()
        page.goto(origin + LIBRARY)
        page.get_by_role("button", name="Entrar na minha conta").click()
        expect(page.get_by_role("heading", name="Acesse suas projeções")).to_be_visible()
        expect(page.get_by_role("alert").get_by_text("Não conseguimos carregar o botão do Google.")).to_be_visible()
        page.get_by_role("link", name="Voltar para Minhas projeções").click()
        expect(page).to_have_url(origin + LIBRARY)

        allow_google = True
        if width < 768:
            local_plan = {"id": GUEST_ID, "name": "Cópia neste navegador", "picks": picks("Flamengo", "V")}
            page.evaluate("value => localStorage.setItem('projeta:guest:2027:Flamengo', value)", json.dumps([local_plan]))
            page.reload()
            page.get_by_role("button", name="Ver detalhes de Cópia neste navegador").click()
            page.get_by_role("button", name="Entrar e salvar na minha conta").click()
            expect(page.get_by_role("heading", name="Salve na sua conta")).to_be_visible()
            page.get_by_role("link", name="Voltar à simulação").click()
            page.get_by_role("button", name="Entrar e salvar na minha conta").click()
            expect(page.get_by_role("heading", name="Salve na sua conta")).to_be_visible()
        else:
            page.goto(origin + PATH + "?" + urlencode({"next": "//example.invalid/"}))
            expect(page.get_by_role("link", name="Continuar sem entrar")).to_have_attribute("href", "/minhas")

        official = page.get_by_role("button", name="Continuar com Google")
        expect(official).to_be_visible()
        expect(official).to_have_attribute("data-theme", "filled_black")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        official.click()
        if width < 768:
            expect(page.get_by_role("heading", name="Importar simulação local")).to_be_visible()
            assert page.evaluate("sessionStorage.getItem('projeta:import')") == GUEST_ID
            assert page.evaluate("Boolean(localStorage.getItem('projeta:guest:2027:Flamengo'))")
        else:
            expect(page.get_by_role("heading", name="Minhas projeções")).to_be_visible()
            assert urlsplit(page.url).path == "/minhas"
        expect(page.get_by_role("button", name="Sair", exact=True)).to_be_visible()
        assert tokens == ["google"]
        print(f"{width} px: entrada, alternativa de retorno e sessão simulada conferidas", flush=True)
    finally:
        page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge" if os.name == "nt" else None)
        local_preview(browser, validate=visit, environment={
            "VERCEL_ENV": "production", "GOOGLE_LOGIN_CLIENT_ID": "login-fixture.apps.googleusercontent.com",
        })
