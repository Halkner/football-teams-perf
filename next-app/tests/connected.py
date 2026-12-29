# Read-only local smoke test. Stop at the OAuth redirect before Google.
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse,parse_qs
import re
base='http://127.0.0.1:3187'
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge')
    for width in (390,1366):
        tab=browser.new_page(viewport={'width':width,'height':850},is_mobile=width<600,has_touch=width<600)
        tab.set_default_timeout(16000)
        oauth=[]
        def guard(route):
            req=route.request
            parsed=urlparse(req.url)
            if parsed.path=='/auth/v1/authorize':
                oauth.append(parse_qs(parsed.query))
                return route.abort()
            if req.url.startswith(base+'/') or (parsed.hostname and parsed.hostname.endswith('.supabase.co') and
              (req.method in ('GET','OPTIONS') or parsed.path.split('/')[-1] in ('fc_publications','fc_catalog','fc_public_details','fc_accuracy'))):
                return route.continue_()
            return route.abort()
        tab.route('**/*',guard)
        resp=tab.goto(base+'/')
        assert resp.ok
        card=tab.locator('#root .projection-card').first
        card.wait_for()
        assert 'Autor de teste' not in card.inner_text()
        card.get_by_text(re.compile('Ver detalhes',re.I)).first.click()
        tab.wait_for_url('**/projecao/*')
        link=tab.url
        tab.reload()
        tab.locator('#root .plot').first.wait_for()
        assert tab.url==link and tab.evaluate('document.body.scrollWidth<=innerWidth')
        login=tab.get_by_role('button',name='Entrar com Google')
        login.click()
        tab.wait_for_timeout(700)
        assert oauth and oauth[0]['provider']==['google'] and oauth[0]['redirect_to']==[base+'/']
        assert 'code_challenge' in oauth[0]
        print(width,'real publication, reload and Google PKCE OK')
        tab.close()
    browser.close()
