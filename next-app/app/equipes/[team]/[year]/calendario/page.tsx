import {ArrowLeft} from 'lucide-react'
import CalendarList from '../../../../CalendarList'
import Link from 'next/link'
import {fixtures,readTeam,when,type TeamProps} from '../../../../season'
export default async function Calendar({params}:TeamProps){
  const {team,year,path}=await readTeam(params)
  return <><Link href={path}><ArrowLeft aria-hidden="true" size="17"/>Voltar a {team}</Link>
    <h1>Calendário · {year}</h1><p>Horários de Brasília. Datas provisórias podem mudar.</p>
    <CalendarList key={path} year={year} team={team} games={(await fixtures(year,team)).map(g=>{
      const date=when(g)
      const month=Number(date.match(/\/(\d{1,2})/)?.[1])
      return {key:g.key,home:g.home,away:g.away,round:g.round,status:g.status,score:g.score,venue:g.venue,date,
        month:month?new Date(2027,month-1,1).toLocaleString('pt-BR',{month:'long'}):'A definir'}
    })}/></>
}
