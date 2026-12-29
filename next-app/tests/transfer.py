import json
from playwright.sync_api import sync_playwright
base='http://127.0.0.1:3187'
old='http://localhost:5187/#/minhas/2027/Flamengo'
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='msedge')
    for w in (390,1366):
        t=b.new_page(viewport=dict(width=w,height=850),is_mobile=w<600,has_touch=w<600)
        t.set_default_timeout(10000)
        t.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base,'http://localhost:5187')) else r.abort())
        t.goto(old)
        t.evaluate('''()=>{
          localStorage.setItem("projeta:favorite","Bahia")
          localStorage.setItem("sb-sensitive","no-copy")
          localStorage.setItem("projeta:guest:2027:Bahia",JSON.stringify([{id:"one",name:"Plano portátil",picks:{"Flamengo/CASA":"E"}}]))
          localStorage.setItem("projeta:draft:guest:2027:Bahia:new:edit",JSON.stringify({name:"Teste",picks:{},source:"no-copy"}))
        }''')
        t.get_by_role('button',name='Importar e exportar dados').click()
        with t.expect_download() as download:
            t.get_by_role('button',name='Exportar dados').click()
        data=download.value.path().read_bytes()
        assert b'no-copy' not in data and len(json.loads(data)['rows'])==2
        t.goto(base+'/minhas')
        t.get_by_role('button',name='Importar e exportar dados').click()
        t.locator('input[type=file]').set_input_files(dict(name='invalid.json',mimeType='application/json',buffer=b'{}'))
        t.get_by_text('Arquivo inválido',exact=False).wait_for()
        t.once('dialog',lambda d:d.accept())
        with t.expect_navigation():
            t.locator('input[type=file]').set_input_files(dict(name='test.json',mimeType='application/json',buffer=data))
        t.get_by_text('Plano portátil',exact=False).wait_for()
        assert t.evaluate("localStorage.getItem('projeta:favorite')")=='Bahia'
        t.get_by_role('button',name='Como funciona?').click()
        t.get_by_role('dialog').wait_for()
        t.keyboard.press('Escape')
        assert t.evaluate('document.activeElement.className')=='help'
        t.context.set_offline(True)
        t.get_by_text('Sem conexão.',exact=False).wait_for()
        t.context.set_offline(False)
        t.goto(base+'/equipes/Flamengo/2027/calendario')
        t.get_by_label('Mando').select_option('CASA')
        assert t.locator('.games li').count()==19
        t.get_by_label('Situação dos jogos').select_option('played')
        t.get_by_text('Nenhum jogo com estes filtros.').wait_for()
        t.get_by_text('Limpar filtros').click()
        t.get_by_text('Mostrar palpites').click()
        t.get_by_label('Projeção',exact=True).select_option('public:v1')
        t.get_by_text('Palpite · Vitória').first.wait_for()
        assert t.evaluate('document.body.scrollWidth<=innerWidth')
        t.close()
        print('Transferência, ajuda e calendário OK',w)
    b.close()
