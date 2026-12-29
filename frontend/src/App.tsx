import { supabase } from './supabase'
import SiteFooter from './SiteFooter'
import NavigationBar from './NavigationBar'
import { AdminAccessNotice, DraftSaved, Loading, LoadingCards, LoadError, Offline, PageNotice } from './Feedback'
import Badge from './Badge'
import { Favorite, CreatorPage } from './CreatorPage'
import Ranking, { SeasonSummary } from './Ranking'
import { restoreReturnPoint, saveReturnPoint } from './navigation'
import { address, readRoute } from './routes'
import ProjectionGrid from './ProjectionGrid'
import Share from './Share'
import ImportPlans from './ImportPlans'
import { colors, outcomes, points, type Match } from './season'
import PlanOptions from './PlanOptions'
import PlanSelect from './PlanSelect'
import Admin from './Admin'
import { publicScenario, published, useCatalog, useStaff } from './publications'
import { useState, useCallback, useEffect, useMemo, type CSSProperties } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronDown, Plus } from 'lucide-react'
import Account from './Account'
import Calendar from './Calendar'
import Chart from './Chart'
import Editor from './Editor'
import MyPlans from './MyPlans'
import { copyName, deviceStorage, loadPlans, guestPlans, writeGuest } from './plans'
import {
  badges,
  calendarUpdates,
  fixtures,
  historical,
  locked,
  sectionKey,
  standings,
  type Scenario,
  type Year,
} from './season'
import last from '../data/last.json'
import current from '../data/2027/calendar.json'

function Forecast({ games, plan }: { games: Match[]; plan: Scenario }) {
  const parts: [string, Match[]][] = [
    ['Em casa', games.filter((g) => g.venue === 'CASA')],
    ['Fora', games.filter((g) => g.venue === 'FORA')],
    ['Turno', games.filter((g) => g.round <= 19)],
    ['Returno', games.filter((g) => g.round > 19)],
  ]
  return (
    <section className="card forecast">
      <h2>Raio-X da projeção</h2>
      {parts.map(([name, subset]) => {
        const total = subset.reduce((sum, g) => sum + (points[plan.picks[g.key]] ?? 0), 0)
        const max = subset.length * 3
        return (
          <div className="row" key={name}>
            <span>{name}</span>
            <b>
              {total} de {max} pts
            </b>
            <span className="gold">
              {(max ? total / max : 0).toLocaleString('pt-BR', {
                style: 'percent',
                maximumFractionDigits: 1,
              })}
            </span>
          </div>
        )
      })}
    </section>
  )
}

