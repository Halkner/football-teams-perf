'use client'
import {usePathname} from 'next/navigation'
import {useEffect,useState,type ComponentType,type ReactNode} from 'react'
import PendingShell from './PendingShell'
import RouteFailure from './RouteFailure'
import {Component} from 'react'

import type {AppProps} from '../generated-ui/src/App'
import type DirectEditor from './DirectEditor'
import type {Entry} from './DirectEditor'
import {configurePublicLinks,rememberDetail} from './routeHash'
import {googleLoginDraftKey,googleLoginHref,googleLoginPath,googleLoginReturnKey,type GoogleLoginIntent} from '../auth/google-login'

class InterfaceBoundary extends Component<{children:ReactNode;releaseVersion:string}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    return this.state.failed?<FailureScreen releaseVersion={this.props.releaseVersion}/>:this.props.children
  }
}

function FailureScreen({releaseVersion}:{releaseVersion:string}){
  return <PendingShell releaseVersion={releaseVersion}>
    <RouteFailure kind="page" reset={()=>location.reload()}/>
  </PendingShell>
}

function restoreGoogleLoginReturn(){
  try{
    const raw=sessionStorage.getItem(googleLoginReturnKey)
    if(!raw) return
    sessionStorage.removeItem(googleLoginReturnKey)
    const {path,detail}=JSON.parse(raw)
    if(path===location.pathname+location.search+location.hash&&typeof detail==='string'&&/^(?:device:)?[a-zA-Z0-9-]{1,64}$/.test(detail)){
      history.replaceState({...history.state,detail},'',location.href)
    }
  }catch{/* The saved projection is still available in the library. */}
}

async function prepareCalendar(){
  try{
    const response=await fetch('/api/calendar',{signal:AbortSignal.timeout(5000)})
    if(!response.ok)return
    const data=await response.json()
    const {installCalendar}=await import('../generated-ui/src/season')
    installCalendar(data)
  }catch{
    // The bundled snapshot remains available offline.
  }
}
const shared=/^\/(?:football-teams-perf|equipes\/[^/]+\/202[67](?:\/(?:calendario|historico))?|classificacao\/202[67]|criador\/[a-f0-9]{64}|projecao\/[a-zA-Z0-9-]{1,64}|minhas(?:\/nova|\/[a-f0-9-]{36})?|perfil|admin)?\/?$/

