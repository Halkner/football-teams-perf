import {ArrowLeft} from 'lucide-react'
import Link from 'next/link'
import {historicalPicks,fixtures,points,readTeam,type TeamProps} from '../../../../season'
import Chart from '../../../../Chart'
export default async function History({params}:TeamProps){
  const {team,year,path}=await readTeam(params)
  const picks=year===2026 && historicalPicks(team)
  const back=<Link href={path}><ArrowLeft aria-hidden="true" size="17"/>Voltar a {team}</Link>
  if(!picks) return <>{back}<p>Sem projeção histórica para esta temporada.</p></>
  let total=0,real=0,hits=0,count=0
  const rows=(await fixtures(year,team)).map(g=>{
    const pick=picks[g.id!]
    if(g.result) real+=points[g.result]
    if(pick && g.result){ count++; if(pick===g.result) hits++ }
    total+=points[pick??g.result]??0
    return {round:g.round,opponent:g.opponent,total}
  })
  return <>{back}<h1>{team} · {year}</h1><strong>{real} pts reais</strong>
    <p>{total} pts previstos · {hits} acertos em {count} jogos</p>
    <section><h2>Evolução projetada</h2><Chart rows={rows}/></section></>
}
