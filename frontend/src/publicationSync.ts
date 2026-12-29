import { useEffect, useState } from 'react'
import type { SavedPlan } from './plans'
import { published, type Owned } from './publications'
import type { Picks } from './season'

type Snapshot = {title:string;picks:Picks}

export function syncLabel(plan:SavedPlan, snapshot:Snapshot | null | undefined) {
  if (snapshot === undefined) return 'Conferindo publicação…'
  if (!snapshot) return 'Sincronização indisponível'
  return snapshot.title === plan.name &&
    Object.keys(snapshot.picks).length === Object.keys(plan.picks).length &&
    Object.entries(plan.picks).every(([key,pick])=>snapshot.picks[key] === pick)
    ? 'Sincronizada' : 'Alterações pendentes'
}

export function useSnapshots(publications:Owned[]) {
  const [snapshots,setSnapshots] = useState<Record<string,Snapshot|null>>({})
  useEffect(()=>{
    let active=true
    const groups = new Map<string,Owned[]>()
    for (const item of publications) {
      if (!item.source) continue
      const key = item.season+':'+item.team
      groups.set(key,[...(groups.get(key) ?? []),item])
    }
    for (const group of groups.values()) {
      published(group[0].team,group[0].season).catch(()=>[]).then(items=>{
        if(!active)return
        const updates = Object.fromEntries(group.map(p=>[p.version,items.find(i=>i.version===p.version) ?? null]))
        setSnapshots(prev=>({...prev,...updates}))
      })
    }
    return ()=>{active=false}
  },[publications])
  return snapshots
}

