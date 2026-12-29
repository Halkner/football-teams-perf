'use client'
import {useState,useRef,useTransition} from 'react'
import {choices,comparison,type Option} from './compare'
import Badge from './Badge'
import type {Year} from './season'

export type Context={year:Year;id:string;personal:boolean;label:string}
type Line=NonNullable<Awaited<ReturnType<typeof comparison>>>
export default function ComparePicker({base,change}:{base:Context;change:(value:Line)=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [busy,start]=useTransition()
  const [list,set]=useState<Option[]>([])
  const [error,report]=useState('')
  const [page,go]=useState(0)
  function load(next:number){
    report('')
    start(async()=>{
      const data=await choices(base.year,next).catch(()=>null)
      if(data){set(data);go(next)}
      else report('Não foi possível carregar as projeções.')
    })
  }
  const available=list.slice(0,30).filter(p=>p.id!==base.id||p.personal!==base.personal)
  function select(item:Option){
    start(async()=>{
      const line=await comparison(base.year,item.id,item.personal).catch(()=>null)
      if(!line) return report('Projeção indisponível. Atualize a lista.')
      if(dialog.current?.open){change(line);dialog.current.close()}
    })
  }
  return <>
    <button className="show-picks" disabled={busy} onClick={()=>{set([]);go(0);dialog.current?.showModal();load(0)}}>Comparar projeções</button>
    <dialog className="picks-dialog" ref={dialog} onClose={()=>set([])} aria-labelledby="comparison-heading">
      <div><h2 id="comparison-heading">Comparar · {base.year}</h2>
        <button onClick={()=>dialog.current?.close()}>Fechar</button></div>
      {busy?<p role="status">Carregando…</p>:error?<p role="alert">{error} <button onClick={()=>load(page)}>Atualizar</button></p>:<>
        {!available.length && <p>Nenhuma outra projeção disponível.</p>}
        <ul className="team-options comparisons">{available.map(item=>
          <li key={String(item.personal)+item.id}><button onClick={()=>select(item)}>
            <Badge team={item.team}/><span>{item.team} · {item.title}<br/><small>{item.personal?'Minha projeção':item.byline}</small></span>
          </button></li>)}</ul>
        {page>0 && <button onClick={()=>load(page-1)}>Anterior</button>}
        {list.length>30 && <button onClick={()=>load(page+1)}>Próxima</button>}
      </>}
    </dialog>
  </>
}
