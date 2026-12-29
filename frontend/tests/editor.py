"""Editor em Edge, sem acesso aos dados de produção. Execute com o Vite na porta 5187."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

url = 'http://localhost:5187/'
games = json.loads((Path(__file__).resolve().parents[1] / 'data/2027/calendar.json').read_text(encoding='utf8'))['matches']
for game in games:
    game.pop('api', None)
    if game['rodada'] == 1:
        game['api'] = dict(status='FINISHED', matchday=1, utcDate=None, score=[1, 1])
    if game['rodada'] == 2:
        game['api'] = dict(status='POSTPONED', matchday=2, utcDate=None, score=None)

def run(browser, width, height):
    page = browser.new_page(viewport={'width':width,'height':height}, is_mobile=width<900,has_touch=width<900,reduced_motion='reduce')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    page.route('**/data/2027/calendar.json*',lambda r:r.fulfill(content_type='application/javascript',body='export default '+json.dumps(dict(matches=games))))
    page.route('**/rest/v1/**',lambda r:r.fulfill(json=[]))
    page.goto(url,wait_until='domcontentloaded')
    def click(name):
        b=page.get_by_role('button', name=name,exact=True).first
        if width<900: b.tap()
        else: b.click()
    click('Criar projeção')
    editor=page.locator('.editor')
    page.get_by_label('Equipe da projeção').select_option('Bahia')
    assert editor.locator('h1').inner_text().upper()=='BAHIA'
    assert editor.locator('.ed-locked').count()==1
    assert 'Real · Empate' in editor.locator('.ed-locked').inner_text()
    assert editor.locator('[data-round="2"] button').count()==3
    assert editor.evaluate('e=>e.scrollWidth<=e.clientWidth')
    assert page.locator('.editor input').first.evaluate('e=>e.required')
    assert 'Obrigatório' in editor.locator('.ed-name-title').text_content()
    assert 'em lote' in editor.locator('.ed-tools .ed-btn').text_content()
    assert editor.locator('.ed-tools .ed-btn span').evaluate('e=>e.getClientRects().length==1 && e.scrollWidth<=e.clientWidth')
    fields = editor.locator('.ed-field').all()
    assert abs(fields[0].bounding_box()['y'] - fields[1].bounding_box()['y']) < 2
    click('Preencher em lote')
    click('Preencher 37 jogos pendentes')
    click('Revisar projeção')
    assert page.locator('.editor input').evaluate('el=>el===document.activeElement')
    page.locator('.editor input').fill('Teste de rodada')
    click('Returno')
    page.locator('[data-round="38"] [data-r="V"]').click()
    click('Turno')
    click('Próximo pendente')
    marked=page.locator('.ed-mark')
    assert marked.get_attribute('data-round')=='38'
    assert marked.evaluate("""el=>{const r=el.getBoundingClientRect();return r.top>=document.querySelector('.ed-sticky').getBoundingClientRect().bottom && r.bottom<=(document.querySelector('.ed-foot').getBoundingClientRect().top||innerHeight)}""")
    marked.locator('[data-r="E"]').click()
    click('Revisar projeção')
    assert page.locator('.ed-pop .ed-score b').inner_text()=='110'
    click('Salvar e ver simulação')
    page.locator('.personal').wait_for()
    assert '/Bahia/pessoal' in page.url
    page.reload()
    page.locator('.personal').wait_for()
    assert 'Teste de rodada' in page.locator('.personal').inner_text()
    click('Criar do zero')
    click('Projeta FC — Página inicial')
    page.locator('.projection-card').wait_for()
    if 768 <= width <= 1100:
        click('Menu')
    click('Minhas projeções')
    page.locator('.pc-more').first.click()
    click('Editar')
    page.locator('.editor input').fill('Alteração local')
    click('Projeta FC — Página inicial')
    click('Cancelar')
    assert page.locator('.editor input').input_value() == 'Alteração local'
    click('Projeta FC — Página inicial')
    click('Sair sem salvar')
    page.wait_for_url('**/#/projecoes/2027/Bahia')
    page.locator('.projection-card').wait_for()
    assert page.url.endswith('/projecoes/2027/Bahia')
    assert not page.locator('.editor').count()
    assert 'Teste de rodada' in page.locator('.projection-card').first.inner_text()
    assert not errors, errors
    print('OK',width,flush=True)
    page.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge')
    for width,height in [(390,844),(1366,768),(320,640),(768,1024)]:
        run(browser,width,height)
    browser.close()
