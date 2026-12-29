"""Validação local em Edge. Calendário congelado e serviços externos simulados. Rode com o Vite na porta 5187."""
from playwright.sync_api import sync_playwright
import sys, json, base64, time
from pathlib import Path
url = 'http://localhost:5187/'
games = json.load(open(Path(__file__).resolve().parents[1] / 'data/2027/calendar.json', encoding='utf8'))['matches']
for game in games:
    game.pop('api', None)
picks = {}
for m in games:
    if 'Flamengo' not in [m['mandante'], m['visitante']]:
        continue
    k = m['visitante'] + '/CASA' if m['mandante'] == 'Flamengo' else m['mandante'] + '/FORA'
    picks[k] = 'D' if m['rodada'] in [7, 28] else 'E' if m['rodada'] <= 11 else 'V'
main = dict(version='v1', creator_id='a'*64, byline='Autor de teste', title='Projeção original', picks=picks, pinned=False, preferred=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge')

    def test(role, w):
        print('RUN', role, w, flush=True)
        t = b.new_page(viewport={'width': w, 'height': 844}, has_touch=w < 600, is_mobile=w < 600)
        t.set_default_timeout(15000)
        errors = []
        t.on('pageerror', lambda e: errors.append(str(e)))

        rows = []
        fail_profile = ''
        mine = []
        png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
        photo = 'https://example.org/avatar.png'
        profile = dict(name='Projeta FC',bio='Projeções para o Brasileirão.')
        contrast = dict(picks)
        contrast.pop(list(picks)[-1])
        for key in list(contrast)[:2]:
            contrast[key] = 'D' if contrast[key] != 'D' else 'V'
        public = [main.copy(), dict(main, version='v2', picks=contrast, title='Projeção de teste ' + 'B' * 55)]
        staff = [dict(uid='2', email='teste@example.org', byline='Criador', preferred=False, total=1)]

        def api(route):
            r = route.request
            op = r.url.split('?')[0].split('/')[-1]
            args = r.post_data_json or {}

            def send(x):
                return route.fulfill(json=x)
            if op == 'fc_author_profile':
                return send(profile)
            if op == 'fc_save_author':
                profile['bio'] = args['p_bio']
                profile['logo'] = args['p_logo']
                return route.fulfill(status=204)
            if op == 'fc_role':
                return send(role)
            if op == 'fc_catalog' and args['p_season']==2026: return send([])
            if op == 'fc_catalog':
                return send([dict(version='v5', team='Bahia'),dict(version='v1', team='Flamengo', published_at='2026-12-19T21:00:00Z')])
            if op == 'fc_publications' and fail_profile in (args['p_team'], 'all'):
                return route.fulfill(status=400,json={'message':'Erro de teste'})
            if op == 'fc_publications' and args['p_team']=='Bahia':
                alt = {(m['visitante']+'/CASA' if m['mandante']=='Bahia' else m['mandante']+'/FORA'):'E' for m in games if 'Bahia' in [m['mandante'],m['visitante']]}
                return send([dict(main,version='v5',title='Equilíbrio',picks=alt),dict(main,version='v6',title='Invicto',picks={k:'V' for k in alt})])
            if op == 'fc_publications':
                return send(sorted(public, key=lambda x: not x['pinned']) if args['p_team'] == 'Flamengo' and args['p_season'] == 2027 else [])
            if op == 'fc_my_publications':
                return send(mine)
            if op == 'fc_public_details' and fail_profile == 'bio':
                return route.fulfill(status=400,json={'message':'Perfil indisponível'})
            if op == 'fc_public_details':
                logo = 'data:image/png;base64,' + base64.b64encode(png).decode() if args['p_version'] != 'v4' else None
                return send(dict(verified=True, logo=logo, description='Um texto com espaços.'))
            if op == 'fc_publish':
                src = next((x for x in rows if x['id'] == args['p_source']))
                mine[:] = [dict(version='v3', source=src['id'], title=src['name'], team='Flamengo', season=2027, pinned=False)]
                public[:] = [x for x in public if x['version']!='v3']
                public.append(dict(main,version='v3',title=src['name'],picks={p['opponent']+'/'+p['venue']:p['result'] for p in src['predictions']}))
                return send('v3')
            if op == 'fc_unpublish':
                public[:] = [x for x in public if x['version']!='v3']
                mine.clear()
            if op == 'fc_staff_list':
                return send(staff)
            if op == 'fc_prefer':
                staff[0]['preferred'] = bool(args['p_user'])
            if op == 'fc_pin':
                for x in public:
                    x['pinned'] = args['p_version'] == x['version']
            if op == 'projections':
                if r.method == 'GET':
                    if role=='user' and 'updated_at' in r.url:
                        return route.fulfill(status=400,json=dict(code='42703',message='column updated_at does not exist'))
                    if 'select=team&' in r.url:
                        assert 'season=eq.2027' in r.url and 'user_id=eq.mock' in r.url
                        return send([dict(team='Santos'),dict(team='Santos'),dict(team='Bahia')])
                    if 'team=eq.Santos' in r.url:
                        return send([dict(team='Santos', season=2027, id='private-S',name='Minha do Santos',predictions=[])])
                    return send(rows)
                if r.method == 'POST':
                    row = {**args, 'id': 'plan' + str(len(rows) + 1), 'predictions': []}
                    rows.append(row)
                else:
                    row = next((x for x in rows if 'id=eq.' + x['id'] in r.url))
                    if r.method == 'PATCH':
                        row.update(args)
                    else:
                        rows.remove(row)
                return send(dict(id=row['id']))
            if op == 'predictions':
                for m in args:
                    ps = next((x['predictions'] for x in rows if x['id'] == m['projection_id']))
                    ps[:] = [x for x in ps if (x['opponent'], x['venue']) != (m['opponent'], m['venue'])] + [m]
            return route.fulfill(status=204)

        def click(s):
            el = t.get_by_role('button', name=s, exact=True).first
            if w < 600:
                el.tap()
            else:
                el.click()

        def nav(s):
            if 768 <= w <= 1100 or (w < 768 and s == 'Administração'):
                click('Menu')
            click(s)
        t.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
        t.route('**/data/2027/calendar.json*', lambda r: r.fulfill(content_type='application/javascript', body='export default ' + json.dumps(dict(matches=games))))
        t.route('**/rest/v1/**', api)
        t.route('**/auth/v1/authorize*', lambda r: r.fulfill(body='Google'))
        t.route(photo, lambda r: r.fulfill(content_type='image/png', body=png))
        t.route('**/auth/v1/logout*', lambda r: r.fulfill(json={}))
        if role == 'guest':
            t.add_init_script('''localStorage.setItem("projeta:guest:2027:Santos",JSON.stringify([{id:"guest-S",name:"Simulação local",picks:{}}]));
            localStorage.setItem("projeta:guest:2026:Palmeiras",JSON.stringify([{id:"guest-P",name:"Outro ano",picks:{}}]))''')
        t.goto(url, wait_until='domcontentloaded')
        if role=='guest':
            pattern = '**/rest/v1/rpc/fc_publications*'
            waiting = []
            def hold_empty(route):
                if route.request.post_data_json['p_team'] == 'Palmeiras':
                    waiting.append(route)
                else:
                    route.fallback()
            t.route(pattern, hold_empty)
            t.goto(url+'?empty#/projecoes/2027/Palmeiras/removida')
            t.locator('.waiting-team').filter(has_text='Palmeiras').wait_for()
            t.evaluate('document.fonts.ready')
            create = t.locator('.controls .primary')
            position = create.bounding_box()
            assert 'sem login' in t.locator('.intro').inner_text()
            for _ in range(60):
                if waiting: break
                t.wait_for_timeout(50)
            assert waiting
            for request in waiting:
                request.fulfill(json=[])
            t.unroute(pattern)
            t.locator('.empty-team').wait_for()
            assert 'não está mais disponível' in t.locator('.empty-team').inner_text().lower()
            assert 'Confira as outras' not in t.locator('main').inner_text()
            assert abs(create.bounding_box()['y'] - position['y']) < 1
            t.goto(url+'#/projecoes/2027/Flamengo/removida')
            t.get_by_text('Confira as outras projeções',exact=False).wait_for()
            t.select_option('select[aria-label=Equipe]','Bahia')
            click('Favoritar time')
            t.goto(url+'?favorite')
            assert t.locator('select[aria-label=Equipe]').input_value()=='Bahia'
            t.goto(url+'#/projecoes/2027/Flamengo')
            assert t.locator('select[aria-label=Equipe]').input_value()=='Flamengo'
            click('Ir para Bahia ↗')
            click('Time favorito')
            t.select_option('select[aria-label=Equipe]','Flamengo')
        if role != 'guest':
            nav('Minhas projeções')
            if role == 'user':
                t.evaluate('''picks => localStorage.setItem('projeta:draft:guest:2027:Flamengo:new:edit',
                    JSON.stringify({name:'Antes do login', picks, source:''}))''', picks)
                t.reload()
                t.locator('.draft-entry').filter(has_text='Antes do login').wait_for()
            click('Entrar com Google')
            token = 'eyJhbGciOiJIUzI1NiJ9.' + base64.urlsafe_b64encode(json.dumps({'exp': int(time.time()) + 3600}).encode()).decode().rstrip('=') + '.YWJj'
            session = dict(access_token=token, refresh_token='mock', expires_in=3600, token_type='bearer', user=dict(id='mock', user_metadata=dict(avatar_url=photo, full_name='Uma Conta de Teste com Nome Muito Comprido')))
            t.route('**/auth/v1/token**', lambda r: r.fulfill(json=session))
            t.goto(url + '?code=test')
            t.locator('.library').wait_for()
            if role == 'user':
                click('Continuar neste dispositivo')
                assert t.locator('.editor input').input_value() == 'Antes do login'
                t.locator('.editor input').fill('Cenário local')
                t.go_back()
                click('Cancelar')
                assert t.locator('.editor input').input_value() == 'Cenário local'
                click('Revisar projeção')
                click('Salvar e ver simulação')
                t.locator('.source strong').get_by_text('Cenário local').wait_for()
                assert not rows
                pattern = '**/rest/v1/projections*'
                t.route(pattern, lambda r: r.fulfill(status=500,json={'message':'offline'}))
                click('Voltar a Minhas projeções')
                t.locator('.account-failure').wait_for()
                assert not t.locator('.draft-entry').count()
                local = t.locator('article').filter(has_text='Cenário local')
                local.wait_for()
                assert t.evaluate('document.body.scrollWidth') == w
                t.unroute(pattern)
                click('Tentar novamente')
                t.locator('.pc-filters').wait_for()
                assert local.count() == 1
                t.evaluate("localStorage.removeItem('projeta:guest:2027:Flamengo')")
                t.reload()
                t.locator('.library').wait_for()
            click('Criar projeção')
            t.locator('.editor').wait_for()
            click('Voltar')
            t.locator('.library').wait_for()
            nav('Projeções')
        t.locator('.projection-card.featured').wait_for()
        t.evaluate("localStorage.setItem('projeta:draft:another-account:2027:Flamengo:new:edit',JSON.stringify({name:'Privado',picks:{}}))")
        assert t.locator('.projection-card').count() == 2
        t.locator('.projection-card.featured').get_by_text('Publicada em 19/12/2026').wait_for()
        t.locator('.card-key').filter(has_text='Criador autorizado').wait_for()
        assert 'destaque da equipe' in t.locator('.card-key').inner_text()
        assert t.get_by_text('Escolher meu time', exact=True).is_visible()
        assert t.get_by_role('combobox', name='Equipe', exact=True).count()==1
        t.select_option('.home-sort select','high')
        t.select_option('.home-sort select','main')
        assert not t.locator('.chart').count()
        t.locator('.projection-card img.account-avatar').nth(1).wait_for()
        assert t.locator('.projection-card img').evaluate_all("imgs => imgs.every(i=>i.src.startsWith('data:image/png'))")
        t.locator('.projection-card.featured').click()
        t.locator('.loss-link').wait_for()
        assert t.url.endswith('/v1')
        if w == 390:
            assert t.locator('.plot').bounding_box()['y'] < t.locator('.mobile-tabs').bounding_box()['y']
        if role=='guest':
            fail_profile = 'Bahia'
            t.locator('.creator-link').click()
            t.locator('.creator-banner').wait_for()
            warning = t.locator('.profile-warning')
            assert 'Bahia' in warning.inner_text()
            assert t.locator('.creator-page .projection-card').count()==2
            fail_profile = 'bio'
            click('Tentar novamente')
            warning.filter(has_text='dados do perfil').wait_for()
            assert t.locator('.creator-page .projection-card').count()==4
            fail_profile = 'all'
            click('Tentar novamente')
            warning.filter(has_text='dados anteriores').wait_for()
            assert t.locator('.creator-page .projection-card').count()==4
            fail_profile = ''
            click('Tentar novamente')
            warning.wait_for(state='detached')
            assert t.url.endswith('/criador/'+'a'*64)
            assert t.locator('.creator-page .projection-card').count()==4
            assert t.evaluate('document.body.scrollWidth')==w
            t.reload()
            t.locator('.creator-page .pc-open').first.click()
            click('Voltar ao criador')
            click('Voltar à projeção')
            t.locator('.loss-link').wait_for()
        click('Voltar às projeções')
        t.locator('.projection-card.featured').wait_for()
        t.go_forward()
        t.locator('.loss-link').wait_for()
        assert t.locator('.chart select').count()==1
        t.locator('option[value="club:Santos"]').wait_for(state='attached')
        assert t.locator('.compare-club').all_text_contents()==['Bahia','Santos']
        assert not t.locator('.plan-tools button').filter(has_text='Editar').count()
        if w < 768:
            panel = t.locator('.round-panel')
            assert '1ª rodada' in panel.inner_text()
            assert t.get_by_label('Rodada anterior').is_disabled()
            click('Próxima rodada')
            assert '2ª rodada' in panel.inner_text()
            click('Rodada anterior')
            plot = t.locator('.plot')
            plot.tap(position=dict(x=plot.bounding_box()['width']*0.65,y=90))
            t.wait_for_function("!document.querySelector('.round-controls strong').textContent.startsWith('1ª rodada')",timeout=3000)
            assert not t.locator('.chart .tip').count()
            surface = t.locator('.plot rect[fill="transparent"]').last
            surface.tap(position=dict(x=surface.bounding_box()['width']-1,y=60))
            t.get_by_text('38ª rodada',exact=True).wait_for()
            assert t.get_by_label('Próxima rodada').is_disabled()
        else:
            assert not t.locator('.round-panel').count()
            t.locator('.plot').hover()
            t.locator('.tip .tip-fixture').first.wait_for()
        t.select_option('.chart select','public:v2')
        assert '2 palpites diferentes em 37 jogos' in t.locator('.comparison-note').inner_text()
        assert '35 de 37' in t.locator('.duel-summary').inner_text()
        assert '94,6%' in t.locator('.duel-summary').inner_text()
        assert t.evaluate('document.body.scrollWidth') == w
        click('Palpites divergentes')
        assert t.locator('.duel-list li').count()==2
        assert t.get_by_role('dialog').evaluate('d => d.scrollWidth <= d.clientWidth')
        click('Fechar')
        click('Remover comparação')
        assert not t.locator('.duel').count()
        t.select_option('.chart select','club:Bahia')
        t.locator('.comparison').wait_for()
        assert 'Bahia' in t.locator('.comparison').inner_text()
        assert 'concordância' not in t.locator('.duel').inner_text()
        assert t.locator('.duel tbody tr').first.locator('td').all_text_contents()==['88','26','10','2']
        assert t.locator('.duel tbody tr').last.locator('td').all_text_contents()==['38','0','38','0']
        assert '50 pontos a mais' in t.locator('.comparison-note').inner_text()
        assert 'palpite' not in t.locator('.comparison-note').inner_text()
        assert '50 pontos' in t.locator('.duel-summary').inner_text()
        assert '38' in t.locator('.end-value').all_text_contents()
        assert '88' in t.locator('.end-value').all_text_contents()
        assert t.locator('.chart select').count()==1
        assert t.locator('.chart select').input_value()=='rival:public:v5'
        t.select_option('.chart select','rival:public:v6')
        assert 'Invicto' in t.locator('.comparison').inner_text()
        assert '114' in t.locator('.end-value').all_text_contents()
        t.select_option('.chart select','club:Santos')
        t.locator('.comparison').filter(has_text='Santos').wait_for()
        assert ('Simulação local' if role=='guest' else 'Minha do Santos') in t.locator('.comparison').inner_text()
        t.select_option('[aria-label="Comparar projeções"]','')
        click('Sobre a projeção')
        t.get_by_role('dialog').get_by_text('Um texto com espaços.').wait_for()
        t.keyboard.press('Escape')
        click('Compartilhar projeção')
        t.get_by_role('dialog').get_by_label('Link da projeção').wait_for()
        click('Fechar')
        if role in ['creator', 'admin']:
            click('Meu perfil público')
            bio = t.get_by_label('Biografia')
            bio.wait_for()
            assert t.get_by_role('dialog').evaluate('d => d.scrollWidth <= d.clientWidth')
            avatar = t.locator('.account .account-avatar')
            assert avatar.get_attribute('src') == photo
            t.locator('.profile-form input[type=file]').set_input_files(dict(name='logo.png',mimeType='image/png',buffer=png))
            t.get_by_text('Remover foto').wait_for()
            bio.fill('Biografia atualizada')
            t.locator('.profile-preview').get_by_text('Biografia atualizada').wait_for()
            click('Salvar perfil')
            t.get_by_text('Dados públicos atualizados.').wait_for()
            t.keyboard.press('Escape')
            assert t.locator('.account-profile').evaluate('b => document.activeElement === b')
            click('Meu perfil público')
            bio.wait_for()
            assert bio.input_value() == 'Biografia atualizada'
            assert avatar.get_attribute('src').startswith('data:image/jpeg')
            click('Remover foto')
            click('Salvar perfil')
            t.get_by_text('Dados públicos atualizados.').wait_for()
            assert avatar.get_attribute('src') == photo
            click('Fechar')
        else:
            assert not t.locator('.account-profile').count()
        t.wait_for_timeout(200)
        if w < 600:
            click('Menu')
            t.keyboard.press('Escape')
            assert t.locator('.menu').evaluate('e=>document.activeElement===e')
        assert t.evaluate('document.body.scrollWidth') == w
        t.locator('.loss-link').click()
        assert t.locator('.breakdown tbody tr').count() == 2
        t.select_option('[aria-label=Turno]', '1')
        assert t.locator('.breakdown tbody tr').count() == 1
        click('Fechar')
        click('Ver calendário')
        if w >= 600:
            t.locator('.cal-month table').first.wait_for()
            t.reload()
            t.locator('.cal-month table').first.wait_for()
        t.locator('.cal-month table').first.wait_for()
        t.locator('.plan-filter select').wait_for()
        assert t.locator('.plan-filter select').input_value()=='public:v1'
        assert t.locator('.cal-month tr').count()==38
        assert t.locator('.cal-month [data-result=D]').count()==2
        assert 'Empate' in t.locator('.next-pick').inner_text()
        assert not t.locator('.plan-filter button').count()
        t.select_option('.plan-filter select','public:v2')
        assert 'Derrota' in t.locator('.next-pick').inner_text()
        assert t.locator('.plan-filter button').is_visible()
        t.select_option('.plan-filter select','none')
        assert not t.locator('.next-pick').count()
        t.select_option('.plan-filter select','public:v1')
        assert not t.locator('.plan-filter button').count()
        click('Voltar à projeção')
        t.locator('.open-matches').wait_for()
        assert t.locator('.breakdown tbody tr').count() == 1
        t.wait_for_timeout(200)
        if w >= 600:
            assert t.evaluate('document.activeElement.dataset.returnFocus') == 'fixtures'
        t.go_forward()
        t.locator('.cal-month table').first.wait_for()
        nav('Classificação')
        assert t.locator('tbody tr').count() == 20
        nav('Projeções')
        t.locator('.projection-card.featured').click()
        t.select_option('.controls select', 'public:v2')
        assert t.evaluate('document.body.scrollWidth') == w
        t.select_option('.controls select', 'public:v1')
        click('Criar do zero')
        if role == 'guest':
            t.locator('.editor input').fill('Descartar este teste')
            t.go_back()
            click('Sair sem salvar')
            t.locator('.editor').wait_for(state='detached')
            assert not t.evaluate("sessionStorage.getItem('projeta:draft:guest:2027:Flamengo:new:edit:recovery')")
            click('Criar do zero')
        t.locator('.editor input').fill('Rascunho de teste')
        t.locator('.ed-choices button').nth(2).click()
        click('Preencher em lote')
        click('Fora')
        click('Empate')
        click('Preencher 18 jogos pendentes')
        assert t.locator('.ed-choices button').nth(2).get_attribute('aria-pressed')=='true'
        assert t.locator('.ed-choices button[aria-pressed=true]').count()==19
        click('Turno')
        assert t.locator('.ed-choices .ed-game').count()==19
        click('Returno')
        click('Próximo pendente')
        assert int(t.locator('.ed-mark').get_attribute('data-round'))>19
        t.locator('.ed-mark button').first.click()
        click('Desfazer última alteração')
        t.locator('[data-filter=missing]').click()
        assert t.locator('.ed-choices .ed-game').count()==19
        click('Preencher em lote')
        click('Limpar todos os palpites')
        click('Limpar todos')
        assert not t.locator('.ed-choices button[aria-pressed=true]').count()
        click('Desfazer última alteração')
        assert t.locator('.ed-choices button[aria-pressed=true]').count()==19
        click('Salvar rascunho neste dispositivo')
        nav('Minhas projeções')
        t.locator('.draft-entry').wait_for()
        assert '19 de 38' in t.locator('.draft-entry').inner_text()
        assert 'Privado' not in t.locator('.library').inner_text()
        if role=='guest':
            t.reload()
        click('Continuar editando')
        assert t.locator('.editor input').input_value()=='Rascunho de teste'
        assert t.locator('.ed-choices button').nth(2).get_attribute('aria-pressed')=='true'
        click('Voltar')
        click('Descartar')
        click('Descartar rascunho')
        t.locator('.draft-entry').wait_for(state='detached')
        assert not t.locator('.draft-entry').count()
        nav('Projeções')
        t.locator('.projection-card.featured').click()
        t.locator('.copy-plan button').click()
        t.locator('.editor input').fill('Realista')
        click('Revisar projeção')
        click('Voltar aos palpites')
        click('Revisar projeção')
        click('Salvar e ver simulação' if role=='guest' else 'Salvar projeção')
        t.locator('.source strong').get_by_text('Realista').wait_for()
        assert t.locator('.scenario-section').count() == 1
        assert t.locator('.personal .chart').count() == 1
        assert not t.locator('.creator-section .chart').count()
        assert not t.locator('.match-list[open]').count()
        t.locator('.personal .open-matches').click()
        assert t.locator('.personal .match-list[open] tbody tr').count() == 38
        assert t.locator('.match-list[open]').evaluate('d => d.scrollWidth <= d.clientWidth')
        t.keyboard.press('Escape')
        assert t.locator('.personal .open-matches').evaluate('b => document.activeElement === b')
        assert not t.locator('.personal .copy-plan').count()
        assert t.locator('.personal .chart select').input_value() == ''
        t.select_option('.personal .chart select', 'public:v1')
        assert t.locator('.personal .comparison').count() == 1
        assert not t.locator('.creator-section .comparison').count()
        assert '100%' in t.locator('.duel-summary').inner_text()
        assert not t.locator('.duel-summary button').count()
        click('Duplicar')
        assert 'Realista (cópia)' == t.locator('.editor input').input_value()
        click('Voltar')
        click('Editar')
        t.locator('.ed-choices button').nth(2).click()
        click('Revisar projeção')
        click('Salvar alterações')
        t.locator('.duel-summary button').wait_for()
        assert '1 palpite diferente' in t.locator('.comparison-note').inner_text()
        assert '37 de 38' in t.locator('.duel-summary').inner_text()
        assert t.evaluate('document.body.scrollWidth')==w
        nav('Minhas projeções')
        t.locator('article').filter(has_text='Realista').locator('.pc-more').click()
        click('Duplicar')
        t.locator('.editor input').fill('Alternativa (cópia)')
        click('Salvar rascunho neste dispositivo')
        click('Continuar editando')
        click('Revisar projeção')
        click('Criar cópia')
        card = t.locator('article').filter(has_text='(cópia)')
        card.locator('.pc-more').click()
        click('Editar')
        t.locator('.editor input').fill('Otimista')
        t.locator('.ed-choices button').nth(2).click()
        click('Salvar rascunho neste dispositivo')
        click('Continuar editando')
        assert t.locator('.editor input').input_value()=='Otimista'
        click('Revisar projeção')
        click('Salvar alterações')
        card = t.locator('article').filter(has_text='Otimista')
        card.wait_for()
        t.select_option('[aria-label="Filtrar equipe"]', 'Flamengo')
        card.locator('.pc-open').click()
        t.locator('.source strong').get_by_text('Otimista').wait_for()
        click('Voltar a Minhas projeções')
        card.wait_for()
        assert not t.locator('.draft-entry').count()
        assert t.locator('[aria-label="Filtrar equipe"]').input_value() == 'Flamengo'
        if role in ['creator', 'admin']:
            card.locator('.pc-more').click()
            click('Publicar')
            assert t.locator('.preview-games>div').count()==38
            assert t.locator('.publish-preview').evaluate('e=>e.scrollWidth<=e.clientWidth')
            click('Cancelar')
            assert not mine
            card.locator('.pc-more').click()
            click('Publicar')
            click('Confirmar publicação')
            card.get_by_text('Sincronizada').wait_for()
            t.locator('.view-public').click()
            t.locator('.creator-section .scenario-meta').filter(has_text='Otimista').wait_for()
            assert t.url.endswith('/v3')
            click('Voltar a Minhas projeções')
            card.get_by_text('Sincronizada').wait_for()
            assert t.locator('[aria-label="Filtrar equipe"]').input_value()=='Flamengo'
            card.locator('.pc-more').click()
            click('Editar')
            t.locator('.ed-choices [data-r=V]').first.click()
            click('Revisar projeção')
            click('Salvar alterações')
            card.get_by_text('Alterações pendentes').wait_for()
            card.locator('.pc-tag.published').wait_for()
            card.locator('.pc-more').click()
            click('Descrição e vídeo')
            t.get_by_label('Descrição da projeção').fill('Descrição atualizada')
            click('Salvar detalhes')
            t.get_by_role('dialog').get_by_text('Dados públicos atualizados.').wait_for()
            click('Fechar')
            card.locator('.pc-more').click()
            click('Atualizar publicação')
            click('Confirmar atualização')
            card.get_by_text('Sincronizada').wait_for()
            assert t.locator('.view-public').is_visible()
            card.locator('.pc-more').click()
            t.locator('dialog[open]').get_by_role('button',name='Ver versão pública').click()
            t.locator('.creator-section .scenario-meta').filter(has_text='Otimista').wait_for()
            assert t.url.endswith('/v3')
            click('Voltar a Minhas projeções')
            card.get_by_text('Sincronizada').wait_for()
            card.locator('.pc-more').click()
            click('Despublicar')
            click('Retirar publicação')
            card.locator('.pc-tag.private').wait_for()
        else:
            assert t.get_by_text('Publicar', exact=True).count() == 0
        card.locator('.pc-more').click()
        click('Excluir')
        click('Cancelar')
        card.locator('.pc-more').click()
        click('Excluir')
        click('Confirmar exclusão')
        card.wait_for(state='detached')
        assert t.locator('article').count() == 1
        if role == 'user':
            t.evaluate('data=>localStorage.setItem("projeta:guest:2027:Flamengo",JSON.stringify([data]))',dict(id='guest-F', name='Palpites locais',picks={k:'V' for k in picks},updatedAt='2026-12-18T12:00:00Z'))
            nav('Projeções')
            nav('Minhas projeções')
            t.locator('.pc-tag.local').wait_for()
            t.select_option('.pc-sort select','high')
            assert 'Palpites locais' in t.locator('article').first.inner_text()
            t.select_option('.pc-sort select','low')
            assert 'Realista' in t.locator('article').first.inner_text()
            t.select_option('[aria-label="Filtrar visibilidade"]','local')
            assert t.locator('article').count()==1
            t.locator('.pc-more').click()
            click('Importar para minha conta')
            t.locator('.import button').first.click()
            t.get_by_text('Simulação importada.',exact=False).wait_for()
            assert t.locator('.pc-tag.local').count()==1
            assert t.locator('.pc-tag.private').count()==2
            t.select_option('[aria-label="Filtrar visibilidade"]','private')
            assert not t.locator('.pc-tag.local').count()
            assert t.locator('article').count()==2
            t.evaluate("localStorage.removeItem('projeta:guest:2027:Flamengo')")
        if role == 'admin':
            nav('Administração')
            search = t.get_by_label('Buscar criador')
            assert search.is_visible() and not t.locator('#creator-form').is_visible()
            click('Novo criador')
            assert t.locator('#creator-form').is_visible()
            assert search.bounding_box()['y'] < t.locator('#creator-form').bounding_box()['y']
            click('Fechar cadastro')
            assert not t.locator('#creator-form').is_visible()
            t.get_by_label('Buscar criador').fill('inexistente')
            t.get_by_text('Nenhum criador encontrado.').wait_for()
            t.get_by_label('Buscar criador').fill('CRIADOR')
            t.get_by_label('Cobertura de publicações').select_option('without')
            assert t.locator('.admin [aria-label=Equipe] option').count()==18
            t.get_by_label('Cobertura de publicações').select_option('with')
            assert t.locator('.admin [aria-label=Equipe] option').count()==2
            t.get_by_label('Cobertura de publicações').select_option('')
            click('Tornar principal')
            click('Confirmar')
            t.get_by_text('Remover prioridade').wait_for()
            t.locator('.review-open').first.wait_for()
            assert not t.get_by_label('Filtrar por criador').count()
            t.locator('.review-open').first.click()
            assert t.locator('dialog[open] .review tbody tr').count()==38
            assert t.locator('dialog[open] .review').evaluate('d=>d.scrollWidth<=d.clientWidth')
            assert 'Empate' in t.locator('dialog[open] .review tbody tr').first.inner_text()
            click('Fechar')
            assert t.locator('.review-open').first.evaluate('b=>b===document.activeElement')
            click('Fixar como principal')
            click('Confirmar')
            click('Voltar à seleção automática')
            click('Confirmar')
            t.get_by_text('Fixar como principal').first.wait_for()
            public.append(dict(main, version='v4', creator_id='b'*64, title='Outro autor'))
            nav('Projeções')
            t.locator('.projection-card.featured').wait_for()
            assert t.locator('.projection-group').first.locator('button').count()==3
            assert t.locator('article').filter(has_text='Outro autor').locator('.preview-byline img').count()==0
            t.locator('.projection-card.featured').click()
            assert t.locator('.controls optgroup[label*="Autor de teste"]').count() == 2
            t.select_option('.controls select', 'public:v4')
            assert 'BBBBBB' in t.locator('.creator-section').inner_text()
            t.locator('.creator-link').click()
            t.locator('.creator-banner').wait_for()
            assert t.locator('.creator-page .projection-card').count()==1
            assert 'Outro autor' in t.locator('.creator-page .projection-card').inner_text()
            click('Voltar à projeção')
            t.locator('.creator-link').wait_for()
            t.select_option('.controls select', 'public:v2')
            assert 'AAAAAA' in t.locator('.creator-section').inner_text()
            nav('Administração')
            t.get_by_label('Filtrar por criador').select_option('b'*64)
            assert t.locator('article .review-title').filter(has_text='Outro autor').count() == 1
            assert t.get_by_text('Fixar como principal', exact=True).count() == 1
            t.wait_for_timeout(250)
            assert t.evaluate('document.body.scrollWidth') == w
        if role != 'guest':
            click('Sair')
            t.get_by_role('button', name='Entrar com Google').wait_for()
            assert not t.locator('.admin').count()
            assert not t.locator('.pc-more,.pc-tag.private,.pc-tag.published').count()
            assert not t.locator('.projection-card').filter(has_text='Realista').count()
        print('OK', role, w, errors, flush=True)
        assert not errors
        t.close()
    for role in sys.argv[1:] or ['guest', 'user', 'creator', 'admin']:
        for w in [1366, 390]:
            test(role, w)
    b.close()
