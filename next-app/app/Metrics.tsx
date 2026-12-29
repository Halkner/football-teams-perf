'use client'
import {usePathname} from 'next/navigation'
import {useEffect} from 'react'

function group(path:string){
  if(path.endsWith('/calendario'))return 'calendario'
  const first=path.split('/')[1]
  return ['equipes','projecao','minhas','admin','perfil','criador','classificacao'].includes(first)?first:path==='/'?'inicio':'outra'
}

let initialized=false
let visit='primeira'
function report(route:string,name:string,value:number){
  console.info('projeta.metric',JSON.stringify({route,name,value:+value.toFixed(4),
    device:innerWidth<800?'mobile':'desktop',visit}))
}

export default function Metrics(){
  const path=usePathname()
  useEffect(()=>{
    try{
      if(sessionStorage.getItem('projeta:metrics')!=='1')return
      if(!initialized){
        initialized=true
        visit=sessionStorage.getItem('projeta:visited')?'recorrente':'primeira'
        sessionStorage.setItem('projeta:visited','1')
        const initial=group(location.pathname)
        void import('web-vitals').then(({onLCP,onCLS,onTTFB,onINP})=>{
          for(const listen of [onLCP,onCLS,onTTFB,onINP]){
            listen(({name,value})=>report(initial,name,value),{reportAllChanges:true})
          }
        })
        const error=()=>report(group(location.pathname),'error',1)
        window.addEventListener('error',error)
        window.addEventListener('unhandledrejection',error)
      }
    }catch{return}
    const route=group(path)
    const start=performance.getEntriesByType('navigation')[0]?.name===location.href && !performance.getEntriesByName('projeta-route').length?0:performance.now()
    performance.clearMarks('projeta-route')
    performance.mark('projeta-route')
    const targets=new Map([['card','.projection-card'],['chart','.plot polyline, .plot .recharts-line-curve, .plot [data-curve]'],['alert','main [role=alert], #root [role=alert]']])
    const observer=new MutationObserver(check)
    function check(){
      for(const [name,selector] of targets){
        if(document.querySelector(selector)){
          targets.delete(name)
          report(route,name,performance.now()-start)
        }
      }
      if(!targets.size)observer.disconnect()
    }
    observer.observe(document.body,{childList:true,subtree:true})
    check()
    const timer=setTimeout(()=>observer.disconnect(),15000)
    return ()=>{observer.disconnect();clearTimeout(timer)}
  },[path])
  return null
}
