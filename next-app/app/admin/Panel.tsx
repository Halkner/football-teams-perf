'use client'
import {useState,useEffect,useTransition} from 'react'
import Link from 'next/link'
import {manage} from './manage'
import teams from '../teams.json'

type Person={uid:string;byline:string;email:string;preferred:boolean}
type Plan={version:string;title:string;byline:string;pinned:boolean}
export default function Panel(){
  const [year,season]=useState<2026|2027>(2027)
  const [team,club]=useState('Flamengo')
  const [data,set]=useState<{staff:Person[];plans:Plan[]}>()
  const [message,notify]=useState('')
  const [nonce,refresh]=useState(0)
  const [busy,start]=useTransition()
  useEffect(()=>{
    let active=true
    set(undefined)
    manage('list',{team,year}).then(res=>{
      if(!active)return
      if(res.staff&&res.plans)set({staff:res.staff,plans:res.plans})
      else notify(res.error||'Acesso indisponível.')
    }).catch(()=>{if(active)notify('Falha de conexão.')})
    return ()=>{active=false}
  },[team,year,nonce])
  function run(action:Parameters<typeof manage>[0],input:Parameters<typeof manage>[1],warning?:string){
    if(busy||(warning&&!confirm(warning)))return
    notify('')
    start(async()=>{
      try{
        const result=await manage(action,input)
        set(undefined)
        notify(result.error||'Alteração concluída.')
      }catch{notify('Falha de conexão.')}
      refresh(n=>n+1)
    })
  }
  return <div className="management">
    <p role="status">{busy?'Salvando…':message||(!data?'Carregando…':'')}</p>
    {!data&&message&&<button onClick={()=>{notify('');refresh(n=>n+1)}}>Tentar novamente</button>}
    <fieldset disabled={busy||!data}>
      <section><h2>Criadores</h2>
        <form className="profile-form" onSubmit={e=>{
          e.preventDefault()
          const fields=new FormData(e.currentTarget)
          run('add',{email:String(fields.get('email')),name:String(fields.get('name'))})
        }}>
          <label>E-mail da conta que já entrou com Google<input type="email" name="email" required maxLength={254}/></label>
          <label>Nome público<input name="name" required maxLength={80}/></label>
          <button className="pc-open">Adicionar criador</button>
        </form>
        {data?.staff.map(c=><article key={c.uid}><b>{c.byline}</b><p>{c.email}</p>
          <button onClick={()=>run('prefer',{id:c.preferred?null:c.uid})}>{c.preferred?'Remover prioridade':'Tornar principal'}</button>
          <button onClick={()=>run('remove',{id:c.uid},'Remover o acesso de '+c.byline+'?')}>Remover acesso</button>
        </article>)}
      </section>
      <section><h2>Projeções públicas</h2>
        <p>A fixada tem prioridade. No automático, vale a primeira do criador principal ou a primeira da equipe.</p>
        <select aria-label="Temporada" value={year} onChange={e=>{
          const y=Number(e.target.value) as 2026|2027
          season(y);if(!teams[y].includes(team))club('Flamengo')
        }}><option>2027</option><option>2026</option></select>
        <select aria-label="Equipe" value={team} onChange={e=>club(e.target.value)}>{teams[year].map(t=><option key={t}>{t}</option>)}</select>
        {!data?.plans.length&&data&&<p>Sem publicações para esta equipe.</p>}
        {data?.plans.map((p,i)=><article key={p.version}>
          {!i&&<small>★ Principal · {p.pinned?'Fixada':'Automática'}</small>}
          <Link prefetch={false} href={'/projecao/'+p.version}>{p.title} · {p.byline}</Link>
          <button onClick={()=>run('pin',{team,year,id:p.pinned?null:p.version,previous:data.plans.find(x=>x.pinned)?.version??null})}>
            {p.pinned?'Voltar ao automático':'Fixar como principal'}</button>
          <button onClick={()=>run('unpublish',{id:p.version},'Retirar esta publicação do site?')}>Despublicar</button>
        </article>)}
      </section>
    </fieldset>
  </div>
}
