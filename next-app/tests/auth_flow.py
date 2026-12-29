# Local OAuth simulator. No provider credentials or remote calls.
import base64, json, os, socket, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright

def encoded(data):
    return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip('=')

class Provider(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def reply(self,data,status=200):
        body=json.dumps(data).encode()
        if self.path in ['/rest/v1/rpc/fc_team_page','/rest/v1/rpc/fc_creator_page','/rest/v1/rpc/fc_public_plan']:
            self.server.sizes.append(len(body))
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_DELETE(self):
        query=parse_qs(urlsplit(self.path).query)
        assert self.server.tokens.get(self.headers.get('Authorization'))=='manager'
        assert query['user_id']==['eq.manager'] and query['updated_at']==['is.null']
        assert query['created_at']==['eq.2026-12-21T09:10:00Z']
        key=query['id'][0][3:]
        self.server.created.pop(key)
        self.reply([{'id':key}])

    def do_GET(self):
        route=urlsplit(self.path)
        query=parse_qs(route.query)
        if route.path=='/rest/v1/projections':
            owner=self.server.tokens.get(self.headers.get('Authorization'))
            assert query['user_id']==['eq.'+owner]
            if owner!='manager': return self.reply([])
            return self.reply([dict(name=self.server.created.get(query['id'][0][3:],'Pessoal 12'),team='Bahia',season=2027,created_at='2026-12-21T09:10:00Z',
                               predictions=[dict(opponent='Flamengo',venue='CASA',result=self.server.pick)])])
        if route.path=='/auth/v1/authorize':
            assert query['provider']==['google']
            assert query['code_challenge_method'][0].lower()=='s256'
            assert query['code_challenge'][0]
            target=query['redirect_to'][0]
            assert target.startswith(base+'/auth/callback?next=')
            self.send_response(302)
            self.send_header('Location',target+'&code='+self.server.account)
            self.end_headers()
        elif route.path=='/auth/v1/user':
            account=self.server.tokens.get(self.headers.get('Authorization'))
            if not account: return self.reply({'message':'expired'},401)
            self.reply({'id':account,'aud':'authenticated','role':'authenticated'})
        else: self.reply({},404)

    def do_POST(self):
        route=urlsplit(self.path)
        auth=self.headers.get('Authorization')
        data=json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))) or '{}')
        if route.path=='/rest/v1/rpc/fc_public_details':
            assert not auth
            return self.reply(dict(verified=True,bio='Canal de teste',instagram='canal'))
        if route.path.startswith('/rest/v1/rpc/fc_') and route.path.split('/')[-1] in (
                'fc_staff_list','fc_publications','fc_pin','fc_prefer','fc_remove_creator',
                'fc_add_creator','fc_publish','fc_unpublish'):
            assert self.server.tokens.get(auth)=='manager'
            op=route.path.split('/')[-1]
            version='10000000-0000-0000-0000-000000000000'
            if op=='fc_staff_list': return self.reply(self.server.staff)
            if op=='fc_publications': return self.reply([dict(title='Pública',byline='Canal',version=version,pinned=self.server.pinned)])
            if op=='fc_pin': self.server.pinned=bool(data['p_version'])
            if op=='fc_add_creator': self.server.staff=[dict(uid=version,byline=data['p_byline'],email=data['p_email'],preferred=False)]
            if op=='fc_prefer': self.server.staff[0]['preferred']=bool(data['p_user'])
            if op=='fc_remove_creator': self.server.staff=[]
            if op=='fc_publish': return self.reply(version)
            return self.reply(None)
        if route.path=='/rest/v1/rpc/fc_comparison_page':
            assert data=={'p_season':2027,'p_offset':0}
            options=[dict(id='10000000-0000-0000-0000-000000000013',team='Vasco',title='Otimista',byline='Canal',personal=False)]
            if self.server.tokens.get(auth)=='manager':
                options.append(dict(id='20000000-0000-0000-0000-000000000012',team='Bahia',title='Pessoal 12',personal=True,byline=None))
            return self.reply(options)
        if route.path in ['/rest/v1/rpc/fc_team_page','/rest/v1/rpc/fc_creator_page','/rest/v1/rpc/fc_public_plan']:
            assert not auth and not self.headers.get('Cookie')
            self.server.calls.append(route.path)
            items=[dict(version='10000000-0000-0000-0000-'+str(i).zfill(12),team='Bahia',season=2027,
                        title='Plano '+str(i),byline='Criador local') for i in range(13)]
            if 'p_team' in data:
                if self.server.team_error: return self.reply({},503)
                if data['p_team']!='Bahia': return self.reply([])
                assert data['p_season']==2027 and data['p_limit']==13
                return self.reply([dict(item,wins=1,draws=0,losses=0,creator_id='c'*64,is_main=item==items[0])
                                   for item in items[data['p_offset']:]])
            if 'p_creator' in data:
                assert data['p_creator']=='c'*64 and data['p_limit']==13
                return self.reply([dict(item,wins=1,draws=0,is_main=False) for item in items[data['p_offset']:]])
            if data['p_version'].endswith('013'):
                return self.reply([dict(team='Vasco',season=2027,title='Otimista',byline='Canal',version=data['p_version'],
                                       creator_id='d'*64,picks={'Bahia/CASA':'E'})])
            return self.reply([dict(item,creator_id='c'*64,picks={'Flamengo/CASA':'V'})
                              for item in items if item['version']==data['p_version']])
        if route.path=='/rest/v1/rpc/fc_save_plan_versioned':
            assert self.server.tokens.get(auth)=='manager'
            assert data['p_picks']=={'Flamengo/CASA':'V'}
            if data['p_id'] is None:
                assert data['p_expected'] is None and data['p_team']=='Bahia'
                key='30000000-0000-0000-0000-'+str(len(self.server.created)).zfill(12)
                self.server.created[key]=data['p_title']
                return self.reply(dict(id=key,createdAt='2026-12-21T09:10:00Z',updatedAt=None))
            assert data['p_expected']=='2026-12-21T09:10:00Z'
            if self.server.conflict: return self.reply({'code':'40001','message':'conflict'},409)
            self.server.pick='V'
            return self.reply(dict(id=data['p_id'],createdAt='2026-12-21T09:10:00Z',updatedAt='2026-12-21T09:11:00Z'))
        if route.path=='/rest/v1/rpc/fc_my_plans_page':
            owner=self.server.tokens.get(auth)
            assert owner and data['p_limit']==13 and len(data)==2
            if owner=='viewer': return self.reply([])
            if self.server.plans_error: return self.reply({},503)
            return self.reply([dict(id='20000000-0000-0000-0000-'+str(i).zfill(12),team='Bahia',
                season=2027,title='Pessoal '+str(i),wins=0,draws=1,losses=0,
                version='10000000-0000-0000-0000-000000000000' if i<2 else None,synced=i==0)
                for i in range(data['p_offset'],13)])
        if route.path=='/auth/v1/token':
            if parse_qs(route.query)['grant_type']==['pkce']:
                assert data['code_verifier']
                account=data['auth_code']
                ttl=30
            else:
                account=data['refresh_token']
                self.server.renewed.add(account)
                ttl=3600
            assert account in ('manager','viewer')
            exp=int(time.time())+ttl
            token='.'.join([encoded({'alg':'HS256','typ':'JWT'}),encoded({'sub':account,'exp':exp}), 'dGVzdA'])
            self.server.tokens['Bearer '+token]=account
            self.reply(dict(access_token=token,refresh_token=account,expires_in=ttl,
                            expires_at=exp,token_type='bearer',user={'id':account,'aud':'authenticated'}))
        elif route.path=='/rest/v1/rpc/fc_role':
            if self.server.unavailable: return self.reply({'message':'offline'},500)
            self.reply('admin' if self.server.tokens.get(auth)=='manager' else 'user')
        elif route.path=='/rest/v1/rpc/fc_author_profile':
            self.reply(self.server.profile if self.server.tokens.get(auth)=='manager' else None)
        elif route.path=='/rest/v1/rpc/fc_save_author':
            assert self.server.tokens.get(auth)=='manager'
            self.server.writes+=1
            self.server.profile.update({k[2:]:v for k,v in data.items()})
            self.reply(None)
        elif route.path=='/auth/v1/logout':
            self.server.logged_out.add(self.server.tokens.pop(auth,None))
            self.reply({})
        else: self.reply({},404)

