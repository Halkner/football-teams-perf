import {ArrowLeft} from 'lucide-react'
import Badge from '../../Badge'
import Link from 'next/link'
import {seasonYear,standings} from '../../season'
export default async function Table({params,searchParams}:{params:Promise<{year:string}>,searchParams:Promise<{equipe?:string}>}){
  const year=seasonYear((await params).year)
  const rows=(await standings(year))
  const current=(await searchParams).equipe
  const started=rows.some(t=>t.played)
  const href=(club:string)=>'/equipes/'+encodeURIComponent(club)+'/'+year
  return <>
    {current && rows.some(t=>t.team===current) && <Link href={href(current)}><ArrowLeft aria-hidden="true" size="17"/>Voltar a {current}</Link>}
    <h1>Classificação · {year}</h1>
    {!started && <p>Clubes em ordem alfabética até os primeiros resultados.</p>}
    <p>J jogos · V vitórias · E empates · D derrotas</p>
    <table><thead><tr>{['#','Clube','Pts','J','V','E','D'].map(k=><th key={k}>{k}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={r.team} className={current===r.team?'selected':''}>
      <td>{started?i+1:'–'}</td><th scope="row"><Link href={href(r.team)}><Badge team={r.team}/>{r.team}</Link></th>
      <td>{r.pts}</td><td>{r.played}</td><td>{r.wins}</td><td>{r.draws}</td><td>{r.losses}</td>
    </tr>)}</tbody></table></>
}
