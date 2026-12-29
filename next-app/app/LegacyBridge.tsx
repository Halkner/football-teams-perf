'use client'
import {useEffect} from 'react'
import {useRouter} from 'next/navigation'
import {legacyPath} from './legacy'

export default function LegacyBridge(){
  const router=useRouter()
  useEffect(()=>{
    function follow(){
      if(!['/','/football-teams-perf','/football-teams-perf/'].includes(location.pathname)) return
      const target=legacyPath(location)
      if(target) router.replace(target)
    }
    performance.mark('projeta-shell-ready')
    follow()
    window.addEventListener('hashchange',follow)
    function refresh(){router.refresh()}
    function restore(event:PageTransitionEvent){if(event.persisted) refresh()}
    window.addEventListener('popstate',refresh)
    window.addEventListener('pageshow',restore)
    return ()=>{
      window.removeEventListener('hashchange',follow)
      window.removeEventListener('popstate',refresh)
      window.removeEventListener('pageshow',restore)
    }
  },[router])
  return null
}
