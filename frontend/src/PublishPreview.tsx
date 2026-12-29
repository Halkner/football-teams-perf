import { useEffect, useRef, useState } from 'react'
import { Globe } from 'lucide-react'
import { Identity } from './CreatorPage'
import type { Details } from './Author'
import type { SavedPlan } from './plans'
import { operation } from './publications'
import { fixtures, outcomes } from './season'
import { summarize } from './cardStats'

export default function PublishPreview({plan,updating,busy,close,submit}:{
  plan:SavedPlan;updating:boolean;busy:boolean;close:()=>void;submit:()=>Promise<void>
}) {
  const ref=useRef<HTMLDialogElement>(null)
  const cancel=useRef<HTMLButtonElement>(null)
  const [profile,setProfile]=useState<Details>()
  const [error,setError]=useState('')
  const games=fixtures(plan.season,plan.team)
  const {total,counts}=summarize(plan,games)
  useEffect(()=>{
    let active=true
    ref.current?.showModal()
    cancel.current?.focus({ preventScroll: true })
    operation<Details>('author_profile').then(data=>{
      if (!data?.name) throw Error()
      if(active)setProfile(data)
    }).catch(()=>{if(active)setError('Perfil indisponível. Feche e tente novamente.')})
    return ()=>{active=false}
  },[])
  function dismiss() {
    ref.current?.close()
    close()
  }
  return <dialog className="action-dialog publish-preview" ref={ref} aria-label="Prévia da publicação"
    onCancel={e=>{e.preventDefault();if(!busy)dismiss()}}>
    <h2>Prévia da publicação</h2>
    <div className="preview-content" tabIndex={0} role="region" aria-label="Projeção que será publicada">
      <p>{updating
        ? 'Quem abrir o mesmo link vai ver o novo título e os novos palpites.'
        : 'Qualquer pessoa poderá ver seu nome público, o nome da projeção e os palpites. Você pode continuar editando a projeção na sua conta.'}</p>
      {profile ? <Identity data={profile}/> : !error && <p role="status">Carregando perfil…</p>}
      <div className="preview-stats">
        <small>{plan.team} · {plan.season}</small>
        <strong>{plan.name}</strong>
        <div className="pc-badges"><span className="pc-tag published"><Globe size={13} aria-hidden="true" />Versão pública</span></div>
        <div><b>{total} pts</b> · {counts.V}V · {counts.E}E · {counts.D}D</div>
      </div>
      <div className="preview-games">
        {games.map(g=><div key={g.key}>
          <span>{g.round}ª · {g.label}</span>
          <b data-result={plan.picks[g.key]}>{plan.picks[g.key] ? outcomes[plan.picks[g.key]] : g.result ? 'Real · '+outcomes[g.result] : 'Sem palpite'}</b>
        </div>)}
      </div>
    </div>
    <div className="preview-footer">
      {error && <p role="alert">{error}</p>}
      <div className="decision-buttons">
        <button ref={cancel} disabled={busy} onClick={dismiss}>Cancelar</button>
        <button disabled={!profile || busy} className="decision-save" onClick={async()=>{
          setError('')
          try {await submit()} catch(e){setError((e as Error).message)}
        }}><Globe size={16} aria-hidden="true"/>{busy ? 'Publicando…' : updating ? 'Confirmar atualização' : 'Confirmar publicação'}</button>
      </div>
    </div>
  </dialog>
}
