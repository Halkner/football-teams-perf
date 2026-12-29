import {createHash} from 'node:crypto'
import {watch,readFileSync,writeFileSync,readdirSync,mkdirSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

// Keep one React installation and one source for both bundlers.
// The generated directory contains no environment files or client credentials.
const here=fileURLToPath(new URL('.',import.meta.url))
const frontend=join(here,'../frontend')
const output=join(here,'generated-ui')
function write(name,content){
  const target=join(output,name)
  if(!existsSync(target)||readFileSync(target,'utf8')!==content)writeFileSync(target,content)
}
function read(path){return readFileSync(path,'utf8')}
function jsonFiles(subdir=''){
  const dir=join(frontend,'data',subdir)
  const rows={}
  for(const file of readdirSync(dir).sort()){
    if(!file.endsWith('.json'))continue
    const value=JSON.parse(read(join(dir,file)))
    if(subdir || value.teamId)rows['../data/'+file]=value
  }
  return rows
}
export function prepareUi(){
  for(const sub of ['src','data/2027'])mkdirSync(join(output,sub),{recursive:true})
  const adapters=new Set(['supabase.ts','platform.ts','seasonData.ts','routes.ts','planWrites.ts'])
  for(const file of readdirSync(join(frontend,'src'))){
    if(!/\.(tsx?|css)$/.test(file) || file==='main.tsx')continue
    if(file==='editor.css'){write('src/editor.css','/* Loaded before index.css, as in main.tsx. */');continue}
    if(file==='season.ts'){
      write('src/season.ts',read(join(frontend,'src',file)).replace('badges/mirassol.svg','badges/mirassol.webp'))
      continue
    }
    if(adapters.has(file)){
      write('src/'+file,"export * from '../../ui/"+file.slice(0,-3)+"'\n")
    }else write('src/'+file,read(join(frontend,'src',file)))
  }
  for(const file of ['last.json','2027/calendar.json'])write('data/'+file,read(join(frontend,'data',file)))
  styles()
  write('data/legacy.json',JSON.stringify(jsonFiles()))
  write('data/plans.json',JSON.stringify(Object.values(jsonFiles('projections'))))
}

// Preserve native CSS nesting, selector specificity, hover and media rules.
// Editor is a dependency of App, evaluated before the imports in main.tsx.
// Only font imports need the Next asset pipeline. Both pages use the same fonts.
function styles(){
  const fonts=new Set()
  function sheet(name,paths){
    const css=paths.map(path=>read(join(here,path))
      .replace(/^@import ['"]@fontsource[^;]+;/gm,rule=>{fonts.add(rule);return ''})
      .replace(/@font-face\s*\{[^}]*\}/g,'')).join('\n')
    const version=createHash('sha256').update(css).digest('hex').slice(0,16)
    const filename='projeta-'+name+'.css'
    write('../public/'+filename,css)
    return '/'+filename+'?v='+version
  }
  const importedStyles=file=>Array.from(
    read(join(frontend,'src',file)).matchAll(/^\s*import\s+['"]\.\/([^'"]+\.css)['"]/gm),
    match=>'../frontend/src/'+match[1]
  )
  const shared=sheet('shared',[...new Set([...importedStyles('Editor.tsx'),...importedStyles('main.tsx')])])
  const native=sheet('native',['app/style.css','app/identity.css'])
  write('styles.json',JSON.stringify({shared,native}))
  write('interface.css',[...fonts,read(join(here,'ui/starting.css'))].join('\n'))
}

// Start one watcher in the dev CLI, never in build workers or the production server.
export function watchUi(){
  let pending
  function schedule(){
    clearTimeout(pending)
    pending=setTimeout(()=>{
      try{prepareUi()}
      catch(error){console.error('Não foi possível sincronizar a interface compartilhada.',error)}
    },150)
  }
  for(const folder of ['src','data','data/2027','data/projections']){
    watch(join(frontend,folder),{persistent:false},schedule)
  }
  for(const file of ['app/style.css','app/identity.css','ui/starting.css']){
    watch(join(here,file),{persistent:false},schedule)
  }
}
