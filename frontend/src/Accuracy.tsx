import { useState, useEffect } from 'react'
import { operation } from './publications'
import type { Scenario } from './season'
type Score = { hits: number; eligible: number }
function Rate({ plan }: { plan: Scenario }) {
  const [score, setScore] = useState<Score>()
  useEffect(() => {
    let active = true
    operation<Score[]>('accuracy', { p_version: plan.id.slice(7) })
      .then((result) => {
        if (active && result?.[0]?.eligible) setScore(result[0])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [plan.id])
  if (!score) return null
  return (
    <div>
      <strong>{plan.name}</strong> · {score.hits} acertos em {score.eligible} jogos (
      {(score.hits / score.eligible).toLocaleString('pt-BR', {
        style: 'percent',
        maximumFractionDigits: 1,
      })}
      )
    </div>
  )
}
export default function Accuracy({ plans }: { plans: Scenario[] }) {
  return (
    <div className="accuracy">
      {plans
        .filter((p) => p.author)
        .map((p) => (
          <Rate plan={p} key={p.id} />
        ))}
      <small>
        Acerto é prever vitória, empate ou derrota. Só contam jogos com placar final e palpite público
        registrado antes do início.
      </small>
    </div>
  )
}
