'use client'
import {useState,useEffect} from 'react'
import {choices,comparison,type Option} from './compare'
import type {Year} from './season'
import {entries,valid} from './minhas/device'

type Match={key:string;round:number;home:string;away:string;venue:string;date:string;month:string;status:string;score:number[]|null}
export default function CalendarList({games,team,year}:{games:Match[];team:string;year:Year}){
  const [month,setMonth]=useState('')
  const [venue,setVenue]=useState('')
  const [status,setStatus]=useState('')
  const [options,set]=useState<Option[]>([])
  const [message,notify]=useState('')
  const [picks,show]=useState<Record<string,string>>({})
  const [choice,select]=useState('')
  const [load,request]=useState(false)
  const [page,more]=useState(0)
  useEffect(()=>{
    if(!load)return
    let active=true
    notify('Carregando…')
    choices(year,page).then(items=>{
      if(!active)return
      if(!items){notify('Falha ao carregar projeções.');return}
      set(items)
      notify('')
    }).catch(()=>{if(active)notify('Falha ao carregar projeções.')})
    return ()=>{active=false}
  },[year,load,page])
  useEffect(()=>{
    show({})
    if(!choice)return
    let active=true
    const [kind,id]=choice.split(':')
    if(kind==='local'){
      try{show(entries(year,team).find(p=>p.id===id)?.picks??{})}catch{notify('Dados locais indisponíveis.')}
      return
    }
    notify('Carregando…')
    comparison(year,id,kind==='mine').then(line=>{
      if(!active)return
      if(!line){notify('Projeção indisponível.');return}
      const map:Record<string,string>={}
      line.rows.forEach((r,i)=>{
        const pts=r.points
        if(games[i]&&pts!==undefined)map[games[i].key]=pts===3?'V':pts===1?'E':'D'
      })
      show(map);notify('')
    }).catch(()=>{if(active)notify('Falha ao carregar palpites.')})
    return ()=>{active=false}
  },[choice,year,team,games])
  const [local,store]=useState<{id:string;name:string}[]>([])
  useEffect(()=>{try{store(entries(year,team).filter(p=>valid(p,year,team)))}catch{}},[team,year])
  const filtered=games.filter(g=>(!month||g.month===month)&&(!venue||g.venue===venue)&&(!status||!!g.score===(status==='played')))
  const names:Record<string,string>={V:'Vitória',E:'Empate',D:'Derrota'}
  return <>
    <div className="management filters">
      <select aria-label="Mês" value={month} onChange={e=>setMonth(e.target.value)}><option value="">Todos os meses</option>
        {[...new Set(games.map(g=>g.month))].filter(Boolean).map(m=><option key={m}>{m}</option>)}</select>
      <select aria-label="Mando" value={venue} onChange={e=>setVenue(e.target.value)}><option value="">Casa e fora</option><option value="CASA">Em casa</option><option value="FORA">Fora</option></select>
      <select aria-label="Situação dos jogos" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Todos os jogos</option><option value="next">Próximos e em jogo</option><option value="played">Encerrados</option></select>
      <button onClick={()=>{setStatus('');setMonth('');setVenue('')}}>Limpar filtros</button>
      {!load?<button onClick={()=>request(true)}>Mostrar palpites</button>:<>
        <select aria-label="Projeção" value={choice} onChange={e=>select(e.target.value)}><option value="">Sem palpites</option>
          {local.map(p=><option key={p.id} value={'local:'+p.id}>Dispositivo · {p.name}</option>)}
          {options.slice(0,30).filter(p=>p.team===team).map(p=><option key={p.id} value={(p.personal?'mine:':'public:')+p.id}>{p.byline||'Minha'} · {p.title}</option>)}
        </select>
        {page>0&&<button onClick={()=>{select('');more(page-1)}}>Anterior</button>}
        {options.length>30&&<button onClick={()=>{select('');more(page+1)}}>Próxima</button>}
      </>}
      <span role="status">{message||filtered.length+' jogos'}</span>
    </div>
    {!filtered.length&&<p>Nenhum jogo com estes filtros.</p>}
    <ol className="games">{filtered.map(g=><li key={g.key}>
      <small>R{g.round} · {g.date}</small><b>{g.home} {g.score?.join(' × ')??'×'} {g.away}</b>
      {g.status==='POSTPONED'&&'Adiado'}{picks[g.key]&&<span>Palpite · {names[picks[g.key]]}</span>}
    </li>)}</ol>
  </>
}
