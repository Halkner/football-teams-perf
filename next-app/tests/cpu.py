from playwright.sync_api import sync_playwright
from statistics import median

with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge')
    for width in (390,1366):
        for route in ('/','/projecao/v1','/equipes/Flamengo/2027/calendario','/minhas','/admin'):
            samples=[]
            for _ in range(3):
                page=browser.new_page(viewport=dict(width=width,height=844),is_mobile=width==390,has_touch=width==390)
                session=page.context.new_cdp_session(page)
                session.send('Performance.enable')
                session.send('Emulation.setCPUThrottlingRate',dict(rate=4 if width==390 else 1))
                def metrics():
                    return {m['name']:m['value'] for m in session.send('Performance.getMetrics')['metrics']}
                before=metrics()
                page.goto('http://127.0.0.1:3187'+route,wait_until='commit')
                mark='projeta-chart-ready' if route.startswith('/projecao/') else 'projeta-shell-ready'
                page.wait_for_function("key=>performance.getEntriesByName(key).length>0",arg=mark,timeout=6000)
                ready=page.evaluate("key=>performance.getEntriesByName(key)[0].startTime",mark)
                after=metrics()
                samples.append([ready]+[(after[k]-before[k])*1000 for k in ('TaskDuration','ScriptDuration')])
                page.close()
            print(width,route,*[round(median(x)) for x in zip(*samples)],flush=True)
    browser.close()