function Dashboard({
  library,
  onHome,
  openClub,
  viewer,
  extras,
  seasonSummary,
  catalog,
  year,
  team,
  user,
  history,
  initialId,
  createNow,
  draftSaved,
  resumeSavedDraft,
  hasSavedDraft,
  onSaveToAccount,
}: {
  year: Year
  team: string
  user: string
  onHome: () => void
  library: () => void
  openClub: (club: string, id: string) => void
  viewer: string
  extras: (plan?: Scenario) => React.ReactNode
  catalog: ReturnType<typeof useCatalog>
  history: () => void
  seasonSummary: React.ReactNode
  initialId: string
  createNow: boolean
  draftSaved: (key: string) => void
  resumeSavedDraft: () => void
  hasSavedDraft: boolean
  onSaveToAccount?: (planId: string) => void
}) {
  const games = useMemo(() => fixtures(year, team), [year, team])
  const archive = useMemo(() => historical(team, year, games), [team, year, games])
  const [personal, setPersonal] = useState<Scenario[]>(() => {
    if (user && !initialId.startsWith('device:')) return []
    try {
      return guestPlans(team, year)
        .filter((p) => !user || 'device:' + p.id === initialId)
        .map((p) => ({ ...p, local: true, id: user ? 'device:' + p.id : p.id }))
    } catch {
      return []
    }
  })
  const [shared, setShared] = useState<Scenario[]>([])
  const selectionKey = ['projeta', 'selected', user || 'guest', year, team].join(':')
  const [selected, setSelected] = useState(initialId)
  function choosePlan(id: string) {
    const projectionContext = publicContext(id, team, year)
    const url = address(0, team, year, id)
    if (!selected && id && !fromLibrary) {
      saveReturnPoint()
      window.history.pushState({ fromGrid: true, detail: id, projectionContext }, '', url)
    } else {
      window.history.replaceState({ ...window.history.state, detail: id, projectionContext }, '', url)
    }
    setSelected(id)
    window.scrollTo(0, 0)
    document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true })
  }
  const [durable, setDurable] = useState(deviceStorage)
  useEffect(() => {
    try {
      sessionStorage.setItem('projeta:location', JSON.stringify({ team, year }))
    } catch {
      /* seleção temporária */
    }
  }, [team, year])
  const [editing, setEditing] = useState(createNow)
  const [action, setAction] = useState<'edit' | 'duplicate'>()
  const [feedback, setFeedback] = useState('')
  const [fromLibrary, setFromLibrary] = useState(createNow)
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading')
  const [problems, setProblems] = useState({ public: false, personal: false })
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    Promise.allSettled([published(team, year), user ? loadPlans(team, year) : Promise.resolve([])]).then(
      ([pub, privatePlans]) => {
        if (!active) return
        if (pub.status === 'fulfilled') setShared(pub.value.map(publicScenario))
        if (user && privatePlans.status === 'fulfilled')
          setPersonal((prev) => [
            ...privatePlans.value,
            ...prev.filter((p) => !privatePlans.value.some((d) => d.id === p.id)),
          ])
        const failures = { public: pub.status === 'rejected', personal: privatePlans.status === 'rejected' }
        setProblems(failures)
        setState(failures.public || failures.personal ? 'error' : 'ready')
      },
    )
    return () => {
      active = false
    }
  }, [team, year, user, attempt])
  const plans = [...shared, ...personal, ...(archive ? [archive] : [])]
  const plan = plans.find((p) => p.id === selected)
  const key = plan ? sectionKey(plan) : ''
  const original = action && plan ? { ...plan, team, season: year,
    id: plan.local ? plan.id.replace(/^device:/, '') : plan.id } : undefined
  const duplicate = action === 'duplicate'
  const libraryOrigin = window.history.state?.libraryOrigin === (user || 'guest')
  const played = games.some((g) => g.score)
  const unavailable = state !== 'loading' && !problems.public && selected.startsWith('public:') && !plan
  const showEmpty = !plan && !plans.length && !unavailable && state === 'ready'
  const showCreate = !plan && !showEmpty && !unavailable && (state !== 'loading' || plans.length > 0)
  const loadingText = selected.startsWith('public:') ? 'Carregando publicação…' : 'Carregando projeções de ' + team + '…'
  const [base, setBase] = useState('')
  const [comparison, setComparison] = useState('')
  const create = games.some((g) => !locked(g))
    ? () => {
        setAction(undefined)
        setBase('')
        setEditing(true)
      }
    : undefined
  const from = window.history.state?.returnPage
  function backToProjections() {
    if (libraryOrigin || window.history.state?.fromGrid || ['criador','calendário','classificação'].includes(from)) {
      window.history.back()
    } else {
      setFeedback('')
      choosePlan('')
    }
  }
  const backLabel = libraryOrigin ? 'Voltar a Minhas projeções' : from === 'criador' ? 'Voltar ao criador' :
    from === 'calendário' ? 'Voltar ao calendário' : from === 'classificação' ? 'Voltar à classificação' : 'Voltar às projeções'
  const backButton = <button className="back-grid" onClick={backToProjections}>
    <ArrowLeft size={17} aria-hidden="true" /> {backLabel}
  </button>
  return (
    <>
      {!(selected === 'archive' && archive) && seasonSummary}
      <div className={plan ? "controls detail-controls" : "controls"}>
        {plan && plans.length > 1 && (
          <PlanSelect label="Projeção" value={plan.id} plan={plan} games={games}
            onChange={(e) => {
              setFeedback('')
              choosePlan(e.target.value)
            }}>
            <PlanOptions plans={plans} games={games} />
          </PlanSelect>
        )}
        {create && showCreate && (
          <button className="primary" data-return-focus="create" onClick={create}>
            <Plus size={18} /> Criar projeção
          </button>
        )}
      </div>
      {from && !plan && !selected && backButton}
      <div className={plan ? "intro detail-intro" : "intro"}>
        {plan ? (
          backButton
        ) : create ? (
          <span className="pc-intro">
            <strong>Quantos pontos seu time vai fazer?</strong> Simule{' '}
            {played ? 'os jogos restantes' : 'as ' + games.length + ' rodadas'}
            {!user && ' sem login'} e acompanhe seus palpites durante a temporada.
          </span>
        ) : played && !games.every(g => g.score) ? (
          <span>Temporada em andamento · Desempenho real de {team} em {year}</span>
        ) : null}
      </div>
      {hasSavedDraft && <DraftSaved resume={resumeSavedDraft} />}
      {feedback && (
        <p className="dashboard-message mint" role="status" tabIndex={-1}>
          {feedback}
        </p>
      )}
      {user && state === 'ready' && (
        <ImportPlans
          automatic
          context={{ team, year }}
          plans={personal.filter(p => !p.local).map((p) => ({ ...p, team, season: year }))}
          done={(p) => {
            setFeedback('Simulação importada para sua conta.')
            setPersonal((prev) => [p, ...prev])
            choosePlan(p.id)
          }}
        />
      )}
      {!user && plan && !plan.author && plan.id !== 'archive' && (
        <div className="guest-save card">
          <p>
            {durable
              ? 'Simulação salva neste navegador.'
              : 'Armazenamento indisponível. Esta simulação será perdida ao recarregar.'}
          </p>
          {durable && (
            <button
              onClick={() => {
                if(onSaveToAccount) {
                  onSaveToAccount(plan.id)
                  return
                }
                try {
                  sessionStorage.setItem('projeta:import', plan.id)
                } catch {
                  /* a lista local ainda estará disponível */
                }
                document.querySelector<HTMLButtonElement>('.account button')?.click()
              }}
            >
              Entrar e salvar na minha conta
            </button>
          )}
        </div>
      )}
      {state === 'loading' && (
        !plans.length && !played && !selected
          ? <LoadingCards>{loadingText}</LoadingCards>
          : <Loading>{loadingText}</Loading>
      )}
      {state === 'error' && (
        <LoadError actions={!plan && selected.startsWith('public:') ? backButton : undefined} retry={() => {
          setState('loading')
          retry((a) => a + 1)
        }}>
          {problems.public && problems.personal
            ? 'Não conseguimos carregar as projeções do site nem as da sua conta.'
            : problems.personal
              ? 'Não conseguimos carregar as projeções da sua conta.'
              : selected.startsWith('public:')
                ? 'Não conseguimos abrir esta publicação agora.'
                : 'Não conseguimos carregar as projeções públicas.'}
          {' '}
          {plans.length
            ? 'Você ainda pode abrir as projeções que aparecem abaixo.'
            : 'Confira sua conexão e tente novamente.'}
        </LoadError>
      )}
      {unavailable && (
        <PageNotice insidePage title="Esta publicação não está mais disponível" actions={<>
          {backButton}
          {!plans.length && create && <button className="notice-primary" data-return-focus="create" onClick={create}>
            <Plus size={17} aria-hidden="true" /> Criar projeção
          </button>}
        </>}>
          <p role="status">{plans.length ? 'Confira as outras projeções abaixo.' :
            played ? 'Veja os resultados da equipe abaixo.' : 'O link pode ter mudado ou o criador pode ter retirado a publicação.'}</p>
        </PageNotice>
      )}
      {showEmpty && (
        <section className="card empty-team" aria-live="polite">
          <h2>Ainda não há projeções para {team}</h2>
          <p>{create ? 'Crie sua própria projeção para este time ou escolha outro no topo da página.' : 'Escolha outro time no topo da página.'}</p>
          <div className="actions">
            {create && <button className="primary" data-return-focus="create" onClick={create}>
              <Plus size={17} /> Criar projeção
            </button>}
            {year === 2027 && standings(2026).some((t) => t.team === team) && (
              <button onClick={history}>Ver temporada de 2026</button>
            )}
          </div>
        </section>
      )}
      {!plan && plans.length ? (
        <>
          <ProjectionGrid
            team={team}
            year={year}
            catalog={catalog}
            library={library}
            shared={shared}
            personal={personal}
            archive={archive}
            games={games}
            open={choosePlan}
            user={user}
          />
          {extras()}
        </>
      ) : !plan && !played ? (
        (state !== 'loading' || !selected) && extras()
      ) : !plan ? (
        <Chart
          team={team}
          year={year}
          user={user}
          scope={selectionKey}
          games={games}
          plans={[]}
          comparison=""
          extras={extras()}
        />
      ) : (
        <>
          <section
            className={'scenario-section ' + (plan.author ? 'creator-section' : key)}
            aria-label={plan.name}
          >
            <Chart
              key={plan.id}
              team={team}
              year={year}
              user={user}
              viewer={viewer}
              compact
              scope={[user || 'guest', year, team, plan.id].join(':')}
              comparison={comparison}
              createBlank={create}
              manage={create && key === 'personal' ? (mode) => {
                setBase('')
                setAction(mode)
                setEditing(true)
              } : undefined}
              copy={
                create && key !== 'personal'
                  ? () => {
                      setBase(plan.id)
                      setEditing(true)
                    }
                  : undefined
              }
              catalog={catalog}
              metadata={catalog.find((item) => 'public:' + item.version === plan.id)}
              temporary={!!plan.local && !durable}
              games={games}
              plan={plan}
              plans={plans}
              extras={plan.author && <Share plan={plan} team={team} year={year} games={games} />}
            />
          </section>
          {extras(plan)}
        </>
      )}
      {editing && (
        <Editor
          onHome={onHome}
          games={games}
          year={year}
          team={team}
          user={original?.local ? '' : user}
          draftOwner={user}
          original={original}
          duplicate={duplicate}
          initialName={duplicate && original ? copyName(original, personal.map(p => ({...p,team,season:year}))) : undefined}
          sources={plans}
          base={base}
          onDraftSaved={(key) => {
            setFeedback('')
            draftSaved(key)
          }}
          close={() => {
            setAction(undefined)
            setEditing(false)
            if (fromLibrary) {
              setFromLibrary(false)
              window.history.back()
            }
          }}
          done={(p, source, club) => {
            if (p.local) {
              setDurable(writeGuest(club, year, p.id, p))
              if (user) p = { ...p, id: 'device:' + p.id }
            }
            if (club !== team) {
              openClub(club, p.id)
              return
            }
            if (!p.local) {
              setFeedback(action === 'edit'
                ? 'Alterações salvas na sua conta. Para levá-las ao público, atualize a publicação em Minhas projeções.'
                : 'Projeção salva na sua conta. Ela está privada.')
            } else {
              setFeedback('')
            }
            requestAnimationFrame(() => {
              document.querySelector<HTMLElement>('.dashboard-message')?.focus()
            })
            setPersonal((prev) => [...prev.filter(item => item.id !== p.id), p])
            setFromLibrary(false)
            setComparison(duplicate ? plan?.id ?? '' : personal.find((item) => item.id === source)?.id ?? '')
            choosePlan(p.id)
            setAction(undefined)
            setEditing(false)
          }}
        />
      )}
    </>
  )
}

