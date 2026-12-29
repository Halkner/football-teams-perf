from playwright.sync_api import sync_playwright
import json
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge')
    for w in (390,1366):
        page=browser.new_page(viewport={'width':w,'height':844})
        logs=[]
        page.on('console',lambda msg:logs.append(json.loads(msg.text.split(' ',1)[1])) if msg.text.startswith('projeta.metric ') else None)
        page.goto('http://127.0.0.1:3187/')
        page.wait_for_timeout(450)
        assert not logs
        page.evaluate("sessionStorage.setItem('projeta:metrics','1')")
        page.context.clear_cookies()
        session=page.context.new_cdp_session(page)
        session.send('Network.clearBrowserCache')
        for path in ('/','/projecao/v1','/','/projecao/v1'):
            page.goto('http://127.0.0.1:3187'+path)
            page.wait_for_timeout(650)
            page.get_by_role('button',name='Como funciona?').click()
            page.keyboard.press('Escape')
            page.wait_for_timeout(300)
            print(w,path,page.evaluate('''[...performance.getEntriesByType("navigation"),...performance.getEntriesByType("resource")].filter(x=>x.transferSize>0).reduce((a,x)=>[a[0]+1,a[1]+x.transferSize],[0,0])'''))
        page.evaluate("window.dispatchEvent(new ErrorEvent('error',{message:'private'}))")
        assert 'private' not in str(logs) and 'v1' not in str(logs)
        assert {'card','chart','TTFB','LCP','error'}<={m['name'] for m in logs},logs
        assert {m['visit'] for m in logs}=={'primeira','recorrente'}
        print([(m['name'],m['value']) for m in logs])
        page.close()
    browser.close()
