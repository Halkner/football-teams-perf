import ProjectionStatus from './ProjectionStatus'
import { comparePlans } from './cardStats'
import Comparison from './Comparison'
import { useTabChoice, useBreakdownFilters } from './navigation'
import Accuracy from './Accuracy'
import { Author } from './Author'
import Breakdown from './Breakdown'
import { GameDetail, EndLabels, RoundPicker } from './ChartDetail'
import PlanOptions from './PlanOptions'
import PlanSelect from './PlanSelect'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { CartesianGrid, ReferenceLine, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowUpRight, ChevronLeft, ChevronRight, Copy, GitCompareArrows, Pencil, Plus, ListChecks, X } from 'lucide-react'
import { useClubPlans, usePersonalClubs } from './useClubPlans'
import {
  badges,
  historical,
  fixtures,
  seasons,
  type Year,
  points,
  type Match,
  type Scenario,
} from './season'

function scenarioLabel(p: Scenario) {
  return (p.author ? 'Pública' : p.id === 'archive' ? 'Histórico' : 'Minha projeção') + ' · ' + p.name
}
function formatPoints(n: number) {
  return n + (Math.abs(n) === 1 ? ' pt' : ' pts')
}
function evolution(games: Match[], plan?: Scenario, other?: Scenario, rival?: Match[]) {
  let real = 0,
    target = 0,
    second = 0,
    current = 0
  const rows = games.map((g, index) => {
    if (g.result) real += points[g.result]
    const pick = plan?.picks[g.key] ?? g.result
    const opponentGame = rival ? rival.find((game) => game.round === g.round) : g
    const alt = opponentGame && (other?.picks[opponentGame.key] ?? opponentGame.result)
    if (pick) target += points[pick]
    if (alt) second += points[alt]
    if (g.result) current = target
    return {
      ...g,
      late: games.slice(0, index).some((prev) => prev.round > g.round),
      actual: g.result ? real : null,
      target: plan && pick ? target : null,
      rival: rival ? opponentGame : undefined,
      second: other && alt ? second : null,
    }
  })
  return { rows, real, target, current }
}
export default function Chart({
  team,
  year,
  user,
  viewer,
  compact,
  scope,
  comparison,
  createBlank,
  copy,
  manage,
  catalog = [],
  metadata,
  temporary = false,
  games,
  plan,
  plans,
  extras,
}: {
  team: string
  year: Year
  user: string
  viewer?: string
  compact?: boolean
  scope: string
  comparison: string
  createBlank?: () => void
  copy?: () => void
  manage?: (mode: 'edit' | 'duplicate') => void
  catalog?: { team: string }[]
  metadata?: { published_at: string; channel_url: string | null }
  temporary?: boolean
  games: Match[]
  plan?: Scenario
  plans: Scenario[]
  extras: React.ReactNode
}) {
  const [mobile, setMobile] = useState(() => window.innerWidth < 768)

  const matchList = useRef<HTMLDialogElement>(null)
  function showMatches() {
    const dialog = matchList.current
    if (!dialog) return
    dialog.showModal()
    dialog.scrollTop = 0
  }
  const filters = useBreakdownFilters(scope)
  const [compare, setCompare] = useTabChoice(scope, 'compare', comparison)
  useEffect(() => {
    const resize = () => setMobile(window.innerWidth < 768)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const [club, setClub] = useTabChoice(scope, 'compare-team')
  const [choice, setChoice] = useTabChoice(scope, 'compare-plan')
  const mine = usePersonalClubs(year, user)
  const publishedClubs = new Set(catalog.map((item) => item.team))
  const personalClubs = new Set(mine?.teams)
  const clubs = [...new Set(seasons[year].map((g) => g.home))]
    .filter(
      (c) =>
        c !== team &&
        (publishedClubs.has(c) ||
          personalClubs.has(c) ||
          (year === 2026 && historical(c, year, fixtures(year, c)))),
    )
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const alternatives = plans.filter((item) => item.id !== plan?.id)
  const cross = compare === 'external' && clubs.includes(club)
  const result = useClubPlans(cross ? club : '', year, user)
  const other = cross
    ? (result?.plans.find((p) => p.id === choice) ?? result?.plans[0])
    : alternatives.find((p) => p.id === compare)
  const rival = cross && other ? fixtures(year, club) : undefined
  const comparisonStats = plan && other ? comparePlans(plan, other, games, rival) : undefined
  const { rows: originalRows, real, current, target } = evolution(games, plan, cross ? undefined : other)
  const rows = rival
    ? evolution(
        [...games].sort((a, b) => a.round - b.round),
        plan,
        other,
        rival,
      ).rows
    : originalRows
  function clubOptions(label: string, teams: string[]) {
    if (!teams.length) return null
    return (
      <optgroup label={label}>
        {teams.map((name) => (
          <option
            key={name}
            value={'club:' + name}
            className="compare-club"
            style={{ '--crest': 'url("' + badges[name] + '")' } as CSSProperties}
          >
            {name}
          </option>
        ))}
      </optgroup>
    )
  }

  const [round, setRound] = useState<number>()
  const upcoming = rows.find(g => !g.result && g.status !== 'POSTPONED')
  const selected = rows.find(g => g.round === round) ?? upcoming ?? rows.at(-1)
  const index = selected ? rows.indexOf(selected) : -1
  const delta = real - current
  const archive = plan?.id === 'archive'

  const played = games.filter((g) => g.result).length
  const before = played === 0 && plan
  const finished = played > 0 && played === games.length
  const predictions = finished && plan ? games.filter(g => plan.picks[g.key]) : []
  const tally = { V: 0, E: 0, D: 0 }
  for (const game of games) {
    const pick = plan ? plan.picks[game.key] : game.result
    if (pick) tally[pick]++
  }
  const percent = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
  const metrics =
    before || !plan
      ? [
          [
            plan ? 'Projeção final' : 'Pontos conquistados',
            formatPoints(plan ? target : real),
            plan ? 'gold' : 'mint',
          ],
          ['Vitórias', tally.V, 'mint'],
          ['Empates', tally.E, ''],
          ['Derrotas', tally.D, 'red'],
        ]
      : [
          [archive ? 'Pontos reais' : 'Realizado', formatPoints(real), 'mint'],
          [archive ? 'Pontos projetados' : finished ? 'Projeção final' : 'Esperado até aqui',
            formatPoints(archive ? target : current), 'gold'],
          [
            'Diferença',
            plan ? (delta > 0 ? '+' : '') + formatPoints(delta) : '—',
            delta < 0 ? 'red' : 'mint',
          ],
          finished
            ? ['Palpites certos', predictions.length
              ? predictions.filter(g => g.result === plan.picks[g.key]).length + ' / ' + predictions.length
              : '—', '']
            : ['Meta original', formatPoints(target), ''],
        ]
  return (
    <>
      {plan && (
        <div className="source" aria-live="polite">
          <div className="author-divider">
            {archive ? (
              <h2 className="author">Histórico de {year}</h2>
            ) : plan.author ? (
              <Author creatorId={plan.creatorId} name={plan.author} version={plan.id.slice(7)} channel={metadata?.channel_url} />
            ) : (
              <h2 className="author">
                {viewer || 'Minha projeção'}
              </h2>
            )}
          </div>
          {!archive && <div className="scenario-meta">
            <strong>{plan.title ?? plan.name}</strong>
            <ProjectionStatus visibility={plan.author ? 'published' : plan.local
              ? temporary ? 'temporary' : 'local'
              : 'private'} />
            {plan.main && <span className="kind">★ Principal</span>}
            {!plan.author && !plan.local && <small>Versão privada</small>}
            {metadata && (
              <small className="scenario-date">
                <span className="detail-wide">Publicada em </span>
                <time dateTime={metadata.published_at}>
                  {new Date(metadata.published_at).toLocaleDateString('pt-BR', {
                    timeZone: 'America/Sao_Paulo',
                  })}
                </time>
              </small>
            )}
          </div>}
          <div className="scenario-links">
            {plan && tally.D > 0 && (
              <button
                className="loss-link"
                onClick={(event) => {
                  const section = event.currentTarget.closest('.scenario-section')
                  if (compact) showMatches()
                  const losses = section?.querySelector<HTMLButtonElement>(
                    '.breakdown [data-filter="D"]',
                  )
                  filters.setHalf('')
                  filters.setVenue('')
                  filters.setResult('D')
                  losses?.focus({ preventScroll: true })
                  if (!compact) losses?.closest('section')?.scrollIntoView({ block: 'start' })
                }}
              >
                Ver derrotas previstas{compact ? '' : ' ↓'}
              </button>
            )}
          </div>
        </div>
      )}
      <div className={before ? "metrics pre-season" : "metrics"}>
        {metrics.map(([label, n, color]) => (
          <div key={label}>
            <span>{label}</span>
            <strong className={String(color)}>{n}</strong>
            {before && label === 'Projeção final' && (
              <small className="rate">
                {percent((100 * target) / (games.length * 3))}
                <span className="detail-wide"> de aproveitamento</span>
              </small>
            )}
          </div>
        ))}
      </div>
      {finished && plan && predictions.length < games.length && (
        <p className="context-note">A projeção inclui os resultados reais dos jogos sem palpite. Só os jogos com palpite entram na contagem de acertos.</p>
      )}
      {played > 0 && !finished && (
        <div className="progress">
          <span>
            {played} de {games.length} jogos · {percent((100 * played) / games.length)}
          </span>
          <progress value={played} max={games.length} aria-label="Progresso do campeonato" />
          {plan && (
            <span>
              {delta === 0
                ? 'Dentro do previsto'
                : delta > 0
                  ? 'Acima do previsto'
                  : 'Abaixo do previsto'}
            </span>
          )}
        </div>
      )}
      {played > 0 && played < games.length && plan && (
        <div className="expectation row">
          <strong>Expectativa atualizada · {formatPoints(real + target - current)}</strong>
          <span>
            {real} conquistados + {target - current} previstos nos jogos restantes
          </span>
        </div>
      )}
      {plan && compact && <div className="plan-tools" role="group" aria-label="Ações da projeção">
          <button className="open-matches" aria-label="Ver palpites por confronto" aria-haspopup="dialog" onClick={showMatches}>
            <ListChecks size={19} aria-hidden="true" />
            <span className="detail-wide">Ver palpites por confronto <small>{games.length} jogos</small></span>
            <span className="detail-narrow" aria-hidden="true">Palpites</span>
          </button>
          {manage && <>
            <button onClick={() => manage('edit')}><Pencil size={16}/> Editar</button>
            <button onClick={() => manage('duplicate')}><Copy size={16}/> Duplicar</button>
          </>}
          {createBlank && (
            <div className="creation-tools" role="group" aria-label="Criar projeção">
              {copy && (
                <button className="copy-plan" aria-label="Criar a partir desta" onClick={copy}>
                  <Copy size={16} aria-hidden="true" />
                  <span className="detail-wide">Criar a partir desta</span>
                  <span className="detail-narrow" aria-hidden="true">Usar base</span>
                </button>
              )}
              <button className="create-blank" aria-label="Criar do zero" data-return-focus="create" onClick={createBlank}>
                <Plus size={16} aria-hidden="true" />
                <span className="detail-wide">Criar do zero</span>
                <span className="detail-narrow" aria-hidden="true">Do zero</span>
              </button>
            </div>
          )}
          {extras}
        </div>}
      <section className="card chart" aria-label="Evolução dos pontos">
        <div className="row chart-heading">
          <h2>Evolução dos pontos</h2>
          {plan && (alternatives.length > 0 || clubs.length > 0) && (
            <label className="chart-compare">
              <span><GitCompareArrows size={16} aria-hidden="true" /> Comparar projeções</span>
              <PlanSelect
                label="Comparar projeções"
                plan={other}
                games={rival ?? games}
                club={cross ? club : undefined}
                fallback={cross ? club : 'Escolher projeção'}
                value={cross && club ? (other ? 'rival:' + other.id : 'club:' + club) : (other?.id ?? '')}
                onChange={(e) => {
                  const next = e.target.value
                  if (next.startsWith('club:')) {
                    setClub(next.slice(5))
                    setChoice('')
                    setCompare('external')
                  } else if (next.startsWith('rival:')) {
                    setChoice(next.slice(6))
                  } else setCompare(next)
                }}
              >
                <option value="">{other || cross ? 'Sem comparação' : 'Escolher projeção'}</option>
                {cross && result && rival && (
                  <PlanOptions club={club} plans={result.plans} games={rival} />
                )}
                <PlanOptions plans={alternatives} games={games} />
                {clubOptions(
                  'Times com projeções públicas',
                  clubs.filter((c) => publishedClubs.has(c) && !(rival && c === club)),
                )}
                {clubOptions(
                  user ? 'Minhas projeções em outros times' : 'Minhas simulações',
                  clubs.filter(
                    (c) => !publishedClubs.has(c) && personalClubs.has(c) && !(rival && c === club),
                  ),
                )}
                {clubOptions(
                  'Histórico',
                  clubs.filter(
                    (c) => !publishedClubs.has(c) && !personalClubs.has(c) && !(rival && c === club),
                  ),
                )}
              </PlanSelect>
            </label>
          )}
        </div>
        {comparisonStats && <ComparisonNote stats={comparisonStats} subject={rival ? team : 'Projeção atual'} cross={!!rival} />}
        {mine?.error && (
          <div className="compare-status" role="status">
            Não foi possível consultar seus times para comparação.
          </div>
        )}
        {cross && club && (!other || result?.warning) && (
          <div className="compare-status" role="status">
            {result?.warning ??
              (result
                ? 'Sem projeções disponíveis para ' + club + ' em ' + year + '.'
                : 'Buscando projeções de ' + club + '…')}
          </div>
        )}
        <div className="legend">
          {played > 0 && <span>{archive ? 'Pontos reais' : 'Realizado'}</span>}
          {plan && (
            <span className="prediction">
              {rival && team + ' · '}
              {archive ? 'Pontos projetados' : scenarioLabel(plan)}
            </span>
          )}
          {other && (
            <span className="comparison">
              {rival && club + ' · '}
              {scenarioLabel(other)}
            </span>
          )}
        </div>
        <div className="plot">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows}
              margin={{ top: 14, left: mobile ? 0 : 18, right: 35, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="4 5" stroke="#304054" />
              <XAxis
                dataKey="key"
                interval={0}
                angle={mobile || rival ? 0 : -56}
                height={mobile || rival ? 34 : 120}
                tickMargin={10}
                textAnchor={mobile || rival ? 'middle' : 'end'}
                tick={{ fill: '#c3cede', fontSize: mobile ? 11 : 12 }}
                tickFormatter={(_, i) => {
                  const g = rows[i]
                  if (!g) return ''
                  const prefix = g.late ? '↷ ' : ''
                  if (rival && !mobile && window.innerWidth > 1150) return 'R' + g.round
                  if (!mobile && !rival) return prefix + g.label
                  return i === 37 || (i < 36 && i % 6 === 0) ? prefix + 'R' + g.round : ''
                }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, 'auto']}

                width={32}
                tick={{ fill: '#c3cede', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              {mobile && selected && <ReferenceLine x={selected.key} stroke="#b1c2d7" strokeDasharray="4 3" />}
              <Tooltip
                cursor={!mobile}
                active={mobile ? false : undefined}
                content={({ active, label }) => {
                  const g = rows.find((g) => g.key === label)
                  return active && g ? (
                    <div className="tip">
                      <GameDetail
                        game={g}
                        plan={plan}
                        other={other}
                        team={rival ? team : undefined}
                        club={club}
                      />
                    </div>
                  ) : null
                }}
              />
              <Line
                dataKey="target"
                stroke="#ffc549"
                strokeWidth={3}
                activeDot={!mobile}
                dot={false}
                isAnimationActive={false}
              />
              {other && (
                <Line
                  dataKey="second"
                  stroke="#77baff"
                  strokeWidth={3}
                  activeDot={!mobile}
                dot={false}
                  isAnimationActive={false}
                />
              )}
              <Line
                dataKey="actual"
                stroke="#66f5b3"
                strokeWidth={3}
                activeDot={!mobile}
                dot={{ r: 2, fill: '#66f5b3' }}
                isAnimationActive={false}
              />
              <EndLabels rows={rows} />
              {mobile && <RoundPicker rows={rows} select={setRound} />}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {mobile && selected && <section className="round-panel" aria-label="Detalhes da rodada">
          <div className="round-controls">
            <button aria-label="Rodada anterior" disabled={index <= 0} onClick={() => setRound(rows[index-1].round)}><ChevronLeft /></button>
            <strong aria-live="polite">{selected.round}ª rodada{selected.late && ' · Fora de ordem'}</strong>
            <button aria-label="Próxima rodada" disabled={index === rows.length - 1} onClick={() => setRound(rows[index+1].round)}><ChevronRight /></button>
          </div>
          <div className="round-info" aria-live="polite">
            <GameDetail inline game={selected} plan={plan} other={other} team={rival ? team : undefined} club={club}/>
          </div>
        </section>}
        {before && <p>A curva de pontos conquistados aparecerá após o primeiro resultado.</p>}
        <div className="details">
          {rows.some((g) => g.late) && (
            <p>↷ Jogo fora da sequência de rodadas. Os pontos seguem a ordem de realização.</p>
          )}
          <span>
            {rival ? 'Ordem das rodadas' : played ? 'Ordem de realização' : 'Ordem prevista'} ·{' '}
            {mobile
              ? 'Toque no gráfico ou use as setas'
              : rival
                ? 'Passe o mouse ou use as setas'
                : 'C = casa, F = fora · Passe o mouse ou use as setas'}{' '}
            para ver o confronto
          </span>
        </div>
        {archive ? (
          <a href="https://www.youtube.com/@FalsoNove2" target="_blank" rel="noreferrer">
            Critérios de Falso Nove <ArrowUpRight size={15} />
          </a>
        ) : null}
      </section>
      {comparisonStats && <Comparison stats={comparisonStats} games={games} rival={rival}
        team={team} club={club} clear={() => setCompare('')} />}
      {(!plan || !compact) && extras}
      {played > 0 && plan && (plan.author || other?.author) && <Accuracy plans={other ? [plan, other] : [plan]} />}
      {plan && compact && (
        <>
          <dialog
            ref={matchList}
            className="match-list"
            aria-label={'Palpites por confronto · ' + plan.name}
          >
            <div className="match-heading row">
              <div>
                <h2>Palpites por confronto</h2>
                <small>{plan.name}</small>
              </div>
              <button aria-label="Fechar" onClick={() => matchList.current?.close()}>
                <X size={21} />
              </button>
            </div>
            <Breakdown key={scope} filters={filters} rows={originalRows} plan={plan} inDialog />
          </dialog>
        </>
      )}
      {plan && !compact && <Breakdown key={scope} filters={filters} rows={originalRows} plan={plan} />}
    </>
  )
}

function ComparisonNote({stats, subject, cross}: {
  stats: ReturnType<typeof comparePlans>
  subject: string
  cross: boolean
}) {
  const { delta, comparable, different, missing } = stats
  const gap = Math.abs(delta)
  const count = different.length
  return <div className="comparison-note" role="status">
    <strong>{delta ? subject + ' · ' + gap + (gap === 1 ? ' ponto' : ' pontos') +
      (delta > 0 ? ' a mais' : ' a menos') : 'Empate em pontos'}</strong>
    {!cross && <span>{!comparable.length ? 'Nenhum jogo com dois palpites' :
      !count ? 'Palpites iguais' : count === 1 ? '1 palpite diferente' : count + ' palpites diferentes'}
      {!!comparable.length && ' em ' + comparable.length + (comparable.length === 1 ? ' jogo' : ' jogos')}</span>}
    {missing && <span>Totais parciais</span>}
  </div>
}
