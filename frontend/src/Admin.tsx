import { confirmAction } from './confirmAction'
import { useTabChoice } from './navigation'
import { useEffect, useState } from 'react'
import ActionDialog from './ActionDialog'
import { ListChecks, Plus, X } from 'lucide-react'
import { badges, fixtures, outcomes, points, seasons, type Year } from './season'
import { operation, published, type Publication, type Creator, type CatalogItem } from './publications'

function Creators({ refresh }: { refresh: () => void }) {
  const [list, setList] = useState<Creator[]>([])
  const [adding, setAdding] = useState(false)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [search,setSearch] = useState('')
  const normalize = (text:string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const matches = list.filter(c=>normalize(c.byline).includes(normalize(search.trim())))
  const [email, setEmail] = useState('')
  const [byline, setByline] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    operation<Creator[]>('staff_list')
      .then((data) => {
        if (active) setList(data)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => {
      active = false
    }
  }, [attempt])
  async function prefer(c: Creator) {
    if (
      busy ||
      !await confirmAction(
        c.preferred
          ? 'Desativar a prioridade global?'
          : 'Priorizar ' + c.byline + ' em todas as equipes sem destaque manual?',
      )
    )
      return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await operation('prefer', { p_user: c.preferred ? null : c.uid })
      setList(await operation<Creator[]>('staff_list'))
      setMessage('Prioridade atualizada.')
      refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function change(person?: Creator) {
    if (busy) return
    const prompt = person
      ? 'Remover ' + person.byline + ' como criador? As publicações atuais permanecem visíveis.'
      : 'Autorizar ' + email.trim() + ' a publicar diretamente como ' + byline.trim() + '?'
    if (!await confirmAction(prompt, person ? 'Remover acesso' : 'Autorizar', !!person)) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (person) await operation('remove_creator', { p_user: person.uid })
      else await operation('add_creator', { p_email: email.trim(), p_byline: byline.trim() })
      setList(await operation<Creator[]>('staff_list'))
      refresh()
      setMessage(person ? 'Acesso removido.' : 'Criador adicionado.')
      if (!person) {
        setAdding(false)
        setSearch('')
        setEmail('')
        setByline('')
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card">
      <div className="creator-heading">
        <h2>Criadores</h2>
        <button aria-expanded={adding} aria-controls="creator-form" disabled={busy}
          onClick={() => setAdding(!adding)}>
          {adding ? <><X size={16}/> Fechar cadastro</> : <><Plus size={16}/> Novo criador</>}
        </button>
      </div>
      <label className="creator-search">Buscar criador
        <input type="search" placeholder="Nome público" value={search} onChange={e=>setSearch(e.target.value)}/>
      </label>
      <form id="creator-form" hidden={!adding}
        onSubmit={(e) => {
          e.preventDefault()
          void change()
        }}
      >
        <p>Use o e-mail da conta que já entrou com Google. O e-mail não aparece no perfil público.</p>
        <label>
          E-mail da conta
          <input
            type="email"
            required
            placeholder="nome@exemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Nome público
          <input
            required
            maxLength={60}
            placeholder="Nome do canal"
            value={byline}
            onChange={(e) => setByline(e.target.value)}
          />
        </label>
        <button className="primary" disabled={busy || !byline.trim() || !email.trim()}>
          Adicionar criador
        </button>
      </form>
      {error && <div role="alert">{error}
        {!list.length && <button onClick={() => {
          setLoading(true)
          setError('')
          setAttempt(n=>n+1)
        }}>Recarregar lista</button>}
      </div>}
      {message && (
        <p role="status" className="mint">
          {message}
        </p>
      )}
      {loading && <div className="track-loading" role="status">Buscando criadores…</div>}
      {!loading && !error && !matches.length && (
        <p role="status">{search.trim() ? 'Nenhum criador encontrado.' : 'Nenhum criador cadastrado.'}</p>
      )}
      {matches.map((c) => (
        <div className="row actions staff-item" key={c.uid}>
          <div>
            <b>
              {c.preferred ? '★ ' : ''}
              {c.byline} · {c.total} {c.total===1 ? 'publicação' : 'publicações'}
            </b>
            <br />
            <small>{c.email}</small>
          </div>
          <button disabled={busy} onClick={() => prefer(c)}>
            {c.preferred ? 'Remover prioridade' : 'Tornar principal'}
          </button>
          <button className="danger" disabled={busy} onClick={() => change(c)}>
            Remover
          </button>
        </div>
      ))}
    </section>
  )
}

function Review({ team, season, refresh }: { team: string; season: Year; refresh: () => void }) {
  const [list, setList] = useState<Publication[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success,setSuccess] = useState('')
  const [filter, setFilter] = useState('')
  useEffect(() => {
    let active = true
    published(team, season)
      .then((items) => {
        if (active) setList(items)
      })
      .catch(() => {
        if (active) setError('Não foi possível carregar as publicações.')
      })
    return () => {
      active = false
    }
  }, [team, season])
  if (!list) return error ? <p role="alert">{error}</p> : <p>Carregando…</p>
  const creators = new Map(list.map((x) => [x.creator_id, x.byline]))
  const current = list[0]
  const games = fixtures(season, team)
  async function change(item: Publication, remove = false) {
    const verb = remove
      ? 'Despublicar “' + item.title + '”'
      : item.pinned
        ? 'Voltar à seleção automática'
        : 'Fixar “' + item.title + '” como principal'
    if (busy || !await confirmAction(verb + ' para ' + team + ' em ' + season + '?', remove ? 'Retirar publicação' : 'Confirmar', remove)) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      if (remove) await operation('unpublish', { p_version: item.version })
      else
        await operation('pin', {
          p_team: team,
          p_season: season,
          p_version: item.pinned ? null : item.version,
          p_previous: current?.pinned ? current.version : null,
        })
      setFilter('')
      setList(await published(team, season))
      setSuccess(remove ? 'Publicação retirada.' : item.pinned ? 'Seleção automática ativada.' : 'Projeção fixada como principal.')
      if (remove) refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="staff-item">
        <div className="club">
          <img src={badges[team]} alt="" />
          {team} · {season}
        </div>
        {current ? (
          <p className="mint">
            ★ {current.pinned ? 'Fixada' : 'Automática'} · {current.byline} — {current.title}
          </p>
        ) : (
          <p>Ainda não há projeções públicas para esta equipe.</p>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {success && <p role="status" className="mint">{success}</p>}
      {creators.size > 1 && (
        <label>
          Filtrar por criador
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Todos os criadores</option>
            {Array.from(creators, ([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {list
        .filter((x) => !filter || x.creator_id === filter)
        .map((item) => {
          const total = games.reduce((sum, g) => {
            const result = item.picks[g.key] ?? g.result
            return sum + (result ? points[result] : 0)
          }, 0)
          return (
            <article className="public-plan" key={item.version}>
              <div className="review-title">
                <strong>{item.title}</strong>
                <b>{total} pts</b>
              </div>
              <small>
                {item.byline}
                {item.preferred ? ' · Criador principal' : ''}
              </small>
              <ActionDialog
                title="Palpites por confronto"
                className="review-open"
                trigger={
                  <>
                    <ListChecks size={17} /> Ver palpites · {games.length} jogos
                  </>
                }
              >
                <div className="review-info">
                  <strong>
                    {item.title} · {total} pts
                  </strong>
                  <small>
                    {item.byline} · {team} · {season}
                  </small>
                </div>
                <div className="review">
                  <table>
                    <thead>
                      <tr>
                        <th>Rod.</th>
                        <th>Adversário</th>
                        <th>Palpite</th>
                      </tr>
                    </thead>
                    <tbody>
                      {games.map((g) => (
                        <tr key={g.key}>
                          <td>{g.round}</td>
                          <td>
                            <span className="club">
                              <img alt="" src={badges[g.opponent]} />
                              {g.opponent}
                            </span>
                            <small>{g.venue === 'CASA' ? 'Casa' : 'Fora'}</small>
                          </td>
                          <td
                            className={
                              item.picks[g.key] === 'V' ? 'mint' : item.picks[g.key] === 'D' ? 'red' : ''
                            }
                          >
                            {item.picks[g.key]
                              ? outcomes[item.picks[g.key]]
                              : g.result
                                ? 'Real · ' + outcomes[g.result]
                                : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ActionDialog>
              <div className="actions">
                <button disabled={busy} onClick={() => change(item)}>
                  {item.pinned ? 'Voltar à seleção automática' : 'Fixar como principal'}
                </button>
                <button className="danger" disabled={busy} onClick={() => change(item, true)}>
                  Despublicar
                </button>
              </div>
            </article>
          )
        })}
    </>
  )
}
export default function Admin({ user }: { user: string }) {
  const [revision, bump] = useState(0)
  const [countRevision, recount] = useState(0)
  const [selectedYear, setSelectedYear] = useTabChoice(user, 'admin-year', '2027')
  const year: Year = selectedYear === '2026' ? 2026 : 2027
  const [team, setTeam] = useTabChoice(user, 'admin-team', 'Flamengo')
  const [coverage,setCoverage] = useTabChoice(user,'admin-coverage')
  const [catalog,setCatalog] = useState<{key:string;teams:Set<string>|null}>()
  const catalogKey = year+'-'+countRevision
  useEffect(()=>{
    let active=true
    operation<CatalogItem[]>('catalog',{p_season:year}).then(items=>{
      if(active)setCatalog({key:catalogKey, teams:new Set(items.map(item=>item.team))})
    }).catch(()=>{if(active)setCatalog({key:catalogKey,teams:null})})
    return ()=>{active=false}
  },[year,catalogKey])
  const indexed = catalog?.key===catalogKey ? catalog.teams : undefined
  const teams = Array.from(new Set(seasons[year].map((g) => g.home))).sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  )
  const visible = indexed && coverage ? teams.filter(t=>indexed.has(t)===(coverage==='with')) : teams
  const selected = visible.includes(team) ? team : visible[0]
  return (
    <section className="library admin">
      <h1>Administração</h1>
      <div className="lower">
        <Creators key={countRevision} refresh={() => bump((x) => x + 1)} />
        <section className="card">
          <h2>Projeções públicas</h2>
          <p>
            A projeção fixada tem prioridade. No automático, vale a primeira publicação do criador
            principal ou, se não houver, a primeira da equipe.
          </p>
          <div className="filters">
            <select
              aria-label="Temporada"
              value={year}
              onChange={(e) => {
                const y = +e.target.value as Year
                setSelectedYear(String(y))
                if (!seasons[y].some((g) => g.home === team)) setTeam('Flamengo')
              }}
            >
              <option>2027</option>
              <option>2026</option>
            </select>
            <select aria-label="Cobertura de publicações" value={indexed ? coverage : ''} disabled={!indexed} onChange={e=>setCoverage(e.target.value)}>
              <option value="">Todas as equipes</option>
              <option value="without">Sem publicação</option>
              <option value="with">Com publicação</option>
            </select>
            <select aria-label="Equipe" disabled={!selected} value={selected ?? ''} onChange={(e) => setTeam(e.target.value)}>
              {visible.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          {indexed===null && <div role="alert">Não foi possível verificar a cobertura.<button onClick={()=>recount(n=>n+1)}>Tentar novamente</button></div>}
          {indexed && coverage && <p role="status">{visible.length} de {teams.length} equipes</p>}
          {!selected ? <p>Nenhuma equipe para este filtro.</p> : <Review
            key={year + selected + revision}
            refresh={() => recount((x) => x + 1)}
            team={selected}
            season={year}
          />}
        </section>
      </div>
    </section>
  )
}