export default function Frame({children,publicRpc,releaseVersion,googleLogin}:{children:ReactNode;publicRpc:boolean;releaseVersion:string;googleLogin:boolean}){
  const path=usePathname()
  const [App,setApp]=useState<ComponentType<AppProps>|null>(null)
  const [message,setMessage]=useState('')
  const [draftKey,setDraftKey]=useState('')
  const [profile,setProfile]=useState(false)
  const [editor,setEditor]=useState<{View:typeof DirectEditor;entry:Entry}>()
  const [failed,setFailed]=useState(false)
  const [nativeOnly,setNativeOnly]=useState(false)
  const [entryRevision,setEntryRevision]=useState(0)
  const eligible=shared.test(path)
  useEffect(()=>{
    if(!eligible){setApp(null);setEditor(undefined);setProfile(false);setMessage('');setDraftKey('');return}
    configurePublicLinks(publicRpc)
    if(App||failed)return
    setNativeOnly(false)
    let active=true
    // A streamed route may supply its metadata after the layout hydrates.
    // Keep its accessible server response until the shared screen can take over.
    function waitForEntry(selector:string){
      const unavailable=()=>!!document.querySelector('[data-native-error]')
      setNativeOnly(unavailable())
      const observer=new MutationObserver(()=>{
        if(!document.querySelector(selector)){
          setNativeOnly(unavailable())
          return
        }
        observer.disconnect()
        setEntryRevision(revision=>revision+1)
      })
      observer.observe(document.body,{childList:true,subtree:true})
      return ()=>observer.disconnect()
    }
    // For direct access, let the server confirm the administrator role before
    // replacing its login, denied or error view with the shared interface.
    if(/^\/admin\/?$/.test(path)&&!document.querySelector('[data-admin-ready]'))
      return waitForEntry('[data-admin-ready]')
    const entry=document.querySelector<HTMLElement>('[data-public-version]')
    if(path.startsWith('/projecao/')){
      if(!entry?.dataset.publicVersion||!entry.dataset.team)return waitForEntry('[data-public-version][data-team]')
      rememberDetail(entry.dataset.publicVersion,entry.dataset.team,Number(entry.dataset.year))
    }
    const privatePlan=document.querySelector<HTMLElement>('[data-personal-id]')?.dataset
    const newPlan=document.querySelector<HTMLElement>('[data-new-team]')?.dataset
    if(path==='/perfil'&&!document.querySelector('[data-open-profile]'))return waitForEntry('[data-open-profile]')
    if(path==='/minhas/nova'&&!newPlan)return waitForEntry('[data-new-team]')
    if(path.startsWith('/minhas/')&&path!=='/minhas/nova'&&!privatePlan)return waitForEntry('[data-personal-id]')
    if(document.querySelector('[data-native-error]')){setNativeOnly(true);return}
    // The original editor and account read browser storage at initialization.
    // Keep one mounted tree across pushState/popstate, including editor guards.
    Promise.all([import('../generated-ui/src/App'),newPlan?import('./DirectEditor'):null,prepareCalendar()]).then(([module,editorModule])=>{
      if(active){
        if(editorModule&&newPlan?.newTeam){
          const selection=newPlan.useSelection==='true'?editorModule.initialClub():undefined
          setEditor({View:editorModule.default,entry:{team:selection?.team??newPlan.newTeam,year:selection?.year??(newPlan.year==='2026'?2026:2027),
            signedIn:newPlan.signedIn==='true',copy:newPlan.copy,local:newPlan.local,resume:newPlan.resume}})
        }
        if(path==='/perfil'){
          setProfile(true)
          history.replaceState(null,'','/minhas')
        }
        if(privatePlan?.personalId&&privatePlan.team){
          const team=encodeURIComponent(privatePlan.team)
          history.replaceState({detail:privatePlan.personalId},'',
            '/equipes/'+team+'/'+privatePlan.year+'#/projecoes/'+privatePlan.year+'/'+team+'/pessoal')
        }
        if(googleLogin) restoreGoogleLoginReturn()
        performance.mark('projeta-shell-ready')
        setApp(()=>module.default)
      }
    }).catch(()=>{if(active)setFailed(true)})
    return ()=>{active=false}
  },[eligible,path,App,children,failed,publicRpc,entryRevision,googleLogin])
  function openGoogleLogin(intent:GoogleLoginIntent,localPlan?:string){
    try{
      if(localPlan) sessionStorage.setItem(googleLoginDraftKey,localPlan)
      else sessionStorage.removeItem(googleLoginDraftKey)
    }catch{/* The projection remains available on the device. */}
    location.assign(googleLoginHref(intent,location.pathname+location.search+location.hash))
  }
  if(googleLogin&&path===googleLoginPath) return children
  const loading=eligible&&!nativeOnly
  return <>
    {failed?<FailureScreen releaseVersion={releaseVersion}/>:eligible&&App?<InterfaceBoundary releaseVersion={releaseVersion}>
      <div id="root">
        {editor?<editor.View entry={editor.entry} finish={(text,key)=>{setMessage(text);setDraftKey(key??'');setEditor(undefined)}}/>
          :<App openProfile={profile} entryMessage={message} entryDraftKey={draftKey} releaseVersion={releaseVersion}
            onLogin={googleLogin?openGoogleLogin:undefined}/>}
      </div>
    </InterfaceBoundary>:<>
      {loading&&<div className="initial-screen"><PendingShell/></div>}
      <div className={loading?'server-copy':undefined}>
        {loading?children:<PendingShell releaseVersion={releaseVersion}>{children}</PendingShell>}
      </div>
    </>}
  </>
}
