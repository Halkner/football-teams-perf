'use client'

import Script from 'next/script'
import {useCallback,useEffect,useRef,useState,type MouseEvent} from 'react'
import {ArrowLeft,LoaderCircle} from 'lucide-react'
import {googleLoginDraftKey,googleLoginReturnKey} from '../../auth/google-login'
import styles from './login.module.css'

type GoogleIdentity = {
  initialize(options:{client_id:string; nonce:string; use_fedcm_for_button:boolean;
    callback:(response:{credential:string})=>void}):void
  renderButton(parent:HTMLElement,options:{theme:'filled_black';size:'large';text:'continue_with';locale:'pt-BR';shape:'rectangular';width:number}):void
}

export default function GoogleButton({clientId,nonce,googleNonce,scriptNonce,destination,backHref,backLabel,restoreDraft}:{
  clientId:string;nonce:string;googleNonce:string;scriptNonce?:string;destination:string;backHref:string;backLabel:string;restoreDraft:boolean
}){
  const target=useRef<HTMLDivElement>(null)
  const attempted=useRef(false)
  const [ready,setReady]=useState(false)
  const [status,setStatus]=useState<'loading'|'ready'|'busy'|'script-error'|'login-error'>('loading')

  const navigate=useCallback((signedIn:boolean)=>{
    if(restoreDraft){
      try{
        const draft=sessionStorage.getItem(googleLoginDraftKey)
        sessionStorage.removeItem(googleLoginDraftKey)
        if(draft && /^[a-zA-Z0-9-]{1,64}$/.test(draft)){
          if(signedIn) sessionStorage.setItem('projeta:import',draft)
          sessionStorage.setItem(googleLoginReturnKey,JSON.stringify({
            path:destination,detail:signedIn?'device:'+draft:draft,
          }))
          location.replace(destination)
          return
        }
      }catch{/* The projection remains in the device library. */}
    }
    if(signedIn) location.replace(destination)
    else location.assign(backHref)
  },[restoreDraft,destination,backHref])

  const enter=useCallback(async (credential:string)=>{
    if(attempted.current) return
    attempted.current=true
    setStatus('busy')
    try{
      const {supabase}=await import('../../ui/supabase')
      if(!supabase) throw new Error('Login indisponível')
      const {data,error}=await supabase.auth.signInWithIdToken({provider:'google',token:credential,nonce})
      if(error || !data.session) throw new Error('Sessão indisponível')
      navigate(true)
    }catch{
      setStatus('login-error')
    }
  },[nonce,navigate])

  useEffect(()=>{
    if(!ready) return
    const identity=(window as Window & {google?:{accounts:{id:GoogleIdentity}}}).google?.accounts.id
    const container=target.current
    if(!identity || !container){
      setStatus('script-error')
      return
    }
    identity.initialize({client_id:clientId,nonce:googleNonce,use_fedcm_for_button:true,
      callback:({credential})=>{void enter(credential)}})
    let width=0
    function resize(){
      if(!container||!identity) return
      const next=Math.min(400,Math.floor(container.getBoundingClientRect().width))
      if(next<1||next===width||attempted.current) return
      width=next
      container.replaceChildren()
      identity.renderButton(container,{theme:'filled_black',size:'large',text:'continue_with',locale:'pt-BR',shape:'rectangular',width})
    }
    resize()
    const observer=new ResizeObserver(resize)
    observer.observe(container)
    setStatus('ready')
    return ()=>observer.disconnect()
  },[ready,clientId,googleNonce,enter])

  function goBack(event:MouseEvent<HTMLAnchorElement>){
    if(!restoreDraft || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(false)
  }

  const waiting=status==='busy'||status==='loading'
  const error=status==='script-error'||status==='login-error'
  return <>
    <div className={styles.controls}>
      <div className={styles.button} ref={target} inert={status!=='ready'} aria-hidden={status!=='ready'}/>
      {waiting&&<p className={styles.status} role="status"><LoaderCircle size={18} aria-hidden="true"/>
        {status==='loading'?'Carregando o Google…':'Entrando na sua conta…'}
      </p>}
      {error&&<div className={styles.error} role="alert">
        <p>{status==='script-error'?'Não conseguimos carregar o botão do Google.':'Não conseguimos concluir sua entrada.'}</p>
        <button className="pc-open" type="button" onClick={()=>location.reload()}>Tentar novamente</button>
      </div>}
    </div>
    <a className={styles.back} href={backHref} onClick={goBack}><ArrowLeft size={17} aria-hidden="true"/>{backLabel}</a>
    <Script id="google-identity" src="https://accounts.google.com/gsi/client" nonce={scriptNonce}
      onReady={()=>setReady(true)} onError={()=>setStatus('script-error')}/>
  </>
}
