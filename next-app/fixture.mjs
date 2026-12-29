import {readFileSync,writeFileSync,readdirSync,renameSync,unlinkSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const dir=new URL('../frontend/data/',import.meta.url)
export function generate(source,output=new URL('./app/',import.meta.url)){
  const games = source.matches.filter(m=>[m.mandante,m.visitante].includes('Flamengo')).sort((a,b)=>a.rodada-b.rodada)
  if(games.length!==38 || games.some((m,i)=>m.rodada!==i+1)) throw Error('Calendário incompleto')
  
  
  const aliases={1766:'Atlético-MG',1768:'Athletico-PR',1780:'Vasco',4287:'Remo'}
  
  const clubs=readdirSync(dir).filter(f=>f.endsWith('.json'))
    .map(f=>JSON.parse(readFileSync(new URL(f,dir),'utf8')))
    .filter(t=>t.teamId)
  const names=new Map(clubs.map(t=>[t.teamId,aliases[t.teamId]??t.teamShortName]))
  const archive=[...names.values()]
  const current=[...new Set(source.matches.map(m=>m.mandante))]
  if(archive.length!==20 || current.length!==20) throw Error('Equipes incompletas')
  
  const past=clubs.flatMap(t=>t.matches.filter(m=>m.local==='CASA').map(m=>({
    home:names.get(t.teamId),away:names.get(m.adversarioId),id:m.matchId,round:m.matchday,
    utc:m.date,status:m.status,score:m.status==='FINISHED'?[m.golsPro,m.golsContra]:null
  })))
  const upcoming=source.matches.map(m=>({
    home:m.mandante,away:m.visitante,id:m.api?.id,round:m.api?.matchday??m.rodada,
    utc:m.api?.utcDate??null,status:m.api?.status??'BASE',score:m.api?.score??null,base:m.datas.slice(1,-1)
  }))
  const projections = {}
  for(const file of readdirSync(new URL('projections/',dir)).filter(f=>f.endsWith('.json'))){
    const {team,projections:picks}=JSON.parse(readFileSync(new URL('projections/'+file,dir),'utf8'))
    const club=JSON.parse(readFileSync(new URL(team+'.json',dir),'utf8'))
    projections[names.get(club.teamId)]=Object.fromEntries(picks.map(p=>[p.matchId,p.r]))
  }
  for(const season of [past,upcoming]){
    if(season.length!==380 || season.some(m=>!m.home||!m.away) ||
        new Set(season.map(m=>m.home+'/'+m.away)).size!==380) throw Error('Partidas inválidas')
  }
  for(const [year,season,clubs] of [[2026,past,archive],[2027,upcoming,current]]){
    if(new Set(clubs).size!==20) throw Error('Equipe duplicada')
    for(const m of season){
      if(!clubs.includes(m.away)||!clubs.includes(m.home)||m.home===m.away||
        !Number.isInteger(m.round)||m.round<1||m.round>38||
        (m.utc!==null&&!Number.isFinite(Date.parse(m.utc)))||
        (!m.utc&&!['POSTPONED','BASE'].includes(m.status))||
        (['FINISHED','AWARDED'].includes(m.status)&&!m.score)||
        (m.score!==null&&(!Array.isArray(m.score)||m.score.length!==2||
          !m.score.every(n=>Number.isInteger(n)&&n>=0)))) throw Error('Partida inválida em '+year)
    }
  }
  const ids=new Set()
  for(const m of source.matches){
    if(!m.api) continue
    if(!Number.isInteger(m.api.id)||ids.has(m.api.id)||!m.api.status||
      !Number.isInteger(m.api.matchday)||(!m.api.utcDate&&m.api.status!=='POSTPONED'))
      throw Error('Resposta inválida da API')
    ids.add(m.api.id)
  }
  const files={
    'teams.json':JSON.stringify({2026:archive.sort(),2027:current.sort()},null,2),
    'opponents.json':JSON.stringify(games.map(m=>m.mandante==='Flamengo'?m.visitante:m.mandante),null,2),
    'history.json':JSON.stringify(projections),
    'matches2026.json':JSON.stringify(past),
    'matches2027.json':JSON.stringify(upcoming)
  }
  const staged=new Map()
  try{
    for(const [name,content] of Object.entries(files)){
      const target=new URL(name,output)
      try{if(readFileSync(target,'utf8')===content) continue}
      catch(error){if(error.code!=='ENOENT') throw error}
      const temp=new URL(name+'.'+process.pid+'.tmp',output)
      writeFileSync(temp,content,{flag:'wx'})
      staged.set(temp,target)
    }
    const changed=staged.size
    for(const [temp,target] of staged){
      renameSync(temp,target)
      staged.delete(temp)
    }
    return changed
  }finally{
    for(const temp of staged.keys()) unlinkSync(temp)
  }
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const calendar=JSON.parse(readFileSync(new URL('2027/calendar.json',dir),'utf8'))
  const shared=new URL('../frontend/src/Transfer.tsx',import.meta.url)
  const target=new URL('./app/minhas/Transfer.tsx',import.meta.url)
  const code=readFileSync(shared,'utf8')
  if(readFileSync(target,'utf8')!==code)writeFileSync(target,code)
  console.log('Arquivos de calendário atualizados',generate(calendar))
}
