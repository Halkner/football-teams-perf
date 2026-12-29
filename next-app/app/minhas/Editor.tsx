'use client'
import {useState,useTransition,useRef,useEffect} from 'react'
import {useLeaveGuard} from './useLeaveGuard'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {updatePlan,removePlan} from './save'

export type Props={draftKey?:string;deviceSave?:(name:string,picks:Record<string,string>,partial:boolean)=>boolean;id:string|null;team:string;year:number;edited?:boolean;expected:string;name:string;initial:Record<string,string>;
  games:{key:string;label:string;locked:boolean;venue:string}[]}
const results=[['V','Vitória'],['E','Empate'],['D','Derrota']]
export default function Editor({draftKey,deviceSave,id,expected,name,initial,games,team,year,edited=false}:Props){
  const router=useRouter()
  function remove(){
    if(!id || !confirm('Excluir esta projeção e seus palpites? Se houver uma publicação, ela continuará pública.')) return
    start(async()=>{
      try{
        if(await removePlan(id,expected,edited)) return router.replace('/minhas')
      }catch{}
      notify('Não foi possível excluir. Recarregue e tente novamente.')
    })
  }
  const [editing,edit]=useState(!id)
  const [picks,set]=useState(initial)
  const [title,rename]=useState(name)
  const [message,notify]=useState('')
  const [pending,start]=useTransition()
  const [history,remember]=useState<Record<string,string>[]>([])
  const [venue,chooseVenue]=useState('all')
  const [outcome,chooseOutcome]=useState('V')
  const batch=useRef<HTMLDialogElement>(null)
  const review=useRef<HTMLDialogElement>(null)
  const [checkpoint,mark]=useState('')
  const [resume,offer]=useState<{name:string;picks:Record<string,string>}|null>(null)
  useEffect(()=>{
    if(!draftKey)return
    try{
      const saved=JSON.parse(sessionStorage.getItem(draftKey+':recovery')??localStorage.getItem(draftKey)??'null')
      if(saved&&typeof saved.name==='string'&&saved.name.length<=80&&saved.picks&&
        Object.entries(saved.picks).every(([k,v])=>games.some(g=>g.key===k)&&results.some(([r])=>v===r)))offer(saved)
    }catch{}
  },[draftKey,games])
  function keep(){
    if(!draftKey)return
    try{
      if(localStorage.getItem(draftKey)&&!confirm('Substituir o rascunho anterior?'))return
      localStorage.setItem(draftKey,JSON.stringify({name:title,picks,source:''}))
      sessionStorage.removeItem(draftKey+':recovery')
      mark(snapshot)
      notify('Rascunho salvo neste navegador.')
    }catch{notify('Não foi possível salvar o rascunho.')}
  }
  const snapshot=JSON.stringify([title,picks])
  const dirty=editing&&checkpoint!==snapshot&&(name!==title||games.some(g=>picks[g.key]!==initial[g.key]))
  const canLeave=useLeaveGuard(dirty,pending)
  const available=games.filter(g=>!g.locked&&!picks[g.key]&&(venue==='all'||g.venue===venue))
  function record(next:Record<string,string>){
    remember(old=>[...old.slice(-49),picks])
    set(next)
    notify('')
  }
  const total=Object.values(editing?picks:initial).reduce((n,p)=>n+(p==='V'?3:p==='E'?1:0),0)
  function save(){
    notify('')
    if(deviceSave){
      try{deviceSave(title.trim(),picks,false)}catch{notify('Falha ao salvar neste navegador.')}
      return
    }
    start(async()=>{
      try{
        const result=await updatePlan(id,expected,title,picks,team,year)
        if(typeof result==='string') return notify(result)
        if(draftKey)try{
          for(const store of ['localStorage','sessionStorage'] as const){
            const k=draftKey+(store==='sessionStorage'?':recovery':'')
            const item=JSON.parse(window[store].getItem(k)??'null')
            if(item?.name===title&&JSON.stringify(item.picks)===JSON.stringify(picks))window[store].removeItem(k)
          }
        }catch{}
        if(!id) return router.replace('/minhas/'+result.id)
        edit(false)
        notify('Alterações salvas na sua conta.')
      }catch{notify('Falha ao salvar. Tente novamente.')}
    })
  }
  return <div className="plan-editor">
    {resume&&<button onClick={()=>{
      const next={...resume.picks}
      for(const g of games)if(g.locked){if(initial[g.key])next[g.key]=initial[g.key];else delete next[g.key]}
      rename(resume.name);set(next);edit(true);offer(null)
    }}>Retomar rascunho</button>}
    {editing && <label>Nome da projeção <input value={title} maxLength={80} disabled={pending} onChange={e=>rename(e.target.value)}/></label>}
    <div className="edit-actions">
      <b>{total} pts · {Object.keys(editing?picks:initial).length}/38</b>
      {editing?<><button disabled={pending||!title.trim()} onClick={save}>{pending?'Salvando…':deviceSave?'Salvar neste dispositivo':'Salvar na sua conta'}</button>
        <button disabled={pending} onClick={()=>{if(!canLeave()) return;if(!id) return router.push('/minhas');edit(false);notify('')}}>Cancelar</button></>:
        <><button disabled={pending} onClick={()=>{set(initial);remember([]);rename(name);edit(true);notify('')}}>Editar projeção</button>
        <Link prefetch={false} href={'/minhas/nova?copia='+id}>Duplicar</Link>
        <button disabled={pending} onClick={remove}>Excluir</button></>}
      {message && <span role="status">{message}</span>}
    </div>
    {editing && <div className="edit-tools">
      {draftKey&&<button disabled={pending} onClick={keep}>Salvar rascunho</button>}
      {deviceSave && <button onClick={()=>{
        try{if(deviceSave(title,picks,true)){mark(snapshot);notify('Rascunho salvo neste dispositivo.')}}
        catch{notify('Não foi possível salvar o rascunho.')}
      }}>Salvar rascunho</button>}
      <button disabled={pending} onClick={()=>batch.current?.showModal()}>Preencher em lote</button>
      <button disabled={pending||!history.length} onClick={()=>{
        set(history[history.length-1]);remember(history.slice(0,-1));notify('Alteração desfeita.')
      }}>Desfazer</button>
      <button disabled={pending} onClick={()=>review.current?.showModal()}>Revisar</button>
      <dialog className="picks-dialog" ref={batch} aria-label="Preencher em lote">
        <div><h2>Preencher em lote</h2><button onClick={()=>batch.current?.close()}>Fechar</button></div>
        <p>Apenas jogos disponíveis sem palpite serão preenchidos.</p>
        <label>Mando <select value={venue} onChange={e=>chooseVenue(e.target.value)}>
          <option value="all">Todos</option><option value="CASA">Em casa</option><option value="FORA">Fora</option>
        </select></label>
        <label>Resultado <select value={outcome} onChange={e=>chooseOutcome(e.target.value)}>
          {results.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <button disabled={!available.length} onClick={()=>{
          record({...picks,...Object.fromEntries(available.map(g=>[g.key,outcome]))})
          batch.current?.close()
          notify(available.length+' palpites preenchidos.')
        }}>Aplicar em {available.length} jogos</button>
      </dialog>
      <dialog className="picks-dialog" ref={review} aria-label="Revisar palpites">
        <div><h2>Revisar · {total} pts</h2><button onClick={()=>review.current?.close()}>Fechar</button></div>
        <p>{games.filter(g=>!g.locked&&!picks[g.key]).length} jogos disponíveis sem palpite</p>
        <ol className="review-games">{games.map(g=><li key={g.key}>{g.label} · <b>
          {results.find(([key])=>key===picks[g.key])?.[1]??'Sem palpite'}</b></li>)}</ol>
      </dialog>
      <p>V · Vitória　 E · Empate　 D · Derrota</p>
    </div>}
    <ol className="games">{games.map(g=>{
      const value=editing?picks[g.key]:initial[g.key]
      return <li key={g.key}><span>{g.label}</span>
        {editing&&!g.locked?<div role="group" aria-label={g.label}>{results.map(([key,label])=>
          <button key={key} disabled={pending} aria-label={label} aria-pressed={value===key} onClick={()=>{
            const next={...picks}
            if(value===key) delete next[g.key]
            else next[g.key]=key
            record(next)
          }}>{key}</button>)}</div>:<b>{results.find(([key])=>key===value)?.[1]??'Sem palpite'}</b>}
      </li>
    })}</ol>
  </div>
}
