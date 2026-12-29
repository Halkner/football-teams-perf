import { persistPlan } from './planWrites'
import { useState } from 'react'
import { fixtures, locked } from './season'
import { listGuests, type SavedPlan } from './plans'

function pendingImport() {
  try {
    return sessionStorage.getItem('projeta:import') ?? ''
  } catch {
    return ''
  }
}
export default function ImportPlans({
  plans,
  done,
  initialId,
  automatic = false,
  context,
}: {
  plans: SavedPlan[]
  done: (p: SavedPlan) => void
  initialId?: string
  automatic?: boolean
  context?: { year: number; team: string }
}) {
  const [pending, setPending] = useState(pendingImport)
  const [local] = useState(listGuests)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [choice, setChoice] = useState(initialId ?? pending)
  const [name, setName] = useState('')
  const same = (a: SavedPlan, b: SavedPlan) => a.season === b.season && a.team === b.team
  const candidates = local.filter((g) => {
    const available = fixtures(g.season, g.team).filter((match) => !locked(match))
    return (
      available.length > 0 &&
      !plans.some(
        (p) =>
          same(p, g) &&
          available.every((match) => p.picks[match.key] && p.picks[match.key] === g.picks[match.key]),
      )
    )
  })
  const item = candidates.find((g) => g.id === choice)
  function cancel() {
    setPending('')
    setChoice('')
    setError('')
    setName('')
    try {
      sessionStorage.removeItem('projeta:import')
    } catch {
      /* sem armazenamento */
    }
  }
  if (automatic && (!pending || !item || item.team !== context?.team || item.season !== context.year))
    return null
  if (initialId && !item)
    return <p role="status">O cenário já está na conta ou não há jogos disponíveis para importar.</p>
  if (!candidates.length) return null
  const title = name || item?.name || ''
  const conflict =
    item && plans.some((p) => same(p, item) && p.name.toLowerCase() === title.trim().toLowerCase())
  async function submit() {
    if (!item || busy || conflict || !title.trim()) return
    setBusy(true)
    try {
      const playable = fixtures(item.season, item.team).filter((g) => !locked(g))
      const picks = Object.fromEntries(
        playable.filter((g) => item.picks[g.key]).map((g) => [g.key, item.picks[g.key]]),
      )
      if (!playable.length || Object.keys(picks).length !== playable.length)
        throw Error('Não há palpites disponíveis para todos os jogos restantes.')
      const stored = await persistPlan(item.team, item.season, title.trim(), picks)
      cancel()
      done({
        team: item.team,
        season: item.season,
        ...stored,
        picks,
        name: title.trim(),
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao importar.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card import">
      <h2>Importar simulação local</h2>
      <p>
        Apenas os jogos ainda disponíveis serão importados para a conta atual. A cópia deste navegador
        será mantida.
      </p>
      {!automatic && !initialId && (
        <select
          aria-label="Simulação local"
          disabled={busy}
          value={choice}
          onChange={(e) => {
            setChoice(e.target.value)
            setName('')
            setError('')
          }}
        >
          <option value="">Selecionar simulação</option>
          {candidates.map((g) => (
            <option key={g.id} value={g.id}>
              {g.team} · {g.season} · {g.name}
            </option>
          ))}
        </select>
      )}
      {item && (
        <>
          <p>
            {item.team} · {item.season} · {item.name}
          </p>
          <input
            placeholder={item.name}
            aria-label="Nome na conta"
            value={name}
            disabled={busy}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
          />
          {conflict && <p role="alert">Já existe uma projeção com esse nome. Escolha outro.</p>}
          {error && <p role="alert">{error} A cópia local foi mantida.</p>}
          <div className="actions">
            <button disabled={busy || !!conflict || !title.trim()} onClick={submit}>
              {busy ? 'Importando…' : 'Importar para minha conta'}
            </button>
            {!initialId && (
              <button disabled={busy} onClick={cancel}>
                Agora não
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
