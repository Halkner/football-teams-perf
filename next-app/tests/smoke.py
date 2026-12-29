from playwright.sync_api import sync_playwright

url = 'http://127.0.0.1:3187/'
with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge')
    for width in (390,1366):
        page = browser.new_page(viewport={'width':width,'height':844},is_mobile=width<600,has_touch=width<600)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url)
        page.locator('.pc-open').click()
        page.locator('.plot :is(.recharts-line-curve,[data-curve])').wait_for(timeout=8000)
        assert page.locator('strong').inner_text()=='88 pts'
        assert page.evaluate('document.body.scrollWidth')==width
        page.get_by_text('Voltar às projeções').click()
        page.locator('.pc-open').wait_for()
        page.goto(url+'projecao/v1')
        page.locator('.plot :is(.recharts-line-curve,[data-curve])').wait_for(timeout=8000)
        slider=page.get_by_role('slider')
        slider.press('Home')
        page.locator('output').filter(has_text='1ª rodada').wait_for(timeout=3000)
        slider.press('End')
        page.locator('output').filter(has_text='88 pts').wait_for(timeout=3000)
        assert page.locator('.plot polyline').get_attribute('points').count(' ')==37
        assert page.locator('.opponent small').first.is_visible()==(width<800)
        assert page.locator('.opponent span').first.is_visible()==(width>=800)
        page.evaluate('document.fonts.ready')
        assert page.locator('.opponent span').count()==38
        assert not page.evaluate("performance.getEntriesByType('resource').some(e=>e.name.includes('/badges/'))")
        assert page.evaluate("document.fonts.check('italic 800 24px Barlow Condensed','São Paulo · Atlético-MG')")
        page.get_by_text('Ver palpites',exact=True).click()
        assert page.locator('dialog.picks-dialog li').count()==38
        page.wait_for_function("Array.from(document.querySelectorAll('dialog img')).every(i=>i.naturalWidth>0)")
        assert page.locator('dialog img[src$="mirassol.webp"]').count()==2
        assert page.locator('dialog[open]').evaluate('e=>e.scrollWidth<=e.clientWidth')
        page.keyboard.press('Escape')
        page.locator('dialog.picks-dialog li').first.wait_for(state='detached')
        assert not errors,errors
        print('OK',width)
        page.close()
    browser.close()

