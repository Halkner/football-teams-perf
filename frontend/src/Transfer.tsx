'use client'
import {useRef,useState} from 'react'
import {ArrowDownUp,X} from 'lucide-react'

type Row={year:number;team:string;name:string;picks:Record<string,string>;draft:boolean}
type FileData={format:'projeta-fc-1';favorite:string;rows:Row[]}
type Clubs=Record<number,string[]>

function validate(data:FileData,clubs:Clubs){
  if(data?.format!=='projeta-fc-1'||!Array.isArray(data.rows)||data.rows.length>1000||
    typeof data.favorite!=='string'||(data.favorite&&!Object.values(clubs).flat().includes(data.favorite))) throw Error()
  for(const r of data.rows){
    if(!Number.isInteger(r.year)||!clubs[r.year]?.includes(r.team)||typeof r.name!=='string'||r.name.length>80||
      typeof r.draft!=='boolean'||!r.picks||typeof r.picks!=='object'||Array.isArray(r.picks)) throw Error()
    for(const [k,v] of Object.entries(r.picks)){
      const [team,venue]=k.split('/')
      if(k!==team+'/'+venue||team===r.team||!clubs[r.year].includes(team)||!['CASA','FORA'].includes(venue)||!['V','E','D'].includes(v))throw Error()
    }
  }
}

export default function Transfer({clubs,owner}:{clubs:Clubs;owner:string}){
  const [message,notify]=useState('')
  const file=useRef<HTMLInputElement>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  function download(){
    try{
      const rows:Row[]=[]
      const seen=new Set<string>()
      for(const year of Object.keys(clubs).map(Number)) for(const team of clubs[year]){
        const guest='projeta:guest:'+year+':'+team
        for(const store of [localStorage,sessionStorage]){
          for(const p of JSON.parse(store.getItem(guest)??'[]')){
            const key=guest+':'+p.id
            if(seen.has(key))continue
            seen.add(key)
            rows.push({team,year,name:p.name,picks:p.picks,draft:false})
          }
        }
        for(const account of new Set(['guest',owner||'guest'])){
          const prefix=['projeta','draft',account,year,team,''].join(':')
          for(const store of [localStorage,sessionStorage]) for(const key of Object.keys(store)){
            if(!key.startsWith(prefix)||!/(edit|copy)(:recovery)?$/.test(key))continue
            const p=JSON.parse(store.getItem(key)!)
            rows.push({team,year,name:p.name,picks:p.picks,draft:true})
          }
        }
      }
      const data:FileData={format:'projeta-fc-1',favorite:localStorage.getItem('projeta:favorite')||'',rows}
      validate(data,clubs)
      const blob=new Blob([JSON.stringify(data)],{type:'application/json'})
      if(blob.size>3000000)throw Error()
      const a=document.createElement('a')
      a.download='projeta-fc.json'
      a.href=URL.createObjectURL(blob)
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
      notify('Arquivo gerado com '+rows.length+' itens locais.')
    }catch{notify('Não foi possível exportar. Confira o armazenamento do navegador.')}
  }
  async function upload(input:File){
    try{
      if(input.size>3000000)throw Error()
      const data:FileData=JSON.parse(await input.text())
      validate(data,clubs)
      if(!confirm('Importar '+data.rows.length+' itens para este navegador? Nenhum dado será enviado à conta.'))return
      const changes=new Map<string,string>()
      const read=(k:string)=>changes.get(k)??localStorage.getItem(k)
      for(const r of data.rows){
        const draft='projeta:draft:guest:'+r.year+':'+r.team+':new:edit'
        if(r.draft&&!read(draft)&&!sessionStorage.getItem(draft+':recovery')){
          changes.set(draft,JSON.stringify({name:r.name,picks:r.picks,source:''}))
          continue
        }
        const key='projeta:guest:'+r.year+':'+r.team
        const items=JSON.parse(read(key)??'[]')
        if(!Array.isArray(items))throw Error()
        const name=r.name.trim()||'Rascunho importado'
        if(!items.some(p=>p.name===name&&JSON.stringify(p.picks)===JSON.stringify(r.picks))){
          items.push({id:crypto.randomUUID(),name,picks:r.picks,local:true,createdAt:new Date().toISOString()})
          changes.set(key,JSON.stringify(items))
        }
      }
      if(data.favorite&&!read('projeta:favorite'))changes.set('projeta:favorite',data.favorite)
      const backups=new Map<string,string|null>()
      try{
        for(const [key,value] of changes){
          backups.set(key,localStorage.getItem(key))
          localStorage.setItem(key,value)
        }
      }catch(error){
        for(const [k,v] of backups)if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)
        throw error
      }
      location.reload()
    }catch{notify('Arquivo inválido ou espaço insuficiente. Use um arquivo do Projeta FC de até 3 MB.')}
  }
  return (
    <div className="library-transfer">
      <button className="dialog-trigger" type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <ArrowDownUp size={17} /> Importar e exportar dados
      </button>
      <dialog className="action-dialog transfer-dialog" ref={dialog} aria-label="Importar e exportar dados">
        <div className="row">
          <h2>Importar e exportar dados</h2>
          <button type="button" aria-label="Fechar" onClick={() => dialog.current?.close()}><X size={18} /></button>
        </div>
        <p>Transfira o time favorito, as simulações e os rascunhos deste navegador. Guarde o arquivo em local privado.</p>
        <p>Se já houver um rascunho para o mesmo time, a cópia importada vira uma simulação.</p>
        <div className="actions">
          <button type="button" onClick={download}>Exportar dados</button>
          <button type="button" onClick={() => file.current?.click()}>Importar arquivo</button>
        </div>
        <input hidden ref={file} type="file" accept=".json" onChange={event=>{
          const first=event.target.files?.[0]
          if(first)void upload(first)
          event.target.value=''
        }}/>
        {message && <p role="status">{message}</p>}
      </dialog>
    </div>
  )
}
