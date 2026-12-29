'use client'
import {useEffect,useState,useRef} from 'react'
import Editor,{type Props} from './Editor'
import {draft,entries,key,unfinished,valid,type Entry} from './device'
import {login} from '../../auth/actions'
import Chart from '../Chart'

type Input=Pick<Props,'games'|'year'|'team'> & {local:string;signedIn:boolean;loginAvailable:boolean;resume?:string}
export default function DeviceEditor({games,year,team,local,signedIn,loginAvailable,resume}:Input){
  const storageKey=resume?['projeta','draft','guest',year,team,local,resume].join(':'):draft(year,team)
  const ownDraft=useRef<string|null>(null)
  const [item,set]=useState<Entry|null>(null)
  const [failed,fail]=useState(false)
  const [preview,show]=useState(false)
  const [copy,transfer]=useState(false)
  useEffect(()=>{
    try{
      const current=resume?JSON.parse(sessionStorage.getItem(storageKey+':recovery')??localStorage.getItem(storageKey)??'null'):local==='new'?{id:'',name:'',picks:{}}:local==='draft'?unfinished(year,team):
        entries(year,team).find(p=>p.id===local)
      if(!valid(current,year,team)) throw Error()
      if(local==='draft'||resume) ownDraft.current=JSON.stringify(current)
      set({id:resume?(resume==='copy'?'':local):local==='draft'?'':current.id,name:current.name,picks:current.picks,createdAt:current.createdAt})
      show(!resume&&!['new','draft'].includes(local))
    }catch{fail(true)}
  },[local,year,team])
  if(failed) return <p>Não foi possível abrir a simulação neste navegador.</p>
  if(!item) return <p>Carregando…</p>
  function save(name:string,picks:Entry['picks'],partial:boolean){
    const k=storageKey
    if(partial){
      if((localStorage.getItem(k)||sessionStorage.getItem(k+':recovery'))&&!confirm('Substituir o rascunho deste time?')) return false
      localStorage.setItem(k,JSON.stringify({name,picks,source:''}))
      ownDraft.current=JSON.stringify({name,picks,source:''})
      sessionStorage.removeItem(k+':recovery')
      return true
    }
    const now=new Date().toISOString()
    const next={id:item?.id||crypto.randomUUID(),name,picks,local:true,createdAt:item?.createdAt||now,updatedAt:now}
    const list=entries(year,team).filter(p=>p.id!==next.id)
    localStorage.setItem(key(year,team),JSON.stringify([next,...list]))
    if(ownDraft.current){
      if(localStorage.getItem(k)===ownDraft.current) localStorage.removeItem(k)
      if(sessionStorage.getItem(k+':recovery')===ownDraft.current) sessionStorage.removeItem(k+':recovery')
      ownDraft.current=null
    }
    const url=new URL(location.href)
    url.searchParams.delete('resume')
    url.searchParams.set('local',next.id)
    history.replaceState(null,'',url)
    set(next)
    show(true)
    return true
  }
  if(preview){
    let total=0
    const rows=games.map((g,i)=>{
      const pick=item.picks[g.key]
      const points=pick==='V'?3:pick==='E'?1:pick==='D'?0:undefined
      total+=points??0
      return {round:i+1,opponent:g.key.split('/')[0],points,total}
    })
    return <section><h2>{item.name}</h2><strong>{total} pts</strong>
      <Chart rows={rows}/><button className="show-picks" onClick={()=>show(false)}>Editar simulação</button>
      {!signedIn && loginAvailable && <form action={login.bind(null,'/minhas')} onSubmit={()=>{try{sessionStorage.setItem('projeta:resume-local',JSON.stringify({team,year,id:item.id}))}catch{}}}><p>Entre e abra a simulação em Neste dispositivo para copiar para sua conta.</p><button className="show-picks">Entrar com Google</button></form>}
      {signedIn && <button className="show-picks" onClick={()=>{transfer(true);show(false)}}>Copiar para minha conta</button>}
    </section>
  }
  return <>
    <p>{copy?'Revise e salve para criar uma cópia na conta. Jogos bloqueados não serão copiados.':'Salvo apenas neste navegador.'}</p>
    <Editor id={null} expected="" team={team} year={year} name={item.name}
      initial={copy?Object.fromEntries(games.filter(g=>!g.locked&&item.picks[g.key]).map(g=>[g.key,item.picks[g.key]])):item.picks}
      games={games} deviceSave={copy?undefined:save}/>
  </>
}
