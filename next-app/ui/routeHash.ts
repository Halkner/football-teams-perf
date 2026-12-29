let publicRpc=false
export function configurePublicLinks(enabled:boolean){publicRpc=enabled}
export function useServerLink(version:string){return publicRpc||version==='v1'}

// Convert Next deep links into the shared route parser's format, including
// the team context missing from a public version URL.
const details=new Map<string,string>()
export function rememberDetail(id:string,team:string,year:number){
  details.set(id,'#/projecoes/'+year+'/'+encodeURIComponent(team)+'/'+id)
}
export function routeHash(selection?:{team:string;year:number}){
  const {hash,pathname,search}=location
  if(hash.startsWith('#/'))return hash
  const path=pathname.replace(/\/$/,'')
  const params=new URLSearchParams(search)
  const creator=path.match(/^\/criador\/([a-f0-9]{64})$/)
  if(creator)return '#/criador/'+creator[1]
  const plan=path.match(/^\/projecao\/([a-zA-Z0-9-]{1,64})$/)
  if(plan){
    const saved=history.state?.projectionContext
    if(saved?.version===plan[1]&&typeof saved.team==='string'&&[2026,2027].includes(saved.year))
      return '#/projecoes/'+saved.year+'/'+encodeURIComponent(saved.team)+'/'+plan[1]
    return details.get(plan[1])??'#/indisponivel'
  }
  const team=path.match(/^\/equipes\/([^/]+)\/(202[67])(?:\/(historico|calendario))?$/)
  if(team){
    const [,club,year,tab]=team
    return '#/'+(tab==='calendario'?'calendario':'projecoes')+'/'+year+'/'+club+
      (tab==='historico'?'/historico':'')
  }
  const table=path.match(/^\/classificacao\/(202[67])$/)
  if(table){
    const fallback=selection?.year===Number(table[1])?selection.team:'Flamengo'
    return '#/classificacao/'+table[1]+'/'+encodeURIComponent(params.get('equipe')||fallback)
  }
  if(path==='/admin'||path==='/minhas'){
    if(!params.has('temporada')&&!params.has('equipe')&&selection)
      return '#'+path+'/'+selection.year+'/'+encodeURIComponent(selection.team)
    const season=params.get('temporada')==='2026'?2026:2027
    return '#'+path+'/'+season+'/'+encodeURIComponent(params.get('equipe')||'Flamengo')
  }
  return ''
}
