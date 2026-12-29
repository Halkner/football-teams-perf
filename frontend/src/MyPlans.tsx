import { DraftSaved, Loading, LoadError } from './Feedback'
import { deletePlan } from './planWrites'
import Transfer from './Transfer'
import {seasons as transferSeasons} from './season'
import PublishPreview from './PublishPreview'
import { syncLabel, useSnapshots } from './publicationSync'
import { confirmAction } from './confirmAction'
import { useTabChoice } from './navigation'
import { PublicForm } from './Author'
import ImportPlans from './ImportPlans'
import { operation, type Owned } from './publications'
import { useState, useEffect, useRef } from 'react'
import ProjectionCard, { SortPlans, type Visibility } from './ProjectionCard'
import { ordered, summarize } from './cardStats'
import {
  CircleAlert,
  ArrowRight,
  Ellipsis,
  Globe,
  GlobeLock,
  X,
  Copy,
  Pencil,
  Trash2,
  Plus,
  Import,
} from 'lucide-react'
import { libraryDrafts, removeDraft, type DraftEntry } from './drafts'
import Editor from './Editor'
import { copyName, listGuests, loadPlans, writeGuest, type SavedPlan } from './plans'
import { fixtures, locked, type Scenario } from './season'



function ConfirmDelete({
  plan,
  close,
  remove,
}: {
  plan: SavedPlan
  close: () => void
  remove: () => Promise<void>
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="action-dialog decision"
      aria-label="Excluir projeção"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) {
          ref.current?.close()
          close()
        }
      }}
    >
      <h2>Excluir projeção?</h2>
      <p className="delete-copy">
        “{plan.name}” de {plan.team} ({plan.season}) e todos os seus palpites serão excluídos
        permanentemente. Se houver uma cópia publicada, ela continuará pública até ser retirada.
      </p>
      {error && <p role="alert">Não foi possível excluir. Atualize a página e tente novamente.</p>}
      <div className="decision-buttons">
        <button
          disabled={busy}
          onClick={() => {
            ref.current?.close()
            close()
          }}
        >
          Cancelar
        </button>
        <button
          className="decision-danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await remove()
            } catch {
              setError(true)
              setBusy(false)
            }
          }}
        >
          {busy ? 'Excluindo…' : 'Confirmar exclusão'}
        </button>
      </div>
    </dialog>
  )
}

function PlanActions({ plan, children }: { plan: SavedPlan; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        className="pc-more"
        aria-label={'Ações de ' + plan.name}
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
      >
        <Ellipsis size={21} />
      </button>
      <dialog className="pc-menu" ref={ref} aria-label={'Ações de ' + plan.name}>
        <div className="pc-menu-head">
          <strong>{plan.name}</strong>
          <button aria-label="Fechar ações" onClick={() => ref.current?.close()}>
            <X size={19} />
          </button>
        </div>
        <small>
          {plan.team} · {plan.season}
        </small>
        <div
          className="pc-menu-list"
          onClickCapture={(e) => {
            if (
              e.target instanceof Element &&
              e.target.closest('button') &&
              e.currentTarget.contains(e.target)
            )
              ref.current?.close()
          }}
        >
          {children}
        </div>
      </dialog>
    </>
  )
}

type Action = { kind: 'edit' | 'duplicate' | 'delete' | 'new'; plan: SavedPlan; resume?: DraftEntry }
function draftAction(draft: DraftEntry, plans: SavedPlan[]): Action | null {
  const original = plans.find((plan) =>
    plan.id === draft.originalId && plan.team === draft.team && plan.season === draft.season,
  )
  if (draft.originalId && !original) return null
  return {
    kind: original ? (draft.duplicate ? 'duplicate' : 'edit') : 'new',
    plan: original ?? { ...draft, id: '' },
    resume: draft,
  }
}

