import type { ChangeEventHandler, ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { planOption } from './PlanOptions'
import type { Match, Scenario } from './season'

type Props = {
  label: string
  value: string
  onChange: ChangeEventHandler<HTMLSelectElement>
  children: ReactNode
  plan?: Scenario
  games: Match[]
  club?: string
  fallback?: string
}

export default function PlanSelect({ label, value, onChange, children, plan, games, club, fallback }: Props) {
  const option = plan ? planOption(plan, games, club) : undefined
  const name = option?.name ?? fallback
  return (
    <span className="plan-select">
      <select className="plan-select-control" aria-label={label} title={option?.text ?? name}
        value={value} onChange={onChange}>
        {children}
      </select>
      <span className="plan-select-display" aria-hidden="true">
        <span className="plan-select-name">{name}</span>
        {option && <span className="plan-select-points">{option.score}</span>}
        <ChevronDown size={16} />
      </span>
    </span>
  )
}
