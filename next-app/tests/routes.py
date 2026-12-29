from playwright.sync_api import sync_playwright
base='http://127.0.0.1:3187'
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge')
    html=b.new_page(java_script_enabled=False)
    html.goto(base+'/projecao/v1')
    assert '88 pts' in html.locator('main').inner_text()
    assert html.locator('link[rel=canonical]').get_attribute('href')==base+'/projecao/v1'
    img=html.locator('meta[property="og:image"]').get_attribute('content')
    assert img==base+'/projecao/v1/imagem'
    response=html.request.get(img)
    assert response.ok and response.body().startswith(b'\x89PNG')
    assert html.request.get(base+'/projecao/removida/imagem').status==404
    assert html.request.get(base+'/projecao/removida').status==404
    assert 'Disallow: /' in html.request.get(base+'/robots.txt').text()
    sitemap=html.request.get(base+'/sitemap.xml')
    assert sitemap.ok and '<urlset' in sitemap.text() and '<loc>' not in sitemap.text()
    for url in [img,base+'/',base+'/equipes/Flamengo/2027',base+'/projecao/v1',base+'/criador/'+'a'*64]:
        assert 'no-store' in html.request.get(url).headers['cache-control'],url
    assert html.request.get(base+'/classificacao/9999').status==404
    for path in ['/admin','/minhas']:
        response=html.request.get(base+path)
        assert 'no-store' in response.headers['cache-control']
        assert 'Login indisponível' in response.text()
        assert response.headers['x-frame-options']=='DENY'
        assert response.headers['x-content-type-options']=='nosniff'
        assert 'content-security-policy-report-only' in response.headers
        assert 'x-powered-by' not in response.headers
    for params,target in [('error=access_denied&next=/minhas','/minhas?login=cancelado'),
                          ('code=fake&next=//example.org','/?login=erro')]:
        response=html.request.get(base+'/auth/callback?'+params,max_redirects=0)
        assert response.status==303 and response.headers['location']==base+target
        assert 'no-store' in response.headers['cache-control']
    html.close()
    for w in [390,1366]:
        t=b.new_page(viewport=dict(width=w,height=844),is_mobile=w<600,has_touch=w<600)
        t.set_default_timeout(5000)
        errors=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        t.on('console',lambda m:errors.append(m.text) if 'hydration' in m.text.lower() else None)
        for path in ['/', '/football-teams-perf/']:
            t.goto(base+path+'#/projecoes/2027/Flamengo/v1')
            t.wait_for_url(base+'/projecao/v1')
            t.get_by_text('Autor de teste',exact=True).click()
            t.locator('article a').click()
            t.get_by_text('Voltar às projeções').click()
            t.wait_for_url(base+'/equipes/Flamengo/2027')
            assert t.evaluate('document.body.scrollWidth<=innerWidth')
        t.goto(base+'/#/projecoes/2027/S%C3%A3o%20Paulo')
        t.get_by_text('Sem projeções nesta prévia.').wait_for()
        t.goto(base+'/?code=test#/projecoes/2027/Flamengo/v1')
        t.wait_for_timeout(400)
        assert '?code=test' in t.url
        for route, selector, count in [
            ('calendario/2027/Flamengo', '.games li', 38),
            ('classificacao/2026/Flamengo', 'tbody tr', 20),
            ('projecoes/2026/Flamengo/historico', 'main strong', 1)
        ]:
            t.goto(base+'/#/'+route)
            rows=t.locator(selector)
            rows.first.wait_for()
            assert rows.count()==count
            assert t.evaluate('document.body.scrollWidth<=innerWidth'), route
            if count==20:
                assert 'Flamengo' in rows.first.inner_text() and '82' in rows.first.inner_text()
            if count==1:
                assert '82 pts reais' in rows.first.inner_text()
                assert '83 pts previstos · 22 acertos em 38 jogos' in t.locator('main').inner_text()
        t.goto(base+'/equipes/Flamengo/2027')
        def slow_table(route):
            t.get_by_text('Carregando…',exact=True).wait_for()
            route.continue_()
        t.route('**/classificacao/2027*',slow_table,times=1)
        if w<981: t.get_by_role('button',name='Menu',exact=True).click()
        t.get_by_text('Classificação',exact=True).click()
        t.get_by_text('← Voltar a Flamengo').click()
        t.wait_for_url(base+'/equipes/Flamengo/2027')
        t.goto(base+'/projecao/removida')
        t.get_by_text('Página indisponível').wait_for()
        t.get_by_text('Voltar ao início').click()
        t.get_by_text('Ver detalhes →').wait_for()
        for path in ['minhas','admin']:
            t.goto(base+'/football-teams-perf/#/'+path+'/2027/Flamengo')
            t.wait_for_url(base+'/'+path)
            t.get_by_text('Login indisponível nesta prévia local.').wait_for()
            assert t.evaluate('document.body.scrollWidth<=innerWidth')
            t.get_by_text('← Voltar às projeções').click()
            t.wait_for_url(base+'/')
        t.goto(base+'/')
        t.get_by_label('Temporada').select_option('2026')
        t.wait_for_url(base+'/equipes/Flamengo/2026')
        t.get_by_text('Ver projeção de 2026').wait_for()
        t.locator('.team-picker button').click()
        assert t.locator('.team-options button').count()==20
        t.get_by_role('button',name='Botafogo').click()
        t.wait_for_url(base+'/equipes/Botafogo/2026')
        t.get_by_label('Temporada').select_option('2027')
        t.get_by_text('Botafogo não está',exact=False).wait_for()
        t.get_by_role('button',name='São Paulo').click()
        t.wait_for_url(base+'/equipes/S%C3%A3o%20Paulo/2027')
        assert t.evaluate('document.body.scrollWidth<=innerWidth')
        t.go_back()
        t.wait_for_url(base+'/equipes/Botafogo/2026')
        t.goto(base+'/minhas')
        t.get_by_text('Simular neste dispositivo',exact=True).click()
        t.get_by_text('Escolher palpites').click()
        t.get_by_label('Nome da projeção').fill('Palpite local')
        t.get_by_role('button',name='Vitória').first.click()
        t.get_by_text('Salvar rascunho',exact=True).click()
        t.get_by_text('Rascunho salvo neste dispositivo.').wait_for()
        t.locator('main a').first.click()
        t.get_by_text('Rascunho Palpite local',exact=False).click()
        assert t.get_by_label('Nome da projeção').input_value()=='Palpite local'
        t.get_by_text('Salvar',exact=True).click()
        t.get_by_text('Editar simulação').wait_for()
        t.reload()
        t.get_by_text('Editar simulação').wait_for()
        assert t.locator('strong').inner_text()=='3 pts'
        assert t.evaluate('document.body.scrollWidth<=innerWidth')
        assert not t.evaluate("localStorage.getItem('projeta:draft:guest:2027:Flamengo:new:edit')")
        t.goto(base+'/equipes/Botafogo/2026')
        t.get_by_text('☆ Favoritar time').click()
        t.get_by_text('★ Time favorito').wait_for()
        t.goto(base+'/')
        t.wait_for_url(base+'/equipes/Botafogo/2026')
        t.goto(base+'/#/projecoes/2027/Flamengo')
        t.wait_for_url(base+'/equipes/Flamengo/2027')
        t.get_by_text('Ir para Botafogo').click()
        t.get_by_text('★ Time favorito').click()
        t.get_by_text('Favorito removido.').wait_for()
        assert not t.evaluate("localStorage.getItem('projeta:favorite')")
        assert not errors, errors
        print('Rotas OK',w)
        t.close()
    for width in [320,390,768,1024,1366]:
        t=b.new_page(viewport=dict(width=width,height=844))
        for year in (2026,2027):
            t.goto(base+'/classificacao/'+str(year))
            t.evaluate('document.fonts.ready')
            assert t.locator('table img').count()==20
            assert t.evaluate('Array.from(document.images).every(i=>i.naturalWidth>0)')
            assert t.evaluate('document.body.scrollWidth<=innerWidth')
            assert t.evaluate("Array.from(document.fonts).some(f=>f.family.includes('Inter') && f.status==='loaded')")
        t.close()
    b.close()
