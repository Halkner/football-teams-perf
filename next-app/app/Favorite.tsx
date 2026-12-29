'use client'
import {useEffect,useState} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import teams from './teams.json'

const key='projeta:favorite'
function read(){
  try {
    const value=localStorage.getItem(key)
    if(value && Object.values(teams).some(clubs=>clubs.includes(value))) return value
  }catch{}
  return ''
}
function destination(club:string,year:2026|2027){
  const season=teams[year].includes(club)?year:year===2026?2027:2026
  return '/equipes/'+encodeURIComponent(club)+'/'+season
}

export default function Favorite({team,year}:{team:string;year:2026|2027}){
  const [favorite,set]=useState('')
  const [message,notify]=useState('')
  const router=useRouter()
  useEffect(()=>{
    const initial=read()
    set(initial)
    if(initial && initial!==team && location.pathname==='/' && !location.search && !location.hash)
      router.replace(destination(initial,year))
    function sync(){
      set(read())
      notify('')
    }
    window.addEventListener('storage',sync)
    window.addEventListener('pageshow',sync)
    return ()=>{
      window.removeEventListener('storage',sync)
      window.removeEventListener('pageshow',sync)
    }
  },[router,team,year])
  const active=favorite===team
  function toggle(){
    try{
      if(active) localStorage.removeItem(key)
      else localStorage.setItem(key,team)
      set(active?'':team)
      notify(active?'Favorito removido.':team+' será aberto por padrão neste navegador.')
    }catch{notify('Não foi possível guardar a preferência neste navegador.')}
  }
  return <div className="favorite">
    <button aria-pressed={active} onClick={toggle}>{active?'★ Time favorito':'☆ Favoritar time'}</button>
    {favorite&&!active&&<Link href={destination(favorite,year)} prefetch={false}>Ir para {favorite}</Link>}
    {message&&<span role="status">{message}</span>}
  </div>
}