function publicContext(id: string, team: string, year: Year) {
  return id.startsWith('public:') ? { version: id.slice(7), team, year } : undefined
}

export type AppProps = {
  openProfile?: boolean
  entryMessage?: string
  entryDraftKey?: string
  releaseVersion?: string
  onLogin?: (intent: 'account' | 'library' | 'save' | 'admin', localPlan?: string) => void
}

export default function App({ openProfile = false, entryMessage = '', entryDraftKey = '', releaseVersion, onLogin }: AppProps = {}) {
  const [user, setUser] = useState('')
  const [viewer, setViewer] = useState('')
  const [sessionKnown, setSessionKnown] = useState(!supabase)
  const [staffAttempt, retryStaff] = useState(0)
  const receiveUser = useCallback((id: string, name: string) => {
    setUser(id)
    setViewer(name)
    setSessionKnown(true)
  }, [])
  const [entry] = useState(readRoute)
  const [visit, setVisit] = useState(0)
  const [savedDraftKey, setSavedDraftKey] = useState(entryDraftKey)
  const [resumeDraftKey, setResumeDraftKey] = useState('')
  const [invalid, setInvalid] = useState(entry.invalid)
  const [year, setYear] = useState<Year>(entry.year)
  const [team, setTeam] = useState(entry.team)
  const [initialId, setInitialId] = useState(entry.id)
  const [createNow, setCreateNow] = useState(false)
  const role = useStaff(user, staffAttempt)
  const [requestedPage, setPage] = useState(entry.page)
  const [menu, setMenu] = useState(false)
  const [offline, setOffline] = useState(() => !navigator.onLine)
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  const afterLogout = useCallback(() => {
    const route = readRoute()
    setInitialId(route.page === 5 ? route.id : '')
    setCreateNow(false)
    setMenu(false)
    if (route.page === 4) {
      window.history.replaceState(null, '', address(0, route.team, route.year))
      setPage(0)
    }
  }, [])
  const page = requestedPage

  const catalog = useCatalog(year, page === 0)
  const table = useMemo(() => standings(year), [year])
  const clubs = table.map((t) => t.team).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const games = fixtures(year, team)
  const upcoming = games.filter((g) => !g.score && !['CANCELLED','POSTPONED','SUSPENDED'].includes(g.status))
  const recent = upcoming.length ? upcoming.slice(0, 2) : games.filter(g => g.score).slice(-2).reverse()
  useEffect(() => {
    if (!location.hash && entry.page !== 5)
      window.history.replaceState(
        { ...window.history.state, projectionContext: publicContext(entry.id, entry.team, entry.year) },
        '',
        address(entry.page, entry.team, entry.year, entry.id),
      )
    const prior = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    let stop = restoreReturnPoint()
    function back() {
      if (document.querySelector('dialog.editor[open]')) return
      stop?.()
      setVisit((n) => n + 1)
      const route = readRoute()
      setYear(route.year)
      setTeam(route.team)
      setInitialId(route.id)
      setPage(route.page)
      setMenu(false)
      setCreateNow(false)
      setInvalid(route.invalid)
      stop = restoreReturnPoint()
      if (!stop) window.scrollTo(0, 0)
    }
    window.addEventListener('popstate', back)
    return () => {
      stop?.()
      window.history.scrollRestoration = prior
      window.removeEventListener('popstate', back)
    }
  }, [entry])
  function go(i: number, id = '', create = false, y = year, club = team) {
    setSavedDraftKey('')
    setResumeDraftKey('')
    const next = standings(y).some((t) => t.team === club) ? club : 'Flamengo'
    const href = address(i, next, y, id)
    if (href !== location.href) {
      saveReturnPoint()
      const origin = readRoute()
      window.history.pushState(
        {
          detail: id,
          projectionContext: publicContext(id, next, y),
          calendarPlan: i === 1 && page === 0 && origin.id ? origin.id : undefined,
          calendarOrigin: i === 1 && page === 0 ? origin.id : undefined,
          returnPage: page === 5 && i === 0 && id ? 'criador' : page === 2 && i === 0 ? 'classificação' : page === 1 && i === 0 ? 'calendário' : undefined,
          libraryOrigin: page === 3 && i === 0 && (create || id) ? user || 'guest' : undefined,
          fromProjection:
            page === 0 && (i === 1 || i === 2) ? (origin.id ? 'detail' : 'list') : undefined,
        },
        '',
        href,
      )
    }
    setVisit((n) => n + 1)
    setTeam(next)
    setYear(y)
    setInitialId(id)
    setCreateNow(create)
    setPage(i)
    setMenu(false)
    setInvalid(false)
    window.scrollTo(0, 0)
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true }),
    )
  }
  function changeYear(y: Year) {
    go(page, '', false, y)
  }
  const updated = calendarUpdates[year] ?? (year === 2026 ? last.updatedAt : current.updatedAt)
  return (
    <div className="site-shell">
      <NavigationBar page={page} go={go} menu={menu} setMenu={setMenu}
        signedIn={!!user} canPublish={role === 'admin' || role === 'creator'} admin={role === 'admin'}>
          <Account
            openProfile={openProfile}
            canPublish={role === 'creator' || role === 'admin'}
            onUser={receiveUser}
            afterLogout={afterLogout}
            onLogin={onLogin && (() => onLogin(page === 3 ? 'library' : page === 4 ? 'admin' : 'account'))}
          />
      </NavigationBar>
      <main tabIndex={-1}>
        {offline && <Offline />}
        {!visit && entryMessage && <p className="dashboard-message" role="status">{entryMessage}</p>}
        {invalid && <p role="alert">Endereço inválido. Exibindo as projeções disponíveis.</p>}
        {page === 5 ? (
          <CreatorPage key={initialId} id={initialId} home={() => go(0)}
            open={(club,y,id) => go(0,id,false,y,club)} />
        ) : page === 4 ? (
          !sessionKnown || role === undefined ? <Loading>Verificando seu acesso…</Loading> :
          role === 'admin' ? <Admin key={user} user={user} /> :
          role === 'unavailable' ? (
            <LoadError retry={() => retryStaff(attempt => attempt + 1)}>
              Não conseguimos verificar seu acesso. Tente novamente.
            </LoadError>
          ) : (
            <AdminAccessNotice signedIn={!!user}>
              <button className="back-grid" onClick={() => go(0)}>
                <ArrowLeft size={17} aria-hidden="true" />Voltar às projeções
              </button>
            </AdminAccessNotice>
          )
        ) : page === 3 ? (
          <MyPlans
            onHome={() => go(0)}
            canPublish={role === 'admin' || role === 'creator'}
            key={user}
            user={user}
            onLogin={onLogin && (() => onLogin('library'))}
            savedDraftKey={savedDraftKey}
            resumeDraftKey={resumeDraftKey}
            onDraftSaved={setSavedDraftKey}
            consumeResume={() => setResumeDraftKey('')}
            viewPublic={(plan, version) => go(0, 'public:' + version, false, plan.season, plan.team)}
            view={(p) => go(0, p.local && user ? 'device:' + p.id : p.id, false, p.season, p.team)}
            create={(club) => go(0, '', true, 2027, club || team)}
          />
        ) : (
          <div className="hero" style={{ '--team': colors[team] ?? '#a5b9cc' } as CSSProperties}>
            <div className="league">
              Brasileirão Série A <span>/</span>
              <label className="picker">
                <select
                  aria-label="Temporada"
                  value={year}
                  onChange={(e) => changeYear(+e.target.value as Year)}
                >
                  <option>2027</option>
                  <option>2026</option>
                </select>
                <ChevronDown size={17} />
              </label>
            </div>
            <h1>
              <Badge key={team} team={team} />
              <label className="picker">
                <span>
                  {page === 0 && !initialId && <span className="team-picker-hint">Escolher meu time</span>}
                  {team}
                </span>
                <ChevronDown />
                <select
                  aria-label="Equipe"
                  value={team}
                  onChange={(e) => go(page, '', false, year, e.target.value)}
                >
                  {clubs.map((c) => (
                    <option
                      key={c}
                      value={c}
                      style={{ '--crest': 'url("' + badges[c] + '")' } as CSSProperties}
                    >
                      {c}
                      {catalog.some((x) => x.team === c)
                        ? ' · ' +
                          catalog.filter((x) => x.team === c).length +
                          ' pública' +
                          (catalog.filter((x) => x.team === c).length === 1 ? '' : 's')
                        : ''}
                    </option>
                  ))}
                </select>
              </label>
            </h1>
            <Favorite key={team} team={team} year={year} choose={(club,y) => go(page,'',false,y,club)} />
          </div>
        )}
        {page === 0 && (
          <>
            <Dashboard
              seasonSummary={<SeasonSummary team={team} year={year} table={table} />}
              library={() => go(3)}
              onHome={() => go(0)}
              openClub={(club, id) => go(0, id, false, year, club)}
              viewer={viewer}
              catalog={catalog}
              key={[user, year, team, initialId, visit].join(':')}
              team={team}
              year={year}
              user={user}
              initialId={initialId}
              createNow={createNow}
              draftSaved={setSavedDraftKey}
              hasSavedDraft={!!savedDraftKey}
              onSaveToAccount={onLogin && ((id) => onLogin('save', id))}
              resumeSavedDraft={() => {
                go(3)
                setResumeDraftKey(savedDraftKey)
              }}
              history={() => changeYear(2026)}
              extras={(plan) =>
                !plan && upcoming.length > 0 && !table.some((t) => t.played) ? (
                  <section className="pc-upcoming">
                    <div className="pc-heading">
                      <h2>Próximos jogos</h2>
                      <button className="pc-all" data-return-focus="fixtures" onClick={() => go(1)}>
                        Ver calendário <ArrowUpRight size={16} />
                      </button>
                    </div>
                    <div className="pc-fixtures">
                      {upcoming.slice(0, 3).map((g) => (
                        <div key={g.key}>
                          <small>
                            <strong>{g.round}ª rodada</strong> · {g.date.replace(' · base', '')}
                          </small>
                          <div>
                            <Badge team={g.home} />
                            {g.home} <span>×</span> <Badge team={g.away} />
                            {g.away}
                          </div>
                        </div>
                      ))}
                    </div>
                    {upcoming.slice(0, 3).some((g) => g.status === 'BASE') && (
                      <small>Datas provisórias, sujeitas a alteração.</small>
                    )}
                  </section>
                ) : (
                  <div className="lower dashboard-extras">
                    <section className="card">
                      <div className="row">
                        <h2>{upcoming.length ? 'Próximos jogos' : 'Últimos jogos'}</h2>
                        <button
                          data-return-focus="fixtures"
                          aria-label="Ver calendário"
                          onClick={() => go(1)}
                        >
                          <ArrowUpRight />
                        </button>
                      </div>
                      {recent.map((g) => (
                        <div className="fixture" key={g.key}>
                          <small>
                            R{g.round} · {g.date.replace(' · base', ' · data provisória')}
                            {plan?.picks[g.key] && (
                              <b className="gold"> · Palpite: {outcomes[plan.picks[g.key]]}</b>
                            )}
                          </small>
                          <span>
                            <Badge team={g.home} />
                            {g.home}
                          </span>
                          <b>{g.score?.join(' × ') ?? '×'}</b>
                          <span>
                            <Badge team={g.away} />
                            {g.away}
                          </span>
                        </div>
                      ))}
                    </section>
                    {table.some((t) => t.played) ? (
                      <Ranking year={year} choose={(club) => go(0,'',false,year,club)} team={team} table={table} full={false} open={() => go(2)} />
                    ) : plan ? (
                      <Forecast games={games} plan={plan} />
                    ) : null}
                  </div>
                )
              }
            />
          </>
        )}
        {(page === 1 || page === 2) && window.history.state?.fromProjection && (
          <button className="back-grid" onClick={() => window.history.back()}>
            <ArrowLeft size={17} />{' '}
            {window.history.state.fromProjection === 'list'
              ? 'Voltar às projeções'
              : 'Voltar à projeção'}
          </button>
        )}
        {page === 1 && <Calendar key={[team,year,user,visit].join(':')} games={games} user={user} team={team} year={year} updated={updated}
          initial={window.history.state?.calendarPlan} origin={window.history.state?.calendarOrigin} open={(id) => go(0,id)} />}
        {page === 2 && <Ranking year={year} choose={(club) => go(0,'',false,year,club)} team={team} table={table} full open={() => go(2)} />}
      </main>
      <SiteFooter releaseVersion={releaseVersion} />
    </div>
  )
}
