import {useEffect} from 'react'

const warning='Sair sem salvar? As alterações desta edição serão descartadas.'
export function useLeaveGuard(dirty:boolean,pending:boolean){
  useEffect(()=>{
    if(!dirty && !pending) return
    function unload(event:BeforeUnloadEvent){
      event.preventDefault()
      event.returnValue=true
    }
    function click(event:MouseEvent){
      if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey) return
      const link=event.target instanceof Element?event.target.closest('a'):null
      if(!link||link.target==='_blank'||link.download||link.origin!==location.origin) return
      if(pending||!confirm(warning)){
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    const current=location.href
    const nav=(window as Window & {navigation?:{currentEntry:{index:number}}}).navigation
    const index=nav?.currentEntry.index
    let restoring=false
    function back(event:PopStateEvent){
      if(restoring && location.href===current){
        restoring=false
        event.stopImmediatePropagation()
        return
      }
      if(location.href===current||(!pending && confirm(warning))) return
      event.stopImmediatePropagation()
      restoring=true
      const distance=nav&&index!==undefined?index-nav.currentEntry.index:1
      history.go(distance||1)
    }
    window.addEventListener('beforeunload',unload)
    window.addEventListener('click',click,true)
    window.addEventListener('popstate',back,true)
    return ()=>{
      window.removeEventListener('beforeunload',unload)
      window.removeEventListener('click',click,true)
      window.removeEventListener('popstate',back,true)
    }
  },[dirty,pending])
  return ()=>!pending&&(!dirty||confirm(warning))
}
