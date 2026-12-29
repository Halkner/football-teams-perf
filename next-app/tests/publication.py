import os, subprocess, tempfile, time, socket
from pathlib import Path
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    state=Path(folder)/'publication'
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=str(sock.getsockname()[1])
    base='http://127.0.0.1:'+port
    server=subprocess.Popen(['node','node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',port],
        env=dict(os.environ,PROJETA_TEST_PUBLICATION=str(state),SITE_URL=base))
    try:
        for _ in range(100):
            assert server.poll() is None
            try:
                with socket.create_connection(('127.0.0.1',int(port)),timeout=.1): break
            except OSError: time.sleep(.1)
        client=pw.request.new_context(base_url=base)
        team='/equipes/Flamengo/2027'
        detail='/projecao/v1'
        profile='/criador/'+'a'*64
        image=detail+'/imagem'
        state.write_text('offline')
        assert client.get(team).ok
        assert client.get(image).status==503
        state.write_text('published')
        assert 'Projeção original' in client.get(detail).text()
        res=client.get(image)
        assert res.ok and res.body().startswith(b'\x89PNG')
        png=res.body()
        state.write_text('updated')
        for url in ['/',team,profile,detail]:
            response=client.get(url)
            assert response.ok and 'Cenário atualizado' in response.text() and 'Canal atualizado' in response.text()
        assert client.get(image).body()!=png
        state.write_text('removed')
        for url in ['/',team,profile]:
            response=client.get(url)
            assert response.ok and 'Nenhuma projeção publicada.' in response.text()
            assert 'Cenário atualizado' not in response.text()
        for url in [detail,image]:
            assert client.get(url).status==404
        state.write_text('homonyms')
        team_html=client.get(team).text()
        for idx,(key,title) in enumerate(zip('ab',('Projeção original','Outro cenário')),1):
            author='/criador/'+key*64
            post='/projecao/v'+str(idx)
            assert author in team_html
            author_html=client.get(author).text()
            assert title in author_html and post in author_html
            assert author in client.get(post).text()
        for _ in range(20):
            response=client.get(image)
            if response.status==429:
                assert response.headers['retry-after']=='5'
                assert 'no-store' in response.headers['cache-control']
                break
            assert response.status==200
        else:
            raise AssertionError('Limite de renderização não aplicado')
        state.write_text('removed')
        assert client.get(image).status==404
        client.dispose()
        print('Publicação OK: atualização, perfis homônimos, imagens, limite e retirada.')
    finally:
        server.terminate()
        server.wait(timeout=10)
