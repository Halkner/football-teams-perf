from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='msedge')
    for width in [390,1366]:
        page=browser.new_page(viewport={'width':width,'height':844},is_mobile=width<600,has_touch=width<600)
        page.add_init_script('''window.shifts=[]
            new PerformanceObserver(list=>{
              for(const entry of list.getEntries()) if(!entry.hadRecentInput) shifts.push(entry.value)
            }).observe({type:'layout-shift',buffered:true})''')
        client=page.context.new_cdp_session(page)
        client.send('Network.enable')
        client.send('Network.emulateNetworkConditions',dict(offline=False,latency=120,
            downloadThroughput=500000,uploadThroughput=250000))
        page.goto('http://127.0.0.1:3187/projecao/v1')
        page.evaluate('document.fonts.ready')
        page.wait_for_timeout(600)
        fonts=page.evaluate('''performance.getEntriesByType('resource')
            .filter(x=>x.name.endsWith('.woff2')).map(x=>x.encodedBodySize)''')
        shift=page.evaluate('shifts.reduce((a,b)=>a+b,0)')
        print(width,fonts,'layout shifts',round(shift,5))
        assert len(fonts)==3 and 0<sum(fonts)<100000
        assert shift<0.1
        for style in ['400 16px "Inter Variable"','italic 800 24px "Barlow Condensed"']:
            assert page.evaluate('style=>document.fonts.check(style,"São Paulo · Vitória · Grêmio · Atlético-MG")',style)
        page.close()
    browser.close()
