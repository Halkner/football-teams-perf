"""Navegação, partidas e tabela no localhost com API simulada."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

url = 'http://localhost:5187/'
games = json.loads((Path(__file__).resolve().parents[1] / 'data/2027/calendar.json').read_text(encoding='utf8'))['matches']
for game in games:
    game.pop('api',None)
    if game['rodada'] == 1:
        game['api'] = dict(status='FINISHED',matchday=1,utcDate='2027-01-28T01:30:00Z',score=[0,0])
    if game['rodada'] == 2:
        game['api'] = dict(status='POSTPONED',matchday=2,utcDate=None,score=None)
    if game['rodada'] == 3:
        game['api'] = dict(status='TIMED',matchday=3,utcDate='2027-02-10T21:00:00Z',score=None)

def run(browser,w):
    print('RUN',w)
    mobile=w<768
    t=browser.new_page(viewport={'width':w,'height':865},has_touch=mobile,is_mobile=mobile)
    t.set_default_timeout(9000)
    errors=[]
    t.on('pageerror',lambda e: errors.append(str(e)))
    t.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
    t.route('**/data/2027/calendar.json*',lambda r:r.fulfill(content_type='application/javascript',body='export default '+json.dumps(dict(matches=games))))
    def rest(route):
        if failing and 'fc_publications' in route.request.url:
            route.fulfill(status=400,json={'message':'falha de teste'})
        else:
            route.fulfill(json=[])
    failing=True
    t.route('**/rest/v1/**',rest)
    def click(name):
        el=t.get_by_role('button',name=name,exact=True).first
        if mobile: el.tap()
        else: el.click()
    def shot(name):
        assert t.evaluate('document.documentElement.scrollWidth')==w, (name,w)
        if os.getenv('TRACK_SHOTS'):
            t.screenshot(path=str(Path(os.environ['TRACK_SHOTS'])/f'{name}-{w}.png'))
    def nav(name):
        if 768<=w<=1100: click('Menu')
        click(name)
    t.goto(url+'#/calendario/2027/Flamengo',wait_until='domcontentloaded')
    t.locator('.schedule [role=alert]').wait_for()
    failing=False
    click('Tentar novamente')
    t.locator('.plan-filter button').wait_for()
    assert not t.locator('.schedule [role=alert]').count()
    assert t.locator('.mobile-tabs').is_visible()==mobile
    assert '10/02' in t.locator('.next-match').inner_text()
    assert '27/01' in t.locator('.cal-month tr').first.inner_text()
    assert '0 × 0' in t.locator('.cal-month tr').first.inner_text()
    assert t.locator('.cal-month tr').count()==38
    assert t.locator('.cal-month tr').last.get_by_text('Adiado').count()==1
    assert '31/03 a 01/04' in t.locator('.schedule').inner_text()
    shot('jogos')
    t.select_option('[aria-label="Mando"]','CASA')
    assert t.locator('.cal-month tr').count()==19
    t.select_option('[aria-label="Mês"]','1')
    t.select_option('[aria-label="Situação dos jogos"]','next')
    assert t.locator('.cal-month tr').count()==0
    click('Limpar filtros')
    t.select_option('[aria-label="Situação dos jogos"]','pending')
    assert t.locator('.cal-month tr').count()==1
    click('Mostrar palpites')
    click('Abrir página do time')
    click('Voltar ao calendário')
    assert t.locator('.cal-month tr').count()==1
    nav('Classificação')
    assert t.locator('.all-clubs tbody tr').count()==20
    assert 'V vitórias' in t.locator('.rank-key').inner_text()
    assert t.locator('.all-clubs [data-stat=E]').all_text_contents()==['1']*20
    assert t.locator('tbody td[data-zone=groups]').count()==4
    assert t.locator('tbody td[data-zone=down]').count()==4
    t.select_option('[aria-label="Temporada"]','2026')
    t.get_by_text('Classificação final',exact=True).wait_for()
    assert t.locator('.form-strip span').count()==100
    assert t.locator('tbody td[data-zone=groups]').count()==6
    assert t.locator('tbody td[data-zone=sula]').count()==6
    assert t.locator('tbody td[data-zone=playoff]').count()==2
    assert t.locator('.rank-team').first.inner_text()=='Flamengo'
    assert t.locator('.all-clubs [data-stat=J]').all_text_contents()==['38']*20
    shot('tabela')
    t.locator('.rank-team').first.focus()
    t.keyboard.press('Enter')
    t.locator('.season-summary').wait_for()
    assert '1º lugar' in t.locator('.season-summary').inner_text()
    assert '%' in t.locator('.season-summary').inner_text()
    shot('encerrada')
    click('Voltar à classificação')
    t.locator('.rank-team').first.wait_for()
    t.wait_for_function('document.activeElement.classList.contains("rank-team")')
    nav('Calendário')
    t.locator('.plan-filter select').wait_for()
    t.select_option('[aria-label="Mês"]','5')
    click('Ver projeção')
    t.locator('.scenario-meta').wait_for()
    assert 'Palpites certos' in t.locator('.metrics').text_content()
    assert 'Meta original' not in t.locator('.metrics').text_content()
    assert not t.locator('.scenario-section .progress').count()
    shot('historico')
    click('Voltar ao calendário')
    assert t.locator('[aria-label="Mês"]').input_value()=='5'
    t.context.set_offline(True)
    t.locator('.offline').wait_for()
    t.context.set_offline(False)
    t.locator('.offline').wait_for(state='hidden')
    assert not errors, errors
    print('OK',w)
    t.close()

with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge')
    for width in [390,1366,320,768,1024]:
        run(browser,width)
    browser.close()
