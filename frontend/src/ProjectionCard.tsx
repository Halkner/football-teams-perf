import { useId, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpDown,
  BadgeCheck,
  Star,
} from 'lucide-react'
import Avatar from './Avatar'
import { badges } from './season'
import type { summarize } from './cardStats'

import ProjectionStatus, { type Visibility } from './ProjectionStatus'

export type { Visibility } from './ProjectionStatus'
const formatDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' })

export function SortPlans({
  value,
  change,
  home = false,
}: {
  value: string
  change: (value: string) => void
  home?: boolean
}) {
  return (
    <label className={'pc-sort' + (home ? ' home-sort' : '')}>
      <span>Ordenar por</span>
      <div>
        <ArrowUpDown size={16} />
        <select aria-label="Ordenar por" value={value} onChange={(e) => change(e.target.value)}>
          {home && <option value="main">Principal primeiro</option>}
          <option value="recent">{home ? 'Mais recentes' : 'Última edição'}</option>
          <option value="high">Mais pontos</option>
          <option value="low">Menos pontos</option>
        </select>
      </div>
    </label>
  )
}

function Spark({ series, total }: { series: number[]; total: number }) {
  const id = useId()
  const coords = series.map((value, i) => [
    (i * 180) / Math.max(series.length - 1, 1),
    55 - (value * 50) / Math.max(total, 1),
  ])
  const line = 'M' + coords.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' L')
  return (
    <svg className="pc-spark" viewBox="0 0 186 58" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".29" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
        </linearGradient>
      </defs>
      <path
        d="M0 15H180M0 35H180M0 55H180"
        stroke="#a2b6c8"
        strokeOpacity=".17"
        strokeDasharray="3 4"
        strokeWidth=".8"
      />
      <path d={line + ' L180 58H0Z'} fill={'url(#' + id + ')'} />
      <path
        d={line}
        stroke="currentColor"
        strokeWidth="2.35"
        vectorEffect="non-scaling-stroke"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="180" cy={total ? 5 : 55} r="5.5" fill="currentColor" opacity=".2" />
      <circle cx="180" cy={total ? 5 : 55} r="2.6" fill="currentColor" />
    </svg>
  )
}

export default function ProjectionCard({
  item,
  team,
  year,
  visibility,
  logo,
  verified,
  open,
  actions,
  returnKey,
  showClub,
  sync,
}: {
  item: ReturnType<typeof summarize>
  team: string
  year: number
  visibility?: Visibility
  logo?: string
  verified?: boolean
  open: () => void
  actions?: ReactNode
  showClub?: boolean
  sync?: string
  returnKey: string
}) {
  const { plan, counts, total, series, timestamp } = item
  const status = visibility ?? (plan.author ? 'published' : undefined)
  const hasPublishedCopy = status === 'published' && !plan.author
  const dateLabel = plan.author ? 'Publicada' : plan.updatedAt ? 'Editada' : 'Criada'
  const title = plan.title ?? plan.name
  return (
    <article className={'projection-card' + (plan.main ? ' featured' : '')}>
      <div className="pc-top">
        <div className={'preview-byline' + (plan.author && !showClub ? '' : ' pc-club')}>
          {plan.author && !showClub ? (
            <>
              <Avatar logo={logo} />
              <span title={plan.author}>{plan.author}</span>
              {verified && <BadgeCheck size={16} className="mint" aria-label="Criador verificado" />}
            </>
          ) : (
            <>
              <img alt="" src={badges[team]} />
              <span>{team}</span>
              <small>· {year}</small>
            </>
          )}
        </div>
        {(status || plan.main) && (
          <div className="pc-badges">
            {hasPublishedCopy && <ProjectionStatus visibility="private" />}
            {status && <ProjectionStatus visibility={status} />}
            {plan.main && (
              <span className="pc-tag star">
                <Star size={12} fill="currentColor" aria-hidden="true" /> Principal
              </span>
            )}
          </div>
        )}
      </div>
      <h3>{title}</h3>
      {sync && <small className="sync-state" data-pending={sync==='Alterações pendentes'}>{sync}</small>}
      <div className="pc-score">
        <div aria-label={total + ' pontos previstos'}>
          {total}
          <span>PTS</span>
        </div>
        <Spark series={series} total={total} />
      </div>
      <div className="pc-tally">
        <span>
          <b className="mint">{counts.V}</b>
          {counts.V === 1 ? 'vitória' : 'vitórias'}
        </span>
        <span>
          <b>{counts.E}</b>
          {counts.E === 1 ? 'empate' : 'empates'}
        </span>
        <span>
          <b className="red">{counts.D}</b>
          {counts.D === 1 ? 'derrota' : 'derrotas'}
        </span>
      </div>
      <div className="pc-foot">
        <span>
          {timestamp
            ? dateLabel + ' em ' + formatDate.format(timestamp)
            : plan.id === 'archive'
              ? 'Histórico'
              : 'Data indisponível'}
        </span>
        <div>
          <button
            className="pc-open"
            data-return-focus={returnKey}
            aria-label={'Ver detalhes de ' + title}
            onClick={open}
          >
            Ver detalhes <ArrowRight size={16} />
          </button>
          {actions}
        </div>
      </div>
    </article>
  )
}
