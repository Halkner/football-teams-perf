import {ArrowUpRight} from 'lucide-react'
import {fixtures,when,type Year} from './season'
import Link from 'next/link'
import Badge from './Badge'
export default async function Upcoming({team,year}:{team:string;year:Year}){
  const games=(await fixtures(year,team))
  const upcoming=games.filter(g=>!g.score)
  const slice=upcoming.length?upcoming.slice(0,3):games.slice(-3)
  return <div className="upcoming">
    <div className="block-heading"><h2>{upcoming.length?'Próximos jogos':'Últimos jogos'}</h2>
      <Link prefetch={false} href={'/equipes/'+encodeURIComponent(team)+'/'+year+'/calendario'}>Ver calendário<ArrowUpRight aria-hidden="true" size="16"/></Link></div>
    <div className="match-strip">{slice.map(g=><div key={g.key}><small><b>{g.round}ª rodada</b> · {when(g).replace(' · provisório','')}</small>
      <div><Badge team={g.home}/>{g.home}<span>{g.score?.join(' × ')||'×'}</span><Badge team={g.away}/>{g.away}</div></div>)}</div>
    {slice.some(g=>g.status==='BASE')&&<small>Datas provisórias, sujeitas a alteração.</small>}
  </div>
}
