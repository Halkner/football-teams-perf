'use client'
import {useEffect,useState,type ReactNode} from 'react'
import {usePathname} from 'next/navigation'
import SiteFooter from '../generated-ui/src/SiteFooter'
import NavigationBar from '../generated-ui/src/NavigationBar'
import {Loading,Offline} from '../generated-ui/src/Feedback'

function screen(path:string){
  if(path.endsWith('/calendario'))return [1,'Carregando calendário…'] as const
  if(path.startsWith('/classificacao/'))return [2,'Carregando classificação…'] as const
  if(path.startsWith('/minhas/nova'))return [3,'Abrindo editor…'] as const
  if(path.startsWith('/minhas'))return [3,'Carregando projeções…'] as const
  if(path.startsWith('/perfil'))return [3,'Carregando perfil…'] as const
  if(path.startsWith('/admin'))return [4,'Carregando criadores…'] as const
  if(path.startsWith('/criador/'))return [5,'Buscando publicações…'] as const
  if(path.startsWith('/projecao/'))return [0,'Carregando publicação…'] as const
  const team=path.match(/^\/equipes\/([^/]+)\//)?.[1]
  if(team){
    try{return [0,'Carregando projeções de '+decodeURIComponent(team)+'…'] as const}
    catch{/* Malformed deep link. */}
  }
  return [0,'Carregando projeções…'] as const
}

export default function PendingShell({children,releaseVersion}:{children?:ReactNode;releaseVersion?:string}){
  const path=usePathname()
  const [page,label]=screen(path)
  const [menu,setMenu]=useState(false)
  const [offline,setOffline]=useState(false)
  const [current,setCurrent]=useState<{team:string;year:number}>()
  useEffect(()=>{
    const sync=()=>setOffline(!navigator.onLine)
    // The bootstrap menu is usable even before the account or projections arrive.
    try{
      const saved=JSON.parse(sessionStorage.getItem('projeta:location')||'null')
      if(saved&&typeof saved.team==='string'&&[2026,2027].includes(saved.year))setCurrent(saved)
    }catch{/* Storage can be disabled. */}
    sync()
    window.addEventListener('online',sync)
    window.addEventListener('offline',sync)
    return ()=>{
      window.removeEventListener('online',sync)
      window.removeEventListener('offline',sync)
    }
  },[])
  function go(index:number){
    const match=path.match(/^\/equipes\/([^/]+)\/(202[67])/)
    const params=new URLSearchParams(location.search)
    const year=match?.[2]||path.match(/^\/classificacao\/(202[67])/)?.[1]||
      (params.has('temporada')?(params.get('temporada')==='2026'?'2026':'2027'):String(current?.year??2027))
    const club=match?.[1]||encodeURIComponent(params.get('equipe')||current?.team||'Flamengo')
    const base='/equipes/'+club+'/'+year
    const links=[match||params.has('equipe')||current?base:'/',base+'/calendario',
      '/classificacao/'+year+'?equipe='+club,'/minhas?temporada='+year+'&equipe='+club]
    setMenu(false)
    location.assign(links[index])
  }
  return <div className="site-shell">
    <NavigationBar page={page} menu={menu} setMenu={setMenu} go={go}/>
    <main tabIndex={-1}>
      {offline&&<Offline/>}
      {children??<Loading reserve={page===0}>{label}</Loading>}
    </main>
    {releaseVersion && <SiteFooter releaseVersion={releaseVersion}/>}
  </div>
}
