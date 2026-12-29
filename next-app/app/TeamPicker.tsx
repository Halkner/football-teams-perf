'use client'
import {ChevronDown} from 'lucide-react'
import {useState,useRef,useTransition} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import teams from './teams.json'
import Favorite from './Favorite'
import Badge from './Badge'

const colors: Record<string, string> = {
  Flamengo: '#de1535',
  Palmeiras: '#00a559',
  Fluminense: '#a52554',
  Cruzeiro: '#2768ff',
  'Athletico-PR': '#fc2644',
  Grêmio: '#30adff',
  Coritiba: '#29ae68',
  Bahia: '#308aff',
  Vitória: '#ec1935',
  Fortaleza: '#3269ff',
  Juventude: '#29ae68',
  'Vila Nova': '#ff3245',
  Bragantino: '#e9244f',
  Mirassol: '#f9cc39',
  Novorizontino: '#ffaa23',
  'São Paulo': '#f82234',
  Internacional: '#ed1934',
}
type Year=2026|2027
export default function TeamPicker({team,year,compact=false}:{team:string;year:Year;compact?:boolean}){
  const router=useRouter()
  const modal=useRef<HTMLDialogElement>(null)
  const [options,show]=useState<Year|null>(null)
  const [pending,start]=useTransition()
  function open(next:Year){
    show(next)
    modal.current?.showModal()
  }
  function choose(club:string,next:Year){
    modal.current?.close()
    if(club===team && year===next) return
    start(()=>router.push('/equipes/'+encodeURIComponent(club)+'/'+next))
  }
  return <>
    <div className={'hero'+(compact?' compact':'')} style={{'--stripe':colors[team]||'#456189'} as React.CSSProperties}>
      <div><div className="league">Brasileirão Série A　/       <select aria-label="Temporada" value={year} disabled={pending} onChange={e=>{
        const next=Number(e.target.value) as Year
        if(teams[next].includes(team)) choose(team,next)
        else open(next)
      }}>
        <option>2027</option><option>2026</option>
      </select></div>
        <div className="team-picker"><h1><button disabled={pending} aria-haspopup="dialog" onClick={()=>open(year)}>
          <Badge team={team} size={72}/>{team}<ChevronDown aria-hidden="true" size="22"/>
        </button></h1></div>
        <Favorite team={team} year={year}/>
      </div>
      {!compact&&<Link className="create" prefetch={false} href={'/minhas/nova?clube='+encodeURIComponent(year+'/'+team)+'&local=new'}>＋ Criar projeção</Link>}
    </div>
    {!compact&&<div className="intro-text"><span><b>Quantos pontos seu time vai fazer?</b> Simule as 38 rodadas sem login e acompanhe seus palpites durante a temporada.</span>
      <button onClick={()=>open(year)}>Trocar equipe<ChevronDown aria-hidden="true" size="15"/></button></div>}
    {pending && <span role="status">Carregando equipe…</span>}
    <dialog className="picks-dialog" ref={modal} aria-labelledby="team-heading" onClose={()=>show(null)}>
      <div><h2 id="team-heading">Escolha a equipe · {options}</h2>
        <button onClick={()=>modal.current?.close()}>Fechar</button></div>
      {options && <>
        {!teams[options].includes(team) && <p>{team} não está nesta edição. Escolha outra equipe.</p>}
        <ul className="team-options">{teams[options].map(club=>
          <li key={club}><button aria-pressed={team===club} onClick={()=>choose(club,options)}>
            <Badge team={club}/>{club}
          </button></li>)}</ul>
      </>}
    </dialog>
  </>
}
