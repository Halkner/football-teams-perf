import {readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const forbidden = /FOOTBALL_API_KEY|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|sb_secret_[a-zA-Z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/
const markers=['FOOTBALL_API_KEY','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_SECRET_KEY']
  .map(name=>process.env[name]).filter(value=>value && value.length>=12)
let checked=0
function inspect(dir,pattern){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    const file=join(dir,entry.name)
    if(entry.isDirectory()) inspect(file,pattern)
    else if(entry.isFile() && pattern.test(file)){
      const body=readFileSync(file,'utf8')
      if(file.endsWith('.js')) assert.ok(!/matches202[67]\.json|\x22home\x22:\x22Bahia\x22,\x22away\x22/.test(body),'Temporada no JS público')
      assert.ok(!forbidden.test(body) && !markers.some(value=>body.includes(value)),
        'Revisar conteúdo privado em '+file)
      checked++
    }
  }
}
inspect('.next/static',/./)
inspect('.next/server/app',/\.(html|rsc|body|txt)$/)
inspect('public',/./)
assert.ok(checked>0)
console.log('Artefatos públicos verificados',checked)
