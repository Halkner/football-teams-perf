import ProjectionStatus from './ProjectionStatus'
import PlanOptions from './PlanOptions'
import PlanSelect from './PlanSelect'
import { baseUrl } from './platform'
import { confirmAction } from './confirmAction'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { draftId, readDraft, removeDraft, type Draft } from './drafts'
import {
  ArrowLeft,
  ArrowDown,
  ArrowRight,
  Bookmark,
  ChartNoAxesCombined,
  ChevronDown,
  House,
  LockKeyhole,
  Pencil,
  Plane,
  Undo2,
  WandSparkles,
  X,
} from 'lucide-react'
import { createPortal } from 'react-dom'
import type { CSSProperties, ReactNode } from 'react'
import { useClubPlans } from './useClubPlans'
import './editor.css'
import { persistPlan } from './planWrites'
import {
  badges,
  colors,
  fixtures,
  seasons,
  type Year,
  type Result,
  outcomes,
  locked,
  points,
  type Match,
  type Picks,
  type Scenario,
} from './season'

type Props = {
  team: string
  year: Year
  games: Match[]
  user: string
  draftOwner?: string
  sources?: Scenario[]
  warning?: string
  base?: string
  original?: Scenario
  duplicate?: boolean
  initialName?: string
  resume?: Draft
  onDraftSaved?: (key: string) => void
  onHome: () => void
  close: () => void
  done: (plan: Scenario, source: string, club: string) => void
}
type Filter = 'all' | 'first' | 'second' | 'missing'
const filters = { all: 'Todos', first: 'Turno', second: 'Returno', missing: 'Pendentes' } as const
const results: Result[] = ['V', 'E', 'D']
const venues = { all: 'Todos', CASA: 'Em casa', FORA: 'Fora' } as const

export default function Editor(props: Props) {
  const [club, setClub] = useState(props.team)
  const switched = club !== props.team
  const alternate = useClubPlans(switched ? club : '', props.year, props.user)
  return createPortal(
    <Workspace
      {...props}
      key={club}
      team={club}
      games={switched ? fixtures(props.year, club) : props.games}
      sources={switched ? alternate?.plans : props.sources}
      base={switched ? '' : props.base}
      warning={switched ? alternate?.warning : props.warning}
      onClub={!props.original && !props.resume ? setClub : undefined}
    />,
    document.body,
  )
}

