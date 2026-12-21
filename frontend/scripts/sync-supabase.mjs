import {updates} from './football-data.mjs'
import {pathToFileURL} from 'node:url'

export async function publish(env,request=fetch){
  const {FOOTBALL_API_KEY, CALENDAR_SYNC_TOKEN, SUPABASE_PUBLISHABLE_KEY}=env
  if(!FOOTBALL_API_KEY||!CALENDAR_SYNC_TOKEN||!SUPABASE_PUBLISHABLE_KEY)
    throw Error('Confira os três secrets do calendário no GitHub.')
  const res=await request('https://api.football-data.org/v4/competitions/BSA/matches?season=2027',{
    redirect:'error',headers:{'X-Auth-Token':FOOTBALL_API_KEY},signal:AbortSignal.timeout(15000)
  })
  if(res.status===404)return 'Temporada ainda indisponível.'
  if(!res.ok)throw Error('Football Data HTTP '+res.status)
  const games=Array.from(updates(await res.json()),([pair,m])=>{
    const [home,away]=pair.split('/')
    return {home,away,id:m.id,round:m.matchday,utc:m.utcDate,status:m.status,score:m.score}
  })
  if(!games.length)return 'Nenhum jogo recebido.'
  if(new Set(games.map(g=>g.id)).size!==games.length)throw Error('ID repetido')
  const response=await request('https://jamfofnlgtrjwxgzzmfb.supabase.co/rest/v1/rpc/fc_calendar_sync',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
    headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'x-calendar-token':CALENDAR_SYNC_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({p_games:games})
  })
  if(!response.ok)throw Error('Supabase HTTP '+response.status)
  const count=await response.json()
  if(!Number.isInteger(count)||count<0||count>games.length)throw Error('Resposta inválida')
  return count+' partida(s) atualizada(s).'
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(await publish(process.env))
