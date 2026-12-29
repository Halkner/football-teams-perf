'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import teams from '../teams.json'
import {entries,unfinished,valid} from './device'

export default function DeviceList(){
  const [items,set]=useState<{href:string;label:string}[]>([])
  const [error,warn]=useState(false)
  useEffect(()=>{
    function read(){
      const rows=[]
      let failed=false
      for(const year of [2027,2026] as const) for(const team of teams[year]){
        try{
          const base='/minhas/nova?clube='+encodeURIComponent(year+'/'+team)+'&local='
          const saved=unfinished(year,team)
          if(valid(saved,year,team)) rows.push({href:base+'draft',label:team+' · '+year+' · Rascunho '+saved.name})
          for(const p of entries(year,team)){
            if(typeof p?.id==='string'&&valid(p,year,team))
              rows.push({href:base+encodeURIComponent(p.id),label:team+' · '+year+' · '+p.name})
          }
        }catch{failed=true}
      }
      warn(failed)
      set(rows)
    }
    read()
    window.addEventListener('storage',read)
    return ()=>window.removeEventListener('storage',read)
  },[])
  return <section className="local-list"><h2>Neste dispositivo</h2>
    <p>Estas simulações ficam neste navegador, separadas da conta.</p>
    {error && <p role="alert">Alguns dados locais não puderam ser lidos.</p>}
    {items.map(item=><Link prefetch={false} key={item.href} href={item.href}>{item.label}</Link>)}
    <Link href="/minhas/nova?local=new" prefetch={false}>Simular neste dispositivo</Link>
    {!items.length&&!error&&<p>Você ainda não salvou simulações neste navegador.</p>}</section>
}
