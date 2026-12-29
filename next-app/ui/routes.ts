import {readSelection} from '../generated-ui/src/plans'
import type {Year} from '../generated-ui/src/season'
import {parseRoute} from '../generated-ui/src/parseRoute'
import {rememberDetail,routeHash,useServerLink} from './routeHash'

export function readRoute(){return parseRoute(routeHash(readSelection()))}
export function creatorLink(id:string){return new URL('/criador/'+encodeURIComponent(id),location.origin).href}
export function address(page:number,team:string,year:Year,id=''){
  const club=encodeURIComponent(team)
  const base='/equipes/'+club+'/'+year
  const url=new URL(base,location.origin)
  if(page===1)url.pathname+='/calendario'
  else if(page===2){
    url.pathname='/classificacao/'+year
    url.searchParams.set('equipe',team)
  }else if(page===3||page===4){
    url.pathname=page===3?'/minhas':'/admin'
    url.searchParams.set('temporada',String(year))
    url.searchParams.set('equipe',team)
  }else if(page===5)return creatorLink(id)
  else if(id==='archive')url.pathname+='/historico'
  else if(id.startsWith('public:')){
    const version=id.slice(7)
    rememberDetail(version,team,year)
    // Without the server-side public API only the original client can resolve
    // a real version. Include the club and season in the portable Vite URL.
    if(!useServerLink(version)){
      url.pathname='/'
      url.hash='/projecoes/'+year+'/'+club+'/'+encodeURIComponent(version)
    }else url.pathname='/projecao/'+encodeURIComponent(version)
  }else if(id)url.hash='/projecoes/'+year+'/'+club+'/pessoal'
  return url.href
}
