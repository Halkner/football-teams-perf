import gzip,json,mimetypes, threading, statistics
from pathlib import Path
from urllib.parse import urlparse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[2]/'frontend'
cache={}
for var in ['dist']:
 for f in (root/var).rglob('*'):
  if not f.is_file():continue
  content=f.read_bytes()
  compressed=f.suffix in ['.js','.css','.html','.svg','.json']
  cache['/'+var+'/'+f.relative_to(root/var).as_posix()]=(gzip.compress(content,6) if compressed else content,compressed, mimetypes.guess_type(f.name)[0] or 'application/octet-stream')
class H(BaseHTTPRequestHandler):
 protocol_version='HTTP/1.1'
 def log_message(self,*args):pass
 def do_GET(self):
  key=urlparse(self.path).path
  if key.endswith('/'):key+='index.html'
  key=key.replace('/football-teams-perf/','/'+'dist'+'/')
  if key not in cache:return self.send_error(404)
  body,comp,mime=cache[key]
  self.send_response(200)
  self.send_header('Content-Type',mime)
  if comp:self.send_header('Content-Encoding','gzip')
  self.send_header('Content-Length',str(len(body)))
  self.send_header('Cache-Control','public, max-age=3600')
  self.end_headers()
  self.wfile.write(body)
class Server(ThreadingHTTPServer):request_queue_size=64
server=Server(('127.0.0.1',0),H)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)+'/football-teams-perf/'
games=json.loads((root/'data/2027/calendar.json').read_text(encoding='utf8'))['matches']
picks={(m['visitante']+'/CASA' if m['mandante']=='Flamengo' else m['mandante']+'/FORA'):('D' if m['rodada'] in [7,28] else 'E' if m['rodada']<=11 else 'V') for m in games if 'Flamengo' in [m['mandante'],m['visitante']]}
init="""window.calls=[];const orig=window.fetch.bind(window);window.fetch=async (...args)=>{
const href=args[0].url||String(args[0])
if(href.startsWith(location.origin)||href.startsWith('data:')) return orig(...args)
const op=href.split('?')[0].split('/').pop()
calls.push([op,Math.round(performance.now())])
const data=op==='fc_catalog'?[{team:'Flamengo',version:'v1',published_at:'2026-12-19T20:00:00Z'}]:op==='fc_publications'?[{version:'v1',title:'Projeção original',creator_id:'a'.repeat(64),byline:'Autor de teste',picks:PICKS}]:op==='fc_public_details'?{verified:true}:[]
await new Promise(r=>setTimeout(r,180))
return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}})
}
window.times={}
new MutationObserver(()=>{
 for(const [k,sel] of Object.entries({card:'.projection-card',svg:'.plot svg',curve:'.plot :is(.recharts-line-curve,[data-curve])'})){
  if(!document.querySelector(sel))continue
  if(!times[k])times[k]=performance.now()
 }
}).observe(document,{childList:true,subtree:true})
document.addEventListener('click',e=>{
 if(e.target.closest('.projection-card')){
   delete times.svg;delete times.curve;times.click=performance.now()
 }
},true)
""".replace('PICKS',json.dumps(picks))

def measure(b,mobile,variant,direct):
    t=b.new_page(viewport={'width':390 if mobile else 1366,'height':844},is_mobile=mobile,has_touch=mobile)
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.add_init_script(init)
    c=t.context.new_cdp_session(t)
    c.send('Network.enable')
    c.send('Network.emulateNetworkConditions',dict(offline=False,latency=120 if mobile else 35,downloadThroughput=(4 if mobile else 25)*125000,uploadThroughput=250000))
    c.send('Emulation.setCPUThrottlingRate',dict(rate=4 if mobile else 1))
    base,path=(url,'#/projecoes/2027/Flamengo/v1') if variant=='vite' else ('http://127.0.0.1:3187/','projecao/v1')
    def snapshot():
        t.wait_for_timeout(500)
        return t.evaluate("""() => {
          const nav=performance.getEntriesByType('navigation')[0]
          const assets=performance.getEntriesByType('resource').filter(r=>r.name.startsWith(location.origin))
          const size=xs=>xs.reduce((n,x)=>n+x.encodedBodySize,0)
          return {ttfb:nav.responseStart,requests:assets.length,network:assets.filter(x=>x.transferSize).length,
            bytes:size(assets),js:size(assets.filter(x=>x.name.split('?')[0].endsWith('.js'))),html:nav.encodedBodySize,
            rpc:calls.length,...times}
        }""")
    def graph():
        t.locator('.plot :is(.recharts-line-curve,[data-curve])').first.wait_for(state='visible',timeout=12000)
        t.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')
        visible=t.evaluate('performance.now()-(times.click||0)')
        data=snapshot()
        data.update(visible=visible,delta=data['svg']-data.get('click',0))
        assert '88' in t.locator('main').inner_text()
        assert t.evaluate('document.body.scrollWidth<=innerWidth')
        return data
    t.goto(base+(path if direct else ''),wait_until='commit')
    if direct:
        out={'direct':graph()}
    else:
        t.locator('.pc-open').first.wait_for()
        out={'cold':snapshot()}
        t.locator('.pc-open').first.click()
        out['first']=graph()
        t.go_back()
        t.locator('.pc-open').first.wait_for()
        t.locator('.pc-open').first.click()
        out['second']=graph()
        t.goto(base,wait_until='domcontentloaded')
        t.reload(wait_until='commit')
        t.locator('.pc-open').first.wait_for()
        out['warm']=snapshot()
    assert not errors,errors
    t.context.close()
    return out

runs=[]
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge')
    for i in range(3):
        for mobile in [True,False]:
            for variant in (['vite','next'] if i%2==0 else ['next','vite']):
                data=measure(b,mobile,variant,False)
                data.update(measure(b,mobile,variant,True))
                print(variant,mobile,i,round(data['cold']['card']),round(data['first']['delta']),flush=True)
                runs.append(dict(variant=variant,mobile=mobile,run=i+1,**data))
                Path('benchmark.local.json').write_text(json.dumps(runs,indent=2))
    b.close()
server.shutdown()