with ThreadingHTTPServer(('127.0.0.1',0),Provider) as api, sync_playwright() as pw:
    api.tokens={}
    api.unavailable=False
    api.renewed=set()
    api.logged_out=set()
    threading.Thread(target=api.serve_forever,daemon=True).start()
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=str(sock.getsockname()[1])
    base='http://127.0.0.1:'+port
    provider='http://127.0.0.1:'+str(api.server_port)
    env=dict(os.environ,SITE_URL=base,PROJETA_PUBLIC_RPC='1',NEXT_PUBLIC_SUPABASE_URL=provider,
             NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='sb_publishable_localfake')
    server=subprocess.Popen(['node','node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',port],env=env)
    try:
        for _ in range(100):
            assert server.poll() is None
            try:
                with socket.create_connection(('127.0.0.1',int(port)),timeout=.1): break
            except OSError: time.sleep(.1)
        browser=pw.chromium.launch(channel='msedge')
        for width in (390,1366):
            api.pinned=False
            api.staff=[]
            api.calls=[]
            api.sizes=[]
            api.team_error=False
            public=browser.new_page(viewport={'width':width,'height':844})
            public.set_default_timeout(5000)
            def measure(label,action,selector):
                before=len(api.calls)
                start=time.perf_counter()
                action()
                public.locator(selector).first.wait_for()
                duration=(time.perf_counter()-start)*1000
                assert len(api.calls)==before+1,api.calls
                print(width,label,api.sizes[-1],'bytes',round(duration),'ms')
            team_url=base+'/equipes/Bahia/2027'
            measure('equipe',lambda: public.goto(team_url),'article')
            assert public.locator('article').count()==12
            assert public.get_by_text('★ Projeção principal').count()==1
            measure('perfil',lambda:public.locator('article a').first.click(),'h1:has-text("Criador local")')
            assert public.locator('article').count()==12
            measure('perfil 2',lambda:public.get_by_text('Próxima').click(),'h2:text-is("Plano 12")')
            public.get_by_text('Plano 12',exact=True).wait_for()
            measure('detalhe',lambda:public.locator('article a').click(),'.plot')
            public.locator('.plot').wait_for()
            assert public.locator('strong').inner_text()=='3 pts'
            assert 'Bahia' in public.title()
            assert len(api.calls)==4,api.calls
            public.get_by_text('Comparar projeções',exact=True).click()
            public.locator('.comparisons button').first.wait_for()
            assert public.locator('.comparisons button').count()==1
            public.locator('.comparisons button').click()
            public.locator('.compare-result').wait_for()
            assert 'Vasco' in public.locator('.compare-result').inner_text()
            assert '1 pts' in public.locator('.compare-result').inner_text()
            assert public.locator('polyline').count()==2
            public.get_by_role('slider').press('Home')
            assert '1ª rodada' in public.locator('.compare-result').inner_text()
            assert public.evaluate('document.body.scrollWidth<=innerWidth')
            public.get_by_text('Remover comparação').click()
            assert public.locator('polyline').count()==1
            api.team_error=True
            public.goto(team_url)
            public.get_by_text('Tentar novamente').wait_for()
            assert public.get_by_text('Ver calendário ↗',exact=True).is_visible()
            api.team_error=False
            public.get_by_text('Tentar novamente').click()
            public.get_by_text('Próxima').click()
            public.locator('.projection-card h3:text-is("Plano 12")').wait_for()
            assert not public.get_by_text('★ Projeção principal').count()
            public.goto(base+'/')
            public.get_by_text('Nenhuma projeção publicada.').wait_for()
            assert 'Simulação local' not in public.locator('main').inner_text()
            assert public.evaluate('document.body.scrollWidth<=innerWidth')
            api.account='viewer'
            public.evaluate('''localStorage.setItem('projeta:guest:2027:Bahia',JSON.stringify([
              {id:'guestflow',name:'Retomada',local:true,picks:{'Flamengo/CASA':'V'}}]))''')
            public.goto(base+'/minhas/nova?clube=2027%2FBahia&local=guestflow')
            public.get_by_role('button',name='Entrar com Google').click()
            public.get_by_text('Copiar para minha conta',exact=True).wait_for()
            assert 'local=guestflow' in public.url
            public.close()
            pages=[]
            api.renewed.clear()
            api.logged_out.clear()
            for account in ['manager','viewer']:
                t=browser.new_page(viewport={'width':width,'height':844},is_mobile=width<600,has_touch=width<600)
                pages.append(t)
                t.set_default_timeout(6500)
                api.account=account
                t.goto(base+'/admin')
                t.get_by_text('Entrar com Google').click()
                t.get_by_text('Sair',exact=True).wait_for()
                assert t.url==base+'/admin'
                assert t.evaluate('document.body.scrollWidth<=innerWidth')
                assert ('Acesso restrito' in t.locator('main').inner_text())==(account=='viewer')
            assert api.renewed=={'viewer','manager'}
            manager,viewer=pages
            manager.get_by_text('Fixar como principal',exact=True).click()
            manager.get_by_text('Voltar ao automático').click()
            manager.get_by_text('Fixar como principal',exact=True).wait_for()
            manager.get_by_label('E-mail da conta',exact=False).fill('creator@example.org')
            manager.get_by_label('Nome público').fill('Canal')
            manager.get_by_text('Adicionar criador').click()
            manager.get_by_text('Tornar principal').click()
            manager.get_by_text('Remover prioridade').wait_for()
            manager.once('dialog',lambda d:d.accept())
            manager.get_by_text('Remover acesso').click()
            manager.get_by_text('Remover acesso').wait_for(state='detached')
            assert manager.evaluate('document.body.scrollWidth<=innerWidth')
            api.created={}
            api.pick='E'
            manager.goto(base+'/projecao/10000000-0000-0000-0000-000000000013')
            manager.get_by_text('Comparar projeções',exact=True).click()
            manager.get_by_text('Minha projeção',exact=True).click()
            manager.locator('.compare-result').wait_for()
            assert 'Minha' in manager.locator('.compare-result').inner_text()
            assert 'Pessoal 12' in manager.locator('.compare-result').inner_text()
            api.plans_error=True
            manager.goto(base+'/minhas')
            manager.get_by_text('Falha ao carregar suas projeções.',exact=False).wait_for()
            api.plans_error=False
            manager.get_by_text('Tentar novamente').click()
            manager.get_by_text('Sincronizada',exact=True).wait_for()
            assert manager.get_by_text('Alterações pendentes',exact=True).count()==1
            assert manager.locator('article').count()==12
            assert manager.evaluate('document.body.scrollWidth<=innerWidth')
            manager.get_by_text('Atualizar publicação').first.click()
            manager.get_by_role('button',name='Confirmar publicação').click()
            manager.get_by_text('Projeção publicada.',exact=True).wait_for()
            manager.get_by_text('Próxima').click()
            manager.get_by_role('heading',name='Pessoal 12').wait_for()
            manager.get_by_text('Ver meus palpites',exact=False).click()
            manager.get_by_text('Empate',exact=True).wait_for()
            assert manager.locator('.games li').count()==38
            assert manager.evaluate('document.body.scrollWidth<=innerWidth')
            manager.get_by_text('Editar projeção').click()
            game=manager.locator('.games li').filter(has_text='Bahia × Flamengo')
            game.get_by_role('button',name='Vitória').click()
            manager.get_by_role('button',name='Preencher em lote').click()
            manager.get_by_label('Mando').select_option('CASA')
            manager.get_by_label('Resultado').select_option('E')
            manager.get_by_text('Aplicar em 18 jogos').click()
            assert manager.locator('.edit-actions b').inner_text()=='21 pts · 19/38'
            manager.get_by_role('button',name='Revisar').click()
            assert manager.locator('.review-games li').count()==38
            assert manager.locator('.review-games li').filter(has_text='Bahia × Flamengo').inner_text().endswith('Vitória')
            manager.keyboard.press('Escape')
            manager.get_by_text('Desfazer',exact=True).click()
            assert manager.locator('.edit-actions b').inner_text()=='3 pts · 1/38'
            before=manager.url
            manager.once('dialog',lambda d:d.dismiss())
            manager.locator('header a').first.click()
            assert manager.url==before
            manager.once('dialog',lambda d:d.dismiss())
            manager.go_back(wait_until='commit')
            manager.wait_for_url(before)
            assert manager.locator('.edit-actions b').inner_text()=='3 pts · 1/38'
            manager.get_by_text('Salvar rascunho',exact=True).click()
            manager.get_by_text('Rascunho salvo neste navegador.',exact=True).wait_for()
            manager.reload()
            manager.get_by_text('Retomar rascunho',exact=True).click()
            assert manager.locator('.edit-actions b').inner_text()=='3 pts · 1/38'
            api.conflict=True
            manager.get_by_text('Salvar',exact=True).click()
            manager.get_by_text('Há uma edição',exact=False).wait_for()
            assert api.pick=='E'
            assert manager.evaluate('document.body.scrollWidth<=innerWidth')
            api.conflict=False
            manager.get_by_text('Salvar',exact=True).click()
            manager.get_by_text('Projeção salva.').wait_for()
            assert api.pick=='V'
            game.get_by_text('Vitória',exact=True).wait_for()
            denied=viewer.goto(manager.url)
            assert 'no-store' in denied.headers['cache-control']
            viewer.get_by_text('Projeção indisponível.').wait_for()
            assert 'Pessoal 12' not in viewer.content()
            viewer.goto(base+'/minhas')
            viewer.get_by_text('Você ainda não salvou projeções nesta conta.',exact=False).wait_for()
            manager.get_by_text('Editar projeção').click()
            manager.get_by_label('Nome da projeção').fill('Descartar alterações')
            manager.once('dialog',lambda d:d.accept())
            manager.go_back(wait_until='commit')
            manager.wait_for_url(base+'/minhas?pagina=2')
            manager.get_by_role('heading',name='Pessoal 12').wait_for()
            manager.get_by_role('link',name='Criar projeção').click()
            manager.locator('select').select_option('2027/Bahia')
            manager.get_by_text('Escolher palpites').click()
            manager.get_by_label('Nome da projeção').fill('Teste privado')
            manager.locator('.games li').filter(has_text='Bahia × Flamengo').get_by_role('button',name='Vitória').click()
            manager.get_by_text('Salvar',exact=True).click()
            manager.get_by_role('heading',name='Teste privado',exact=True).wait_for()
            manager.get_by_text('Duplicar',exact=True).click()
            assert manager.get_by_label('Nome da projeção').input_value()=='Teste privado (cópia)'
            assert manager.evaluate('document.body.scrollWidth<=innerWidth')
            manager.get_by_text('Salvar',exact=True).click()
            manager.get_by_role('heading',name='Teste privado (cópia)',exact=True).wait_for()
            manager.once('dialog',lambda dialog:dialog.dismiss())
            manager.get_by_text('Excluir',exact=True).click()
            assert len(api.created)==2
            manager.once('dialog',lambda dialog:dialog.accept())
            manager.get_by_text('Excluir',exact=True).click()
            manager.wait_for_url(base+'/minhas')
            assert list(api.created.values())==['Teste privado']
            manager.evaluate('''localStorage.setItem('projeta:guest:2027:Bahia',JSON.stringify([
              {id:'local123',name:'Visitante',local:true,picks:{'Flamengo/CASA':'V'}}]))''')
            manager.reload()
            manager.get_by_text('Bahia · 2027 · Visitante',exact=True).click()
            manager.get_by_text('Copiar para minha conta',exact=True).click()
            assert list(api.created.values())==['Teste privado']
            manager.get_by_text('Salvar',exact=True).click()
            manager.get_by_role('heading',name='Visitante',exact=True).wait_for()
            assert manager.evaluate("JSON.parse(localStorage.getItem('projeta:guest:2027:Bahia')).length")==1
            manager.goto(base+'/minhas')
            api.writes=0
            api.profile={'name':'Perfil local','bio':None,'channel':None,'instagram':None,'logo':None}
            viewer.goto(base+'/perfil')
            assert not viewer.locator('.profile-form').count()
            viewer.goto(base+'/admin')
            manager.get_by_text('Meu perfil público').click()
            manager.get_by_label('Biografia').fill('Minha bio')
            upload=manager.locator('input[type=file]')
            upload.set_input_files({'name':'fake.png','mimeType':'image/png','buffer':b'<svg/>'})
            manager.get_by_text('Salvar perfil').click()
            manager.get_by_text('Escolha uma imagem',exact=False).wait_for()
            assert not api.profile['bio']
            assert manager.get_by_label('Biografia').input_value()=='Minha bio'
            upload.set_input_files('public/flamengo.png')
            manager.get_by_text('Salvar perfil').click()
            manager.get_by_text('Perfil salvo.').wait_for()
            assert api.profile['bio']=='Minha bio' and api.profile['logo'].startswith('data:image/jpeg;base64,')
            assert manager.evaluate('document.body.scrollWidth<=innerWidth')
            assert upload.input_value()==''
            with manager.expect_response(lambda r:r.request.method=='POST' and r.url==base+'/perfil'):
                manager.get_by_text('Salvar perfil').click()
            manager.get_by_text('Perfil salvo.').wait_for()
            assert api.writes==1
            manager.get_by_label('Remover foto').check()
            manager.get_by_text('Salvar perfil').click()
            manager.get_by_label('Remover foto').wait_for(state='detached')
            assert api.profile['logo'] is None
            manager.goto(base+'/admin')
            api.unavailable=True
            manager.reload()
            manager.get_by_text('Não foi possível verificar o acesso.',exact=False).wait_for()
            assert 'Sessão confirmada' not in manager.locator('main').inner_text()
            api.unavailable=False
            manager.get_by_text('Tentar novamente').click()
            manager.get_by_text('Sessão confirmada.',exact=False).wait_for()
            manager.get_by_text('Sair',exact=True).click()
            manager.wait_for_url(base+'/')
            manager.go_back()
            manager.get_by_text('Entrar com Google').wait_for()
            viewer.reload()
            viewer.get_by_text('Acesso restrito',exact=False).wait_for()
            assert api.logged_out=={'manager'}
            manager.get_by_text('Entrar com Google').click()
            manager.get_by_text('Acesso restrito',exact=False).wait_for()
            for page in pages: page.close()
            print('Auth local OK',width)
        browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
        api.shutdown()
