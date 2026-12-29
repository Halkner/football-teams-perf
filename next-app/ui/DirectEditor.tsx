import PendingShell from './PendingShell'
import {LoadError,Loading} from '../generated-ui/src/Feedback'
import {ArrowLeft} from 'lucide-react'
import {useEffect,useRef,useState,type ComponentProps} from 'react'
import Editor from '../generated-ui/src/Editor'
import {loadClubPlans} from '../generated-ui/src/useClubPlans'
import {copyName,readSelection,writeGuest} from '../generated-ui/src/plans'
import {draftId,readDraft} from '../generated-ui/src/drafts'
import {fixtures,type Year} from '../generated-ui/src/season'
import {supabase} from './supabase'
import {address} from './routes'

export function initialClub(){
  return readSelection()
}

export type Entry={team:string;year:Year;signedIn:boolean;local?:string;resume?:string;copy?:string}
type Input=Omit<ComponentProps<typeof Editor>,'onHome'|'done'|'close'>

async function input({team,year,local,resume,copy}:Entry):Promise<Input>{
  const user=local?'':(await supabase?.auth.getUser())?.data.user?.id
  if(user===undefined)throw Error('Entre novamente para editar suas projeções.')
  const {plans:sources,owned,warning}=await loadClubPlans(team,year,user)
  const personal=owned.map(plan=>({...plan,team,season:year}))
  const id=local && !['new','draft'].includes(local)?local:copy
  const original=id?personal.find(plan=>plan.id===id):undefined
  if(id&&!original)throw Error('Projeção indisponível.')
  const duplicate=!!copy||resume==='copy'
  const restoring=local==='draft'||resume==='copy'||resume==='edit'
  const draft=restoring?readDraft(draftId(user,year,team,id,duplicate)):null
  if(restoring&&!draft)throw Error('Rascunho indisponível neste navegador.')
  return {team,year,user,games:fixtures(year,team),sources,warning,original,duplicate,
    initialName:duplicate&&original?copyName(original,personal):undefined,resume:draft??undefined}
}

export default function DirectEditor({entry,finish}:{entry:Entry;finish:(message:string,draftKey?:string)=>void}){
  const [props,setProps]=useState<Input>()
  const savedDraft=useRef('')
  const [attempt,retry]=useState(0)
  const [error,setError]=useState('')
  useEffect(()=>{
    let active=true
    input(entry).then(value=>{if(active)setProps(value)},()=>{if(active)setError('Não foi possível abrir a projeção. Confira sua conta ou o rascunho neste navegador.')})
    return ()=>{active=false}
  },[entry,attempt])
  function go(page:number,team=entry.team,detail='',message='',draftKey=''){
    history.replaceState({detail},'',address(page,team,entry.year,detail))
    finish(message,draftKey)
  }
  if(error)return <PendingShell>
    <LoadError retry={()=>{setError('');retry(value=>value+1)}}>{error}</LoadError>
    <button className="back-grid" onClick={()=>go(3)}><ArrowLeft size={17}/>Minhas projeções</button>
  </PendingShell>
  if(!props)return <PendingShell><Loading>Abrindo editor…</Loading></PendingShell>
  return <Editor {...props}
    onDraftSaved={key=>{savedDraft.current=key}}
    close={()=>go(3,entry.team,'','',savedDraft.current)}
    onHome={()=>go(0)}
    done={(plan,_,club)=>{
      const durable=!plan.local||writeGuest(club,entry.year,plan.id,plan)
      const message=!durable?'Simulação disponível apenas nesta aba.':
        plan.local?'':'Projeção salva na sua conta. Ela está privada.'
      go(0,club,plan.local&&entry.signedIn?'device:'+plan.id:plan.id,message)
    }}/>
}
