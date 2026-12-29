'use client'
import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {useEffect,useState} from 'react'
import {CalendarDays,ChartNoAxesCombined,FolderOpen,ListOrdered,Menu,X} from 'lucide-react'
import Help from './Help'
import TableLink from './TableLink'

export default function SiteNav(){
  const path=usePathname()
  const [open,show]=useState(false)
  const [last,store]=useState('/equipes/Flamengo/2027')
  const team=path.match(/^\/equipes\/[^/]+\/202[67]/)?.[0] || (path==='/'?'/equipes/Flamengo/2027':last)
  useEffect(()=>{store(team);show(false)},[path,team])
  const [, ,club,year]=team.split('/')
  const currentYear=path.match(/^\/classificacao\/(202[67])/)?.[1]||year
  const links=[team,team+'/calendario','/classificacao/'+currentYear+'?equipe='+club,'/minhas']
  const idx=path.includes('/calendario')?1:path.startsWith('/classificacao')?2:/^\/(minhas|perfil|admin)/.test(path)?3:0
  const label=['Projeções','Calendário','Classificação','Minhas projeções']
  const icons=[ChartNoAxesCombined,CalendarDays,ListOrdered,FolderOpen]
  return <>
    <header className="site"><div className="bar">
      <Link prefetch={false} className="wordmark" href="/"><img src="/projeta.svg" alt="" width="56"/>Projeta FC</Link>
      <nav className={open?'topnav expanded':'topnav'} aria-label="Menu principal">
        {links.map((href,i)=><span key={i} className={idx===i?'active':''}>{i===2?<TableLink href={href}/>:
          <Link prefetch={false} href={href} aria-current={idx===i?'page':undefined}>{label[i]}</Link>}</span>)}
      </nav>
      <Help/>
      <Link prefetch={false} className="access" href="/minhas">Minha conta</Link>
      <button className="mobile-menu" aria-expanded={open} aria-label="Menu" onClick={()=>show(!open)}>{open?<X/>:<Menu/>}</button>
    </div></header>
    <nav className="bottomnav" aria-label="Atalhos">{icons.map((Icon,i)=>
      <Link key={i} prefetch={false} href={links[i]} aria-current={idx===i?'page':undefined}><Icon size={19}/>{['Projeções','Jogos','Tabela','Minhas'][i]}</Link>)}</nav>
  </>
}
