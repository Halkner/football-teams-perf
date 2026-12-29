import {fixtures} from '../generated-ui/src/season'
import {creatorId,plan} from '../app/plan'

// Read-only loopback fixture. Never simulate successful account writes.
export function preview(name:string,args:Record<string,unknown>){
  const team='Flamengo'
  if(name==='catalog')return args.p_season===2027?[{team,version:plan.id,published_at:'2026-12-19T20:00:00Z',channel_url:null}]:[]
  if(name==='public_details')return args.p_version===plan.id?{verified:true}:null
  if(name==='publications'){
    if(args.p_team!==team||args.p_season!==2027)return []
    const picks=Object.fromEntries(fixtures(2027,team).map(g=>{
      const points=plan.rows[g.round-1]?.points
      return [g.key,points===3?'V':points===1?'E':'D']
    }))
    return [{version:plan.id,title:plan.name,creator_id:creatorId,byline:plan.author,picks,pinned:true,preferred:true}]
  }
  throw Error('Conexão indisponível.')
}