function Sheet({
  title,
  children,
  close,
  busy = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="ed-pop"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="ed-space">
        <h2>{title}</h2>
        <button disabled={busy} onClick={close} aria-label="Fechar janela">
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

function Workspace({
  onClub,
  warning,
  team,
  year,
  games,
  user,
  draftOwner = user,
  sources = [],
  base = '',
  resume,
  onDraftSaved,
  onHome,
  close,
  done,
  original,
  duplicate,
  initialName,
}: Props & { onClub?: (team: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const title = duplicate ? 'Duplicar projeção' : original ? 'Editar projeção' : 'Nova projeção'
  const editing = original && !duplicate
  const signedIn = !!user
  const draftKey = draftId(draftOwner, year, team, original?.id, duplicate)
  const [ordered] = useState(() => [...games].sort((a, b) => a.round - b.round))
  const [available] = useState(() => ordered.filter((g) => !locked(g)))
  const editable = new Set(available.map((g) => g.key))
  function fromSource(source?: Pick<Scenario, 'picks'>): Picks {
    return Object.fromEntries(
      available.filter((g) => source?.picks[g.key]).map((g) => [g.key, source!.picks[g.key]]),
    )
  }
  function restored(data: Draft): Picks {
    return { ...(editing ? original.picks : {}), ...fromSource(data) }
  }
  const [draft, setDraft] = useState(() => (resume ? null : readDraft(draftKey)))
  const [source, setSource] = useState(resume?.source ?? base)
  const [name, setName] = useState(resume?.name ?? initialName ?? original?.name ?? '')
  const [picks, setPicks] = useState<Picks>(() =>
    resume
      ? restored(resume)
      : editing
        ? original.picks
        : fromSource(original ?? sources.find((p) => p.id === base)),
  )
  const [filter, setFilter] = useState<Filter>('all')
  const [undoStack, setUndoStack] = useState<{ source: string; picks: Picks }[]>([])
  const [panel, setPanel] = useState<'batch' | 'clear' | 'review' | null>(null)
  const [venue, setVenue] = useState<keyof typeof venues>('all')
  const [result, setResult] = useState<Result>('V')
  const [marked, setMarked] = useState('')
  const [toast, setToast] = useState('')
  const nameInput = useRef<HTMLInputElement>(null)
  const sticky = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const timer = useRef<number>(undefined)
  function notify(message: string) {
    clearTimeout(timer.current)
    setToast(message)
    timer.current = window.setTimeout(() => setToast(''), 2600)
  }
  function record(next: Picks, nextSource = source) {
    setUndoStack((stack) => [...stack.slice(-99), { source, picks }])
    setPicks(next)
    setSource(nextSource)
    setMarked('')
    setError('')
    setDirty(true)
  }
  function undo() {
    const last = undoStack.at(-1)
    if (!last) return
    setPicks(last.picks)
    setSource(last.source)
    setUndoStack(undoStack.slice(0, -1))
    setMarked('')
    setError('')
    notify('Última alteração desfeita.')
  }
  const pending = available.filter((g) => !picks[g.key])
  const batch = pending.filter((g) => venue === 'all' || venue === g.venue)
  const visible = ordered.filter((g) =>
    filter === 'missing'
      ? editable.has(g.key) && !picks[g.key]
      : filter === 'first'
        ? g.round <= 19
        : filter === 'second'
          ? g.round > 19
          : true,
  )
  function applyBatch() {
    if (batch.some((g) => locked(g))) {
      setPanel(null)
      notify('Uma partida começou. Salve um rascunho e reabra o editor.')
      return
    }
    record({ ...picks, ...Object.fromEntries(batch.map((g) => [g.key, result])) })
    setPanel(null)
    notify(batch.length === 1 ? '1 palpite preenchido.' : batch.length + ' palpites preenchidos.')
  }
  function clear() {
    record(Object.fromEntries(Object.entries(picks).filter(([key]) => !editable.has(key))))
    setPanel(null)
    changeFilter('all')
    notify('Palpites removidos. Você pode desfazer.')
  }
  function changeFilter(next: Filter) {
    setFilter(next)
    setMarked('')
    const container = ref.current
    const section = sticky.current?.parentElement
    if (container && section && section.getBoundingClientRect().top <= 0) {
      container.scrollTo({ top: container.scrollTop + section.getBoundingClientRect().top })
    }
  }
  function advance() {
    if (!pending.length) {
      if (!name.trim()) {
        nameInput.current?.focus()
        ref.current?.scrollTo({ top: 0 })
        notify('Dê um nome à projeção para continuar.')
        return
      }
      setError('')
      setPanel('review')
      return
    }
    setToast('')
    const inView = pending.filter((g) => visible.includes(g))
    const pool = inView.length ? inView : pending
    if (!inView.length) setFilter('all')
    const next = pool[(pool.findIndex((g) => g.key === marked) + 1) % pool.length]
    setMarked(next.key)
    requestAnimationFrame(() => {
      const row = list.current?.querySelector<HTMLElement>('[data-round="' + next.round + '"]')
      if (!row || !ref.current) return
      const header = sticky.current
      const offset = header && getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0
      row.querySelector('button')?.focus({ preventScroll: true })
      ref.current.scrollTo({
        top:
          ref.current.scrollTop +
          row.getBoundingClientRect().top -
          offset - 12,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    })
  }
  function pick(game: Match, value: Result) {
    if (locked(game)) {
      notify('Esta partida está bloqueada. Salve um rascunho e reabra o editor.')
      return
    }
    const next = { ...picks }
    if (next[game.key] === value) delete next[game.key]
    else next[game.key] = value
    record(next)
    if (filter === 'missing') {
      const index = visible.indexOf(game)
      requestAnimationFrame(() => {
        const items = list.current?.querySelectorAll<HTMLElement>('[data-round]')
        const next =
          items?.[Math.min(index, items.length - 1)]?.querySelector('button') ??
          list.current?.querySelector('button')
        next?.focus({ preventScroll: true })
      })
    }
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [initialRecovery, setInitialRecovery] = useState(() => {
    try {
      return sessionStorage.getItem(draftKey + ':recovery')
    } catch {
      return null
    }
  })
  useEffect(() => {
    const root = ref.current!
    root.showModal()
    return () => {
      clearTimeout(timer.current)
      root.close()
    }
  }, [])
  // O histórico pode desmontar o editor. Salvar um ponto de recuperação
  // separado do rascunho que a pessoa escolheu guardar.
  useEffect(() => {
    if (!dirty) return
    try {
      sessionStorage.setItem(draftKey + ':recovery', JSON.stringify({ name, picks, source }))
    } catch {
      /* a opção de salvar rascunho continua disponível */
    }
  }, [dirty, draftKey, name, picks, source])
  // O editor ocupa uma entrada temporária. Voltar fecha primeiro o painel
  // ou o editor, sem desmontar a página que o abriu.
  const pendingExit = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (!dirty && !busy) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, busy])
  function finish(exit: () => void) {
    if (pendingExit.current) return
    pendingExit.current = exit
    history.back()
  }
  async function leave(navigate = close) {
    if (busy) return
    if (dirty && !await confirmAction('Sair sem salvar descarta as últimas alterações. Para continuar depois, cancele e salve um rascunho em Minhas projeções.', 'Sair sem salvar', true))
      return
    if (dirty) {
      try {
        if (initialRecovery) {
          sessionStorage.setItem(draftKey + ':recovery', initialRecovery)
        } else sessionStorage.removeItem(draftKey + ':recovery')
      } catch {
        /* sem armazenamento */
      }
    }
    finish(navigate)
  }
  async function saveDraft() {
    try {
      if (draft && !await confirmAction('Substituir o rascunho anterior?')) return
      localStorage.setItem(draftKey, JSON.stringify({ name, picks, source }))
      sessionStorage.removeItem(draftKey + ':recovery')
      onDraftSaved?.(draftKey)
      finish(close)
    } catch {
      setError('Não foi possível salvar o rascunho neste navegador.')
    }
  }
  async function restore() {
    if (!draft || (dirty && !await confirmAction('Substituir as alterações pelo rascunho?'))) return
    setUndoStack([])
    setMarked('')
    setName(draft.name)
    setSource(draft.source)
    setPicks(restored(draft))
    setDraft(null)
  }
  async function choose(id: string) {
    if (dirty && !await confirmAction('Substituir os palpites atuais pelos do cenário escolhido?')) return
    record(fromSource(sources.find((p) => p.id === id)), id)
  }
  const count = available.filter((g) => picks[g.key]).length
  const total = games.reduce((sum, g) => {
    const result = picks[g.key] ?? g.result
    return sum + (result ? points[result] : 0)
  }, 0)
  async function submit() {
    if (busy || pending.length || !name.trim()) return
    if (draft && !await confirmAction('Salvar este cenário e descartar o rascunho anterior?')) return
    if (available.some((g) => locked(g)))
      return setError('Uma partida começou. Volte aos palpites, salve um rascunho e reabra o editor.')
    setBusy(true)
    try {
      const trimmed = name.trim()
      const stored = signedIn
        ? await persistPlan(team, year, trimmed, picks, editing ? original : undefined)
        : null
      const id = stored?.id ?? (editing ? original.id : crypto.randomUUID())
      try {
        removeDraft(draftKey)
      } catch {
        /* Navegador sem armazenamento. */
      }
      const now = new Date().toISOString()
      finish(() => done(
        {
          id,
          name: trimmed,
          picks,
          local: !signedIn,
          createdAt: stored ? stored.createdAt : editing ? original.createdAt : now,
          updatedAt: stored ? stored.updatedAt : editing ? now : undefined,
        },
        source,
        team,
      ))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar.')
      setBusy(false)
    }
  }
  const stats = { V: 0, E: 0, D: 0 }
  for (const g of ordered) {
    const value = picks[g.key] ?? g.result
    if (value) stats[value]++
  }
  const [clubs] = useState(() =>
    [
      ...new Set([team, ...seasons[year].filter((g) => !locked(g)).flatMap((g) => [g.home, g.away])]),
    ].sort((a, b) => a.localeCompare(b, 'pt-BR')),
  )
  const score = (
    <div className="ed-score">
      <b>{total}</b>
      <span>PTS</span>
    </div>
  )
  const numbers = (
    <div className="ed-stat">
      {results.map((r) => (
        <div key={r}>
          <b className={'ed-' + r.toLowerCase()}>{stats[r]}</b>
          <span>{outcomes[r]}s</span>
        </div>
      ))}
    </div>
  )
  const progress = (
    <div
      className="ed-track"
      role="progressbar"
      aria-label="Palpites preenchidos"
      aria-valuenow={count}
      aria-valuemin={0}
      aria-valuemax={available.length || 1}
    >
      <div style={{ width: (available.length ? (100 * count) / available.length : 100) + '%' }} />
    </div>
  )
  const next = (
    <button
      className="ed-primary ed-next"
      disabled={busy || (!editing && !available.length)}
      onClick={advance}
    >
      {pending.length ? (
        <>
          Próximo pendente <ArrowDown size={17} />
        </>
      ) : (
        <>
          Revisar projeção <ArrowRight size={17} />
        </>
      )}
    </button>
  )
  const saveLocal = (
    <button
      className="ed-ghost ed-save"
      aria-label="Salvar rascunho neste dispositivo"
      disabled={busy || (!dirty && !source)}
      onClick={saveDraft}
    >
      <Bookmark size={17} />
      <span className="ed-desktop">Salvar rascunho</span>
      <span className="ed-mobile">Rascunho</span>
    </button>
  )
  const submitLabel = editing
    ? 'Salvar alterações'
    : duplicate
      ? 'Criar cópia'
      : signedIn
        ? 'Salvar projeção'
        : 'Salvar e ver simulação'
  const closePanel = () => {
    setPanel(null)
    setError('')
  }
  const browserBack = useEffectEvent(() => {
    if (busy) return
    const confirmation = document.querySelector<HTMLDialogElement>('dialog.decision[open]')
    if (confirmation) confirmation.close()
    else if (panel) closePanel()
    else void leave()
  })
  useLayoutEffect(() => {
    function markEditor() {
      history.pushState({ ...history.state, editor: true }, '', location.href)
    }
    if (!history.state?.editor) markEditor()
    function back(event: PopStateEvent) {
      event.stopImmediatePropagation()
      const exit = pendingExit.current
      if (exit) {
        pendingExit.current = null
        exit()
      } else {
        markEditor()
        browserBack()
      }
    }
    window.addEventListener('popstate', back, true)
    return () => window.removeEventListener('popstate', back, true)
  }, [])
  return (
    <dialog
      ref={ref}
      className="editor"
      aria-label={title}
      style={{ '--club-color': colors[team] ?? '#839aba' } as CSSProperties}
      onCancel={(e) => {
        e.preventDefault()
        if (!panel) leave()
      }}
    >
      <div className="ed-top">
        <div className="ed-nav ed-wrap">
          <button
            type="button"
            className="ed-brand"
            aria-label="Projeta FC — Página inicial"
            disabled={busy}
            onClick={() => leave(onHome)}
          >
            <img src={baseUrl + 'projeta.svg'} alt="" />
            Projeta FC
          </button>
          <span className="ed-page">{title}</span>
          <button className="ed-reset" onClick={() => leave()} disabled={busy} aria-label="Voltar">
            <ArrowLeft size={17} />
            Voltar
          </button>
        </div>
      </div>
      <div className="ed-wrap">
        <section className="ed-banner">
          <div className="ed-club">
            <img src={badges[team]} alt="" />
            <div>
              <p>Brasileirão Série A &nbsp; / &nbsp; {year}</p>
              <div className="ed-squad">
                <h1>{team}</h1>
                {onClub && (
                  <>
                    <ChevronDown size={18} />
                    <select
                      aria-label="Equipe da projeção"
                      value={team}
                      onChange={async (e) => {
                        const nextTeam = e.target.value
                        if (dirty && !await confirmAction('Trocar de equipe e descartar as alterações não salvas?'))
                          return
                        onClub(nextTeam)
                      }}
                    >
                      {clubs.map((c) => (
                        <option
                          key={c}
                          style={{ '--crest': 'url("' + badges[c] + '")' } as CSSProperties}
                        >
                          {c}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            </div>
          </div>
          <label className={original || resume ? 'ed-name-only' : ''}>
            <span className="ed-name-title">Nome da projeção <small>Obrigatório para concluir</small></span>
            <span className="ed-field">
              <input
                ref={nameInput}
                aria-label="Nome da projeção"
                required
                placeholder="Ex. Otimista"
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setDirty(true)
                }}
              />
              <Pencil size={16} />
            </span>
          </label>
          {!original && !resume && (
            <label>
              Começar com
              <span className="ed-field ed-source">
                <PlanSelect label="Começar com" value={source} plan={sources.find((p) => p.id === source)} games={games}
                  fallback={source ? 'Base do rascunho' : 'Do zero'} onChange={(e) => choose(e.target.value)}>
                  <option value="">Do zero</option>
                  {source && !sources.some((p) => p.id === source) && (
                    <option value={source}>Base do rascunho</option>
                  )}
                  <PlanOptions plans={sources} games={games} />
                </PlanSelect>
              </span>
            </label>
          )}
        </section>
        {warning && (
          <p role="alert" className="ed-message">
            {warning}
          </p>
        )}
        {draft && (
          <div className="ed-draft-alert">
            <span>Rascunho neste dispositivo · {draft.name || 'Sem nome'}</span>
            <button className="ed-btn" onClick={restore}>
              Retomar
            </button>
            <button
              className="ed-ghost"
              onClick={async () => {
                if (!await confirmAction('Descartar este rascunho?', 'Descartar', true)) return
                try {
                  removeDraft(draftKey)
                  setInitialRecovery(null)
                  setDraft(null)
                } catch {
                  notify('Não foi possível remover o rascunho.')
                }
              }}
            >
              Descartar
            </button>
          </div>
        )}
        {games.length > available.length && (
          <p className="ed-note">
            Jogos bloqueados mantêm os palpites originais ou o resultado real. O progresso considera só
            os jogos disponíveis.
          </p>
        )}
        <div className="ed-layout">
          <aside>
            <div className="ed-card">
              <div className="ed-sumtop">
                <h2>Resumo da projeção</h2>
                <ChartNoAxesCombined size={19} />
              </div>
              <div className="ed-score">
                <b>{total}</b>
                <span>PTS</span>
                <small>{pending.length ? 'Pontuação parcial' : 'Pontuação final'}</small>
              </div>
              {numbers}
              <div className="ed-prog">
                <div className="ed-space">
                  <span>Palpites preenchidos</span>
                  <b>
                    {count} / {available.length}
                  </b>
                </div>
                {progress}
                <p>
                  {!available.length
                    ? 'Nenhum jogo disponível.'
                    : !pending.length
                      ? 'Todos os palpites preenchidos.'
                      : pending.length === 1
                        ? 'Falta apenas um palpite.'
                        : 'Faltam ' + pending.length + ' palpites para concluir.'}
                </p>
              </div>
              <div className="ed-actions">
                {next}
                {saveLocal}
              </div>
            </div>
            <p className="ed-note">
              {signedIn
                ? 'O rascunho fica neste dispositivo. A projeção concluída é salva na sua conta.'
                : 'Simulação local. Depois, você pode importar em Minhas projeções.'}
            </p>
          </aside>
          <section className="ed-matches">
            <div className="ed-sticky" ref={sticky}>
              <div className="ed-head">
                <h2>
                  Palpites<span className="ed-extra"> por jogo</span>
                </h2>
                <div className="ed-tools">
                  <button
                    className="ed-ghost"
                    aria-label="Desfazer última alteração"
                    disabled={!undoStack.length}
                    onClick={undo}
                  >
                    <Undo2 size={17} />
                    <span className="ed-undo-label">Desfazer</span>
                  </button>
                  <button
                    className="ed-btn"
                    aria-label="Preencher em lote"
                    disabled={!available.length}
                    onClick={() => {
                      setVenue('all')
                      setResult('V')
                      setPanel('batch')
                    }}
                  >
                    <WandSparkles size={17} />
                    <span>Preencher em lote</span>
                  </button>
                </div>
              </div>
              <div className="ed-mobile ed-mini">
                {score}
                <div className="ed-stats">
                  {results.map((r) => (
                    <span key={r} className={'ed-' + r.toLowerCase()}>
                      {stats[r]} {r}
                    </span>
                  ))}
                </div>
                <div className="ed-progress-mini">
                  {count} / {available.length} palpites{progress}
                </div>
              </div>
              <div className="ed-bar">
                <div className="ed-tabs" role="group" aria-label="Filtrar jogos">
                  {(Object.keys(filters) as Filter[]).map((k) => (
                    <button
                      key={k}
                      data-filter={k}
                      aria-pressed={filter === k}
                      onClick={() => changeFilter(k)}
                    >
                      {filters[k]}
                      {k === 'missing' && <b>{pending.length}</b>}
                    </button>
                  ))}
                </div>
                <div className="ed-legend">
                  {results.map((r) => (
                    <span key={r}>
                      <b className={'ed-' + r.toLowerCase()}>{r}</b>
                      {outcomes[r]}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="ed-table">
              <div className="ed-game ed-colhead">
                <span>Rodada</span>
                <span>Adversário</span>
                <span>Mando</span>
                <span>Seu palpite</span>
              </div>
              <div ref={list} className="ed-choices">
                {visible.map((g) => {
                  const isOpen = editable.has(g.key)
                  const venueLabel = g.venue === 'CASA' ? 'Em casa' : 'Fora'
                  const round = 'R' + String(g.round).padStart(2, '0')
                  const actual = picks[g.key] ?? g.result
                  return (
                    <div
                      key={g.key}
                      className={
                        'ed-game' + (marked === g.key ? ' ed-mark' : '') + (isOpen ? '' : ' ed-locked')
                      }
                      data-round={g.round}
                    >
                      <span className="ed-round">{round}</span>
                      <div className="ed-opp">
                        <img src={badges[g.opponent]} alt="" />
                        <div>
                          {g.opponent}
                          <small className="ed-mobile">
                            {round} · {venueLabel}
                          </small>
                        </div>
                      </div>
                      <div className="ed-venue">
                        {g.venue === 'CASA' ? <House size={15} /> : <Plane size={15} />}
                        {venueLabel}
                      </div>
                      {isOpen ? (
                        <div className="ed-chips">
                          {results.map((r) => (
                            <button
                              key={r}
                              data-r={r}
                              title={outcomes[r]}
                              aria-label={round + ' ' + g.label + ' ' + outcomes[r]}
                              aria-pressed={picks[g.key] === r}
                              onClick={() => pick(g, r)}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="ed-actual">
                          <LockKeyhole size={14} />
                          {actual
                            ? (picks[g.key] ? 'Palpite' : 'Real') + ' · ' + outcomes[actual]
                            : 'Bloqueado'}
                        </div>
                      )}
                    </div>
                  )
                })}
                {!visible.length && (
                  <div className="ed-empty">
                    Nenhum jogo pendente.
                    <button className="ed-ghost" onClick={() => changeFilter('all')}>
                      Mostrar todos
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
      <div className="ed-foot ed-mobile">
        {saveLocal}
        {next}
      </div>
      <div className="ed-toast" role="status">
        {toast || (!panel && error) || ''}
      </div>
      {panel === 'batch' && (
        <Sheet title="Preencher em lote" close={closePanel}>
          <p>Escolha o mando e o resultado para preencher só os jogos sem palpite.
            Vale para os dois turnos, mesmo com filtros ativos. Você pode desfazer em um toque.</p>
          <strong>Mando</strong>
          <div className="ed-pick">
            {(Object.keys(venues) as (keyof typeof venues)[]).map((v) => (
              <button key={v} aria-pressed={v === venue} onClick={() => setVenue(v)}>
                {venues[v]}
              </button>
            ))}
          </div>
          <strong>Resultado</strong>
          <div className="ed-pick">
            {results.map((r) => (
              <button key={r} aria-pressed={r === result} onClick={() => setResult(r)}>
                {outcomes[r]}
              </button>
            ))}
          </div>
          <button className="ed-primary" disabled={!batch.length} onClick={applyBatch}>
            {batch.length
              ? 'Preencher ' +
                batch.length +
                (batch.length === 1 ? ' jogo pendente' : ' jogos pendentes')
              : 'Nenhum jogo pendente'}
          </button>
          <button className="ed-warn" disabled={!count} onClick={() => setPanel('clear')}>
            Limpar todos os palpites
          </button>
        </Sheet>
      )}
      {panel === 'clear' && (
        <Sheet title="Limpar palpites" close={closePanel}>
          <p>
            Remover os palpites dos dois turnos? Jogos bloqueados serão preservados. Você pode desfazer
            essa ação.
          </p>
          <button className="ed-primary" onClick={clear}>
            Limpar todos
          </button>
          <button className="ed-ghost" onClick={closePanel}>
            Cancelar
          </button>
        </Sheet>
      )}
      {panel === 'review' && (
        <Sheet title="Revisar projeção" close={closePanel} busy={busy}>
          <div className="ed-save-destination">
            <strong>{name.trim()}</strong>
            <ProjectionStatus visibility={signedIn ? 'private' : 'local'} />
          </div>
          <div className="ed-card">
            <div className="ed-sumtop">
              <h2>{team}</h2>
              <span>{year}</span>
            </div>
            {score}
            {numbers}
          </div>
          <p>
            {signedIn
              ? 'Só você pode ver o que salvar na sua conta. Se já publicou essa projeção, os visitantes continuam vendo a versão anterior.'
              : 'Sua simulação fica neste navegador. Para abri-la em outro celular ou computador, entre com Google e copie a simulação para sua conta em Minhas projeções.'}
          </p>
          {error && (
            <div role="alert" className="ed-message">
              {error}
            </div>
          )}
          <button className="ed-primary" disabled={busy} onClick={submit}>
            {busy ? 'Salvando…' : submitLabel}
          </button>
          <button className="ed-ghost" disabled={busy} onClick={closePanel}>
            Voltar aos palpites
          </button>
        </Sheet>
      )}
    </dialog>
  )
}
