// Standalone deployment, without a copy of the repository or local environment.
import {cpSync,mkdtempSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {prepareUi} from './prepare-ui.mjs'
const here=fileURLToPath(new URL('.',import.meta.url))
execFileSync(process.execPath,['fixture.mjs'],{cwd:here})
prepareUi()
const out=join(mkdtempSync(join(tmpdir(),'projeta-release-')),'projeta-fc')
for(const name of ['app','ui','auth','public','generated-ui','next.config.mjs','prepare-ui.mjs','proxy.ts','tsconfig.json','package-lock.json']){
  cpSync(join(here,name),join(out,name),{recursive:true,filter:file=>!file.split(/[\\/]/).at(-1).startsWith('.')})
}
const pkg=JSON.parse(readFileSync(join(here,'package.json'),'utf8'))
pkg.scripts={build:'next build',start:'next start'}
writeFileSync(join(out,'package.json'),JSON.stringify(pkg))
writeFileSync(join(out,'vercel.json'),JSON.stringify({framework:'nextjs',installCommand:'npm ci'}))
for(const file of readdirSync(out,{recursive:true,withFileTypes:true})){
  if(file.isDirectory())continue
  if(!file.isFile()||file.name.startsWith('.')||/sb_secret_|BEGIN [A-Z ]*PRIVATE KEY|SUPABASE_SERVICE_ROLE_KEY|FOOTBALL_API_KEY/.test(readFileSync(join(file.parentPath,file.name),'utf8')))
    throw Error('Arquivo não permitido no pacote: '+file.name)
}
console.log(out)
