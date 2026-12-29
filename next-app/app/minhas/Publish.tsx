'use client'
import {useRef,useState,useTransition} from 'react'
import {manage} from '../admin/manage'
import Link from 'next/link'

export default function Publish({plan}:{plan:{id:string;title:string;team:string;season:number;wins:number;draws:number;losses:number;version:string|null}}){
  const modal=useRef<HTMLDialogElement>(null)
  const [message,notify]=useState('')
  const [link,set]=useState('')
  const [busy,start]=useTransition()
  function send(remove=false){
    if(remove&&!confirm('Retirar a publicação? A projeção pessoal será preservada.'))return
    start(async()=>{
      try{
        const res=await manage(remove?'unpublish':'publish',{id:remove?plan.version:plan.id})
        notify(res.error||(remove?'Publicação retirada.':'Projeção publicada.'))
        set(res.version||'')
      }catch{notify('Falha ao publicar. Tente novamente.')}
      modal.current?.close()
    })
  }
  return <div className="management">
    <button disabled={busy} onClick={()=>modal.current?.showModal()}>{plan.version?'Atualizar publicação':'Publicar'}</button>
    {plan.version&&<button disabled={busy} onClick={()=>send(true)}>Despublicar</button>}
    <dialog ref={modal} className="picks-dialog" aria-label="Prévia da publicação">
      <h2>{plan.title}</h2><p>{plan.team} · {plan.season} · {3*plan.wins+plan.draws} pts</p>
      <p>{plan.wins} vitórias · {plan.draws} empates · {plan.losses} derrotas</p>
      <p>O nome público, o perfil e os palpites ficarão visíveis para todos. {plan.version?'O link atual será mantido.':''}</p>
      <button disabled={busy} onClick={()=>send()}>{busy?'Publicando…':'Confirmar publicação'}</button>
      <button disabled={busy} onClick={()=>modal.current?.close()}>Cancelar</button>
    </dialog>
    <p role="status">{message}</p>{link&&<Link href={'/projecao/'+link} prefetch={false}>Conferir versão pública</Link>}
  </div>
}