export default function MyPlans({
  onHome,
  canPublish,
  user,
  view,
  viewPublic,
  create,
  savedDraftKey,
  resumeDraftKey,
  onDraftSaved,
  consumeResume,
  onLogin,
}: {
  onHome: () => void
  canPublish: boolean
  user: string
  view: (p: SavedPlan) => void
  viewPublic: (plan: SavedPlan, version: string) => void
  create: (team: string) => void
  savedDraftKey: string
  resumeDraftKey: string
  onDraftSaved: (key: string) => void
  consumeResume: () => void
  onLogin?: () => void
}) {
  const [plans, setPlans] = useState<SavedPlan[]>(listGuests)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(user ? 'loading' : 'ready')
  const [season, setSeason] = useTabChoice(user || 'guest', 'library-season')
  const [team, setTeam] = useTabChoice(user || 'guest', 'library-team')
  const [type, setType] = useTabChoice(user || 'guest', 'library-visibility')
  const [sort, setSort] = useTabChoice(user || 'guest', 'library-sort', 'recent')
  const [importId, setImportId] = useState('')
  const [sending, setSending] = useState('')
  const [preview,setPreview] = useState<SavedPlan>()
  const [publications, setPublications] = useState<Owned[]>([])
  const snapshots = useSnapshots(publications)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [publicationAttempt, setPublicationAttempt] = useState(0)
  function retryPublications() {
    setLoadError(false)
    setPublicationAttempt(n => n + 1)
  }
  useEffect(() => {
    if (!user) return
    let active = true
    operation<Owned[]>('my_publications')
      .then((data) => {
        if (active) {
          setPublications(data)
          setReady(true)
        }
      })
      .catch(() => {
        if (active) setLoadError(true)
      })
    return () => {
      active = false
    }
  }, [user, publicationAttempt])
  async function publish(plan: SavedPlan) {
    if (sending) return
    setSending(plan.id)
    try {
      const version = await operation<string>('publish', { p_source: plan.id })
      setPublications((prev) => [
        ...prev.filter((x) => x.source !== plan.id),
        {
          version,
          source: plan.id,
          team: plan.team,
          season: plan.season,
          title: plan.name,
          pinned: prev.some((x) => x.source === plan.id && x.pinned),
        },
      ])
      setPreview(undefined)
      report({
        text: '“' + plan.name + '” publicada. Para mostrar novas alterações, use “Atualizar publicação” no menu de três pontos.',
        failed: false,
        published: { plan, version },
      })
      if (type === 'private') setType('')
    } finally {
      setSending('')
    }
  }
  async function withdraw(item: Owned) {
    if (
      sending ||
      !await confirmAction('Retirar “' + item.title + '” da página pública?' + (item.source ? ' A projeção pessoal será preservada.' : ' Esta publicação não tem cópia pessoal.'), 'Retirar publicação', true)
    )
      return
    setSending(item.version)
    try {
      await operation('unpublish', { p_version: item.version })
      setPublications((prev) => prev.filter((x) => x.version !== item.version))
      setMessage('Publicação retirada.')
      if (type === 'published') setType('')
    } catch (e) {
      setMessage((e as Error).message,true)
    } finally {
      setSending('')
    }
  }
  const [drafts, setDrafts] = useState(() => libraryDrafts(user))
  const [action, setAction] = useState<Action | null>(null)
  function resumeDraft(draft: DraftEntry) {
    const next = draftAction(draft, plans)
    if (!next) return
    onDraftSaved('')
    setAction(next)
  }
  useEffect(() => {
    if (!resumeDraftKey) return
    const draft = drafts.find((item) => item.key === resumeDraftKey)
    const next = draft && draftAction(draft, plans)
    if (next) setAction(next)
    if (next || state !== 'loading') consumeResume()
  }, [resumeDraftKey, drafts, plans, state, consumeResume])
  const savedDraft = drafts.find((draft) => draft.key === savedDraftKey)
  const [message, report] = useState<{
    text: string
    failed: boolean
    published?: {plan: SavedPlan; version: string}
  }>({text:'',failed:false})
  const confirmation = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (message.published) {
      confirmation.current?.scrollIntoView({block:'center'})
      confirmation.current?.focus({preventScroll:true})
    }
  }, [message.published])
  function setMessage(text:string,failed=false) { report({text,failed}) }
  useEffect(() => {
    let active = true
    if (!user) return
    async function load() {
      try {
        const data = await loadPlans()
        if (active) {
          setPlans(current => [...data, ...current.filter(p => p.local)])
          setState('ready')
        }
      } catch {
        if (active) setState('error')
      }
    }
    load()
    return () => {
      active = false
    }
  }, [user, attempt])
  const teams = Array.from(new Set(plans.map((p) => p.team))).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  function visibility(p: SavedPlan): Visibility {
    if (p.local) return 'local'
    if (!ready) return 'unknown'
    return publications.some((x) => x.source === p.id) ? 'published' : 'private'
  }
  // Os filtros da conta podem ocultar todas as simulações durante uma falha.
  const localOnly = state !== 'ready'
  const filtered = ordered(
    plans
      .filter(
        (p) =>
          localOnly || ((!season || String(p.season) === season) &&
          (!team || team === p.team) &&
          (!type || visibility(p) === type)),
      )
      .map((p) => summarize(p, fixtures(p.season, p.team))),
    sort,
  )
  function clearFilters() {
    setTeam('')
    setSeason('')
    setType('')
  }

  const close = () => {
    setAction(null)
    setDrafts(libraryDrafts(user))
  }
  function done(p: Scenario) {
    if (!action) return
    const { team, season } = action.plan
    const durable = !p.local || writeGuest(team, season, p.id, p)
    if (action.kind === 'new') {
      clearFilters()
      view({ ...p, team, season })
      return
    }
    setPlans((prev) => [{ ...p, team, season }, ...prev.filter((item) => item.id !== p.id)])
    if (!durable) {
      setMessage('Simulação disponível apenas nesta aba. O armazenamento do dispositivo está indisponível.')
    } else if (p.local) {
      setMessage('Simulação salva neste dispositivo.')
    } else if (action.kind === 'edit') {
      setMessage(publications.some((item) => item.source === p.id)
        ? 'Alterações salvas na sua conta. Use “Atualizar publicação” para mostrá-las aos visitantes.'
        : 'Alterações salvas na sua conta.')
    } else {
      setMessage('Cópia privada salva na sua conta.')
    }
    if (action.kind !== 'edit') clearFilters()
    close()
  }
  return (
    <section className="library pc-library">
      <div className="pc-library-heading">
        <div>
          <h1>Minhas projeções</h1>
          <p>
            {user
              ? 'Encontre o que você guardou neste navegador, o que só você vê na sua conta e o que está publicado no site.'
              : onLogin ? 'Veja suas simulações neste dispositivo ou entre para acessar as projeções da sua conta.'
              : 'Suas simulações ficam neste navegador. Para abrir em outro celular ou computador, entre com Google e guarde uma cópia na sua conta.'}
          </p>
        </div>
        <button className="primary" onClick={() => create(team)}>
          <Plus size={19} /> Criar projeção
        </button>
      </div>
      {!user && onLogin && <button className="pc-open" onClick={onLogin}>Entrar na minha conta</button>}
      {savedDraft && draftAction(savedDraft, plans) && (
        <DraftSaved resume={() => resumeDraft(savedDraft)} />
      )}
      {drafts.length > 0 && (
        <section className="draft-library">
          {drafts.map((d) => {
            const available = fixtures(d.season, d.team).filter((g) => !locked(g))
            const count = available.filter((g) => d.picks[g.key]).length
            const missing = d.originalId && !plans.some((p) => p.id === d.originalId)
            return (
              <div className="draft-entry" key={d.key}>
                <div className="draft-name">
                  <Pencil size={18} />
                  <div>
                    <strong>{d.guest && user ? 'Rascunho neste dispositivo' : 'Rascunho'} · {d.name || 'Sem nome'}</strong>
                    <small>
                      {d.team} · {d.season} ·{' '}
                      {d.duplicate ? 'Cópia' : d.originalId ? 'Edição' : 'Nova projeção'}
                    </small>
                    <small>
                      {missing && state === 'ready'
                        ? 'Projeção original indisponível.'
                        : count + ' de ' + available.length + ' palpites preenchidos'}
                    </small>
                  </div>
                </div>
                <div className="actions">
                  <progress
                    max={available.length || 1}
                    value={count}
                    aria-label="Palpites preenchidos"
                  />
                  <button disabled={!!missing} onClick={() => resumeDraft(d)}>
                    {d.guest && user ? 'Continuar neste dispositivo' : 'Continuar editando'} <ArrowRight size={15} />
                  </button>
                  <button
                    className="danger"
                    aria-label="Descartar"
                    onClick={async () => {
                      if (!await confirmAction('Descartar o rascunho “' + (d.name || d.team) + '”?', 'Descartar rascunho', true)) return
                      try {
                        removeDraft(d.key)
                        setDrafts(libraryDrafts(user))
                        setMessage('Rascunho descartado.')
                      } catch {
                        setMessage('Não foi possível descartar o rascunho.',true)
                      }
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            )
          })}
        </section>
      )}
      {user && state === 'ready' && importId && (
        <div className="pc-import">
          <button className="pc-all" onClick={() => setImportId('')}>
            Fechar importação <X size={16} />
          </button>
          <ImportPlans
            key={importId}
            initialId={importId}
            plans={plans.filter((p) => !p.local)}
            done={(p) => {
              setPlans((prev) => [p, ...prev])
              setMessage('Simulação importada. A versão local foi mantida.')
              setImportId('')
              clearFilters()
            }}
          />
        </div>
      )}
      {loadError && state === 'ready' && <LoadError retry={retryPublications}>
        Não conseguimos verificar quais projeções estão publicadas. Você ainda pode abrir suas projeções.
      </LoadError>}
      {canPublish &&
        publications
          .filter((x) => !x.source)
          .map((x) => (
            <div className="actions staff-item" key={x.version}>
              <span>
                {x.team} · {x.season} · {x.title} (publicação sem original)
              </span>
              <button disabled={!!sending} onClick={() => withdraw(x)}>
                Despublicar
              </button>
            </div>
          ))}
      {state === 'loading' && (
        <Loading>Carregando as projeções da sua conta…</Loading>
      )}
      {state === 'error' && (
        <div className="account-failure" role="alert">
          <CircleAlert size={20} aria-hidden="true" />
          <div>
            <strong>Não conseguimos carregar as projeções da sua conta.</strong>
            <div>{plans.length ? 'As simulações deste dispositivo continuam disponíveis.' : 'Confira sua conexão e tente novamente.'}</div>
          </div>
          <button onClick={() => {
            setState('loading')
            setAttempt(n => n + 1)
          }}>Tentar novamente</button>
        </div>
      )}
      {state === 'ready' && plans.length > 0 && (
        <div className="filters pc-filters">
          <select aria-label="Filtrar equipe" value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="">Todas as equipes</option>
            {teams.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Filtrar temporada"
            value={season}
            onChange={(e) => setSeason(e.target.value)}
          >
            <option value="">Todos os anos</option>
            <option>2027</option>
            <option>2026</option>
          </select>
          {user && (
            <select
              aria-label="Filtrar visibilidade"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">Todos os tipos</option>
              <option value="private">Na conta · privada</option>
              <option value="published">Publicada</option>
              <option value="local">Neste dispositivo</option>
            </select>
          )}
          <SortPlans value={sort} change={setSort} />
          {(team || season || type) && filtered.length > 0 && (
            <button className="pc-all" onClick={clearFilters}>
              Limpar filtros
            </button>
          )}
        </div>
      )}
      {message.text && (
        <p ref={confirmation} tabIndex={-1} role={message.failed ? 'alert' : 'status'}>
          {message.text}
          {message.published && <button className="view-public"
            onClick={() => message.published && viewPublic(message.published.plan, message.published.version)}>
            Ver versão pública <ArrowRight size={16}/>
          </button>}
        </p>
      )}
      {state === 'ready' && !filtered.length && (plans.length > 0 || !drafts.length) && (
        <div className="card">
          {plans.length ? (
            <>
              <p role="status">Nenhuma projeção para estes filtros.</p>
              <button className="pc-all" onClick={clearFilters}>Limpar filtros</button>
            </>
          ) : (
            <p role="status">Você ainda não criou nenhuma projeção. Use “Criar projeção” para começar.</p>
          )}
        </div>
      )}

      <div className="projection-grid">
        {filtered.map((item) => {
          const plan = item.plan
          const pub = !plan.local ? publications.find((x) => x.source === plan.id) : undefined
          const editable = fixtures(plan.season, plan.team).some((g) => !locked(g))
          return (
            <ProjectionCard
              key={plan.id}
              item={item}
              team={plan.team}
              year={plan.season}
              visibility={visibility(plan)}
              sync={pub ? syncLabel(plan,snapshots[pub.version]) : undefined}
              open={() => view(plan)}
              returnKey={plan.id}
              actions={
                <PlanActions plan={plan}>
                  <button onClick={() => setAction({ kind: 'edit', plan })}>
                    <Pencil size={17} />
                    Editar
                  </button>
                  {editable && (
                    <button onClick={() => setAction({ kind: 'duplicate', plan })}>
                      <Copy size={17} />
                      Duplicar
                    </button>
                  )}
                  {user && state === 'ready' && plan.local && editable && (
                    <button
                      onClick={() => {
                        setImportId(plan.id)
                        requestAnimationFrame(() =>
                          document.querySelector('.pc-import')?.scrollIntoView({ block: 'center' }),
                        )
                      }}
                    >
                      <Import size={17} />
                      Importar para minha conta
                    </button>
                  )}
                  {canPublish && ready && !plan.local && (
                    <>
                      {pub && (
                        <small>
                          {pub.pinned ? '★ Principal fixada' : 'Pública'} · {pub.title}
                        </small>
                      )}
                      <button disabled={!!sending} onClick={() => setPreview(plan)}>
                        <Globe size={17} />
                        {pub ? 'Atualizar publicação' : 'Publicar'}
                      </button>
                      {pub && (
                        <>
                          <button onClick={() => viewPublic(plan, pub.version)}>
                            <ArrowRight size={17}/> Ver versão pública
                          </button>
                          <PublicForm key={pub.version} version={pub.version} />
                          <button disabled={!!sending} onClick={() => withdraw(pub)}>
                            <GlobeLock size={17} />
                            Despublicar
                          </button>
                        </>
                      )}
                    </>
                  )}
                  <button className="danger" onClick={() => setAction({ kind: 'delete', plan })}>
                    <Trash2 size={17} />
                    Excluir
                  </button>
                </PlanActions>
              }
            />
          )
        })}
      </div>
      <Transfer owner={user} clubs={transferClubs} />
      {preview && <PublishPreview plan={preview} updating={publications.some(p=>p.source===preview.id)}
        busy={!!sending} close={()=>setPreview(undefined)} submit={()=>publish(preview)}/>}
      {action &&
        (action.kind === 'delete' ? (
          <ConfirmDelete
            plan={action.plan}
            close={close}
            remove={async () => {
              const p = action.plan
              if (!p.local) await deletePlan(p)
              else writeGuest(p.team, p.season, p.id)
              setPublications((prev) =>
                prev.map((x) => (x.source === p.id ? { ...x, source: null } : x)),
              )
              setPlans((prev) => prev.filter((item) => item.id !== p.id))
              if (!plans.some((item) => item.id !== p.id && item.team === team)) setTeam('')
              setMessage('Projeção excluída.')
              close()
            }}
          />
        ) : (
          <Editor
            onHome={onHome}
            original={action.kind === 'new' ? undefined : action.plan}
            resume={action.resume}
            onDraftSaved={onDraftSaved}
            duplicate={action.kind === 'duplicate'}
            initialName={action.kind === 'duplicate' ? copyName(action.plan, plans) : action.plan.name}
            year={action.plan.season}
            team={action.plan.team}
            games={fixtures(action.plan.season, action.plan.team)}
            user={action.resume?.guest || action.plan.local ? '' : user}
            draftOwner={action.resume?.guest ? '' : user}
            close={close}
            done={done}
          />
        ))}
    </section>
  )
}

const transferClubs=Object.fromEntries(Object.entries(transferSeasons).map(([y,gs])=>[y,[...new Set(gs.map(g=>g.home))]]))
