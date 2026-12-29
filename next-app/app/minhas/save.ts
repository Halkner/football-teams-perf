'use server'
import {headers} from 'next/headers'
import {revalidatePath} from 'next/cache'
import {serverClient,origin} from '../../auth/server'
import {fixtures,locked,seasonYear} from '../season'
import teams from '../teams.json'

async function allowedOrigin(){
  const request=await headers()
  const from=request.get('origin')
  if(!from)return false
  if(from===origin())return true
  const canonical=new URL(origin())
  if(!['localhost','127.0.0.1'].includes(canonical.hostname)||canonical.protocol!=='http:')return false
  return ['localhost','127.0.0.1'].some(host=>from==='http://'+host+':'+canonical.port&&request.get('host')===host+':'+canonical.port)
}

export async function updatePlan(id:string|null,expected:string,title:string,picks:Record<string,string>,team:string,season:number){
  const invalid='Confira o nome e os palpites.'
  if(!await allowedOrigin() || typeof title!=='string' ||
    !title.trim() || title.trim().length>80 || !picks || typeof picks!=='object' || Array.isArray(picks) ||
    !Number.isInteger(season) || typeof team!=='string' || team.length>100 ||
    Object.keys(picks).length>38 || typeof expected!=='string' || expected.length>50 ||
    (id!==null && (typeof id!=='string' || !/^[a-f0-9-]{36}$/.test(id)))) return invalid
  const client=await serverClient(true)
  const user=client && (await client.auth.getUser()).data.user
  if(!client || !user) return 'Entre novamente para salvar.'
  const {data}=id===null?{data:{team,season,predictions:[]}}:await client.from('projections').select('team,season,predictions(opponent,venue,result)')
    .eq('id',id).eq('user_id',user.id).maybeSingle()
  if(!data) return 'Projeção indisponível.'
  if(data.season!==season || data.team!==team || (season!==2026 && season!==2027)) return invalid
  const year=seasonYear(String(data.season))
  if(!teams[year].includes(data.team)) return invalid
  const games=(await fixtures(year,data.team))
  const previous=new Map(data.predictions.map(p=>[p.opponent+'/'+p.venue,p.result]))
  for(const [key,value] of Object.entries(picks)){
    if(!games.some(g=>g.key===key)||!['V','E','D'].includes(value)) return invalid
  }
  if(games.some(g=>locked(g)&&picks[g.key]!==previous.get(g.key))) return 'Um jogo já começou. Recarregue os palpites.'
  const {data:saved,error}=await client.rpc('fc_save_plan_versioned',{p_id:id,p_expected:id?expected:null,p_team:data.team,p_season:year,
    p_title:title.trim(),p_picks:picks})
  if(error?.code==='40001') return 'Há uma edição mais recente. Recarregue antes de salvar.'
  if(error?.code==='23505') return 'Já existe uma projeção com esse nome.'
  if(error?.code==='PGRST202')return 'O banco ainda precisa da atualização para salvar pelo Next. Guarde um rascunho neste dispositivo.'
  if(error?.code==='P0001'&&error.message==='Jogo iniciado.')return 'Um jogo já começou. Recarregue os palpites.'
  if(error||!saved?.id||!saved.createdAt) return 'Não foi possível salvar. Confira os jogos e tente novamente.'
  revalidatePath('/minhas','layout')
  return {id:saved.id as string,createdAt:saved.createdAt as string,updatedAt:(saved.updatedAt??undefined) as string|undefined}
}

export async function removePlan(id:string,expected:string,edited:boolean){
  if(!await allowedOrigin() || typeof id!=='string' || typeof edited!=='boolean' ||
     !/^[a-f0-9-]{36}$/.test(id) || typeof expected!=='string' || expected.length>50) return false
  const client=await serverClient(true)
  const user=client && (await client.auth.getUser()).data.user
  if(!client || !user) return false
  const query=client.from('projections').delete().eq('id',id).eq('user_id',user.id)
  const guarded=edited?query.eq('updated_at',expected):query.is('updated_at',null).eq('created_at',expected)
  const {data,error}=await guarded.select('id').maybeSingle()
  if(error || data?.id!==id) return false
  revalidatePath('/minhas','layout')
  return true
}
