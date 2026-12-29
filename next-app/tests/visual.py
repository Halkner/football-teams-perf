from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
root=Path('../frontend')
exec(Path('tests/benchmark.py').read_text(encoding='utf8').split("games=json.loads",1)[1].split('def measure')[0].replace("((root/'data/2027/calendar.json'", "games=json.loads((root/'data/2027/calendar.json'",1))
out=Path('visual-local')
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 for mode in [arg for arg in sys.argv[1:] if arg in ('vite','next')]:
  for w in [1366,390]:
   t=b.new_page(viewport=dict(width=w,height=850),is_mobile=w<600,has_touch=w<600)
   t.add_init_script("if(location.protocol==='http:')localStorage.clear();"+init.replace("const data=op", "const data=location.hash.endsWith('/Bahia')?[]:op"))
   for label,old,new in [('home','',''),('detail','#/projecoes/2027/Flamengo/v1','projecao/v1'),('library','#/minhas/2027/Flamengo','minhas'),
      ('calendar','#/calendario/2027/Flamengo','equipes/Flamengo/2027/calendario'),
      ('table','#/classificacao/2027/Flamengo','classificacao/2027?equipe=Flamengo'),
      ('history','#/projecoes/2026/Flamengo/historico','equipes/Flamengo/2026/historico'),
      ('empty','#/projecoes/2027/Bahia','equipes/Bahia/2027'),
      ('author','#/criador/'+'a'*64,'criador/'+'a'*64),
      ('help','#/projecoes/2027/Flamengo',''),('editor','#/projecoes/2027/Flamengo','')]:
    if len(sys.argv)>2 and sys.argv[2].startswith('--only=') and label not in sys.argv[2][7:].split(','):continue
    t.goto('about:blank')
    t.goto('http://localhost:5187/'+old if mode=='vite' else 'http://127.0.0.1:3187/'+new)
    t.wait_for_timeout(650)
    if label in ('editor','help'):
     import re
     if label=='help' and mode=='vite' and w<600:t.locator('button.menu').click()
     t.locator('button:visible,a:visible').filter(has_text=re.compile('Criar projeção',re.I)).first.click(timeout=3000) if label=='editor' else t.get_by_role('button',name=re.compile('Como funciona',re.I)).first.click(timeout=3000)
     t.wait_for_timeout(400)
    t.evaluate('document.fonts.ready')
    if not t.evaluate('document.body.scrollWidth<=innerWidth'):print('overflow',mode,label,w)
    (out/f'{mode}-{label}-{w}.txt').write_text(t.locator('body').inner_text(), encoding='utf8')
    t.screenshot(path=str(out/f'{mode}-{label}-{w}.png'))
    t.screenshot(path=str(out/f'{mode}-{label}-{w}-full.png'),full_page=True)
   t.close()
 b.close()

labels={'home':'Início','detail':'Detalhe','library':'Minhas projeções','calendar':'Calendário','table':'Classificação','history':'Histórico','empty':'Sem publicações','author':'Criador','help':'Ajuda','editor':'Editor'}
html='''<!doctype html><meta charset="utf-8"><title>Projeta FC · Paridade</title>
<style>body{font:16px system-ui;color:white;background:#08111e;margin:2%}nav{position:sticky;top:0;background:#08111e;padding:12px}a{color:#6ef2bc;margin-right:12px}section{display:flex;gap:1%;scroll-margin-top:90px}div{width:49%}img{width:100%;max-width:var(--width)}h2{scroll-margin-top:90px}</style>
<h1>Projeta FC · Vite e Next</h1><nav>''' + ''.join(f'<a href="#{key}">{name}</a>' for key,name in labels.items())+'</nav>'
for key,name in labels.items():
 html+=f'<h2 id="{key}">{name}</h2>'
 for w in (390,1366):
  html+=f'<section style="--width:{w}px">'
  for mode in ('vite','next'):
   stem=f'{mode}-{key}-{w}'
   html+=f'<div><h3>{mode.title()} · {w} px</h3><a href="{stem}.txt">Texto</a><a href="{stem}-full.png"><img loading="lazy" src="{stem}.png"></a></div>'
  html+='</section>'
(out/'index.html').write_text(html,encoding='utf8')
