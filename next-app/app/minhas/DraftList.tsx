'use client'
import {useEffect,useState} from 'react'
import {useRouter} from 'next/navigation'
import Link from 'next/link'
import {valid} from './device'

export default function DraftList({owner}:{owner:string}){
  const router=useRouter()
  useEffect(()=>{
    try{
      const value=sessionStorage.getItem('projeta:resume-local')
      if(!value)return
      sessionStorage.removeItem('projeta:resume-local')
      const {team,year,id}=JSON.parse(value)
      if(owner&&typeof id==='string'&&typeof team==='string'&&[2026,2027].includes(year))
        router.replace('/minhas/nova?clube='+encodeURIComponent(year+'/'+team)+'&local='+encodeURIComponent(id))
    }catch{}
  },[owner,router])
  const [drafts,set]=useState<{url:string;label:string}[]>([])
  useEffect(()=>{
    const list=new Map<string,{url:string;label:string}>()
    for(const store of ['localStorage','sessionStorage'] as const)try{
      for(const key of Object.keys(window[store])){
        const [prefix,kind,account,y,team,id,mode]=key.split(':')
        if(prefix!=='projeta'||kind!=='draft'||!(account===owner||account==='guest')||
           !['2026','2027'].includes(y)||!['edit','copy'].includes(mode)||
           (account==='guest'&&id==='new')||!(id==='new'||/^[a-zA-Z0-9-]{1,64}$/.test(id)))continue
        const value=JSON.parse(window[store].getItem(key)!)
        if(!valid(value,Number(y),team))continue
        const url=account==='guest'?'/minhas/nova?clube='+encodeURIComponent(y+'/'+team)+'&local='+id+'&resume='+mode:
          id==='new'?'/minhas/nova?clube='+encodeURIComponent(y+'/'+team):
          mode==='copy'?'/minhas/nova?copia='+id:'/minhas/'+id
        list.set(url,{url,label:team+' · '+y+' · '+(value.name||'Sem nome')})
      }
    }catch{}
    set([...list.values()])
  },[owner])
  return drafts.length?<section><h2>Rascunhos</h2>{drafts.map(d=><Link key={d.url} href={d.url} prefetch={false}>{d.label}</Link>)}</section>:null
}
