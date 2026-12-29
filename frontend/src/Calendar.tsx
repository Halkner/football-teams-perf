import { Loading, LoadError } from './Feedback'
import { useState } from 'react'
import { ArrowUpRight, CalendarDays } from 'lucide-react'
import Badge from './Badge'
import PlanOptions from './PlanOptions'
import PlanSelect from './PlanSelect'
import { useTabChoice } from './navigation'
import { useClubPlans } from './useClubPlans'
import { guestPlans } from './plans'
import { outcomes, type Match, type Year } from './season'

const statuses: Record<string, string> = {
  POSTPONED: 'Adiado', CANCELLED: 'Cancelado', SUSPENDED: 'Suspenso',
  IN_PLAY: 'Em jogo', PAUSED: 'Intervalo', FINISHED: 'Finalizado',
  AWARDED: 'Encerrado', BASE: 'Data provisória', SCHEDULED: 'Sem horário',
}
const months = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const pending = new Set(['POSTPONED','CANCELLED','SUSPENDED'])
const pad = (n:number) => String(n).padStart(2,'0')

// As janelas da tabela básica podem começar num mês e terminar no seguinte.
function calendarDate(g: Match) {
  const dates = g.date.split(' · ')[0]
  const first = dates.match(/^(\d+)[^/]*\/(\d+)/)
  const last = dates.match(/(\d+)\/(\d+)$/)
  if (!first || g.status === 'POSTPONED') return { month: 13, day: 0, label: 'A definir' }
  const day = Number(first[1])
  const month = Number(first[2])
  const from = pad(day)+'/'+pad(month)
  const to = last ? pad(+last[1])+'/'+pad(+last[2]) : from
  const label = g.status === 'BASE'
    ? from === to ? from : from+' a '+to
    : dates.replace(', ', ' · ')
  return { month, day, label }
}

type Props = { games: Match[]; year: Year; team:string; user:string; initial?:string; origin?:string; updated?:string | null; open:(id:string)=>void }

export default function Calendar({games,year,team,user,initial,origin,updated,open}: Props) {
  const [retry, setRetry] = useState(0)
  const scope = ['calendar', user || 'guest', year, team].join(':')
  const [selection,setSelection] = useTabChoice(scope,'plan')
  const [month,setMonth] = useTabChoice(scope,'month')
  const [venue,setVenue] = useTabChoice(scope,'venue')
  const [status,setStatus] = useTabChoice(scope,'status')
  const [picked,setPicked] = useState(initial)
  const [requestedPicks, setRequestedPicks] = useState(false)
  const choice = picked ?? selection
  const showPicks = requestedPicks || (!!choice && choice !== 'none')
  const result = useClubPlans(showPicks ? team : '', year, user, retry)
  const local = showPicks && user ? guestPlans(team,year).map(p=>({...p,local:true,id:'device:'+p.id})) : []
  const plans = [...(result?.plans ?? []), ...local]
  const plan = !result || choice === 'none' ? undefined : plans.find(p=>p.id===choice) ?? (!choice ? plans[0] : undefined)
  const ordered = games.map(g=>({g,...calendarDate(g)}))
    .sort((a,b)=>a.month-b.month || a.day-b.day || a.g.round-b.g.round)
  const upcoming = ordered.find(({g})=>!g.score && !pending.has(g.status))
  const nextPick = upcoming && plan?.picks[upcoming.g.key]
  const filtered = ordered.filter(({g,month:m})=>
    (!month || String(m)===month) && (!venue || venue===g.venue) &&
    (!status || (status==='played' ? !!g.score : status==='next' ? !g.score && !pending.has(g.status) : pending.has(g.status))))
  const groups = [...new Set(ordered.map(item=>item.month))]
  const name = (m:number) => months[m-1] ?? 'Data a definir'
  const hasProvisionalDates = games.some(g => g.status === 'BASE')
  const reset = () => {setMonth(''); setVenue(''); setStatus('')}
  return <section className="card schedule">
    <div className="row"><h2>Calendário</h2><span className="rank-season">{games.length} jogos · {year}</span></div>
    <p className="calendar-note">Horários de Brasília.{hasProvisionalDates && <> <a href="https://ge.globo.com/futebol/brasileirao-serie-a/noticia/2026/12/19/brasileirao-2027-cbf-divulga-tabela.ghtml" target="_blank" rel="noreferrer">Datas provisórias ↗</a> podem mudar. Intervalos aparecem no mês de início.</>}</p>
    {updated && <small className="calendar-updated">Atualizado em <time dateTime={updated}>
      {new Date(updated).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
    </time></small>}
    {upcoming && <div className="next-match">
      <div><CalendarDays size={22}/><div>
        <small>{['IN_PLAY','PAUSED'].includes(upcoming.g.status) ? 'Em andamento' : 'Próximo jogo'} · {upcoming.g.round}ª rodada</small>
        <strong>{upcoming.label}</strong></div></div>
      <div className="cal-match"><Badge team={upcoming.g.home}/>{upcoming.g.home} <b>×</b> {upcoming.g.away}<Badge team={upcoming.g.away}/></div>
      {upcoming.g.status !== 'BASE' && <span>{statuses[upcoming.g.status] ?? 'Agendado'}</span>}
      {plan && <div className="next-pick" role="status">
        <span>Palpite para {team}</span>
        <b data-result={nextPick}>{nextPick ? outcomes[nextPick] : 'Sem palpite'}</b>
      </div>}
    </div>}
    <div className="cal-filters">
      <select aria-label="Mês" value={month} onChange={e=>setMonth(e.target.value)}>
        <option value="">Todos os meses</option>
        {groups.map(m=><option key={m} value={m}>{name(m)}</option>)}
      </select>
      <select aria-label="Mando" value={venue} onChange={e=>setVenue(e.target.value)}>
        <option value="">Casa e fora</option><option value="CASA">Em casa</option><option value="FORA">Fora</option>
      </select>
      <select aria-label="Situação dos jogos" value={status} onChange={e=>setStatus(e.target.value)}>
        <option value="">Todos os jogos</option><option value="next">Próximos e em jogo</option><option value="played">Encerrados</option>
        <option value="pending">Adiados, suspensos ou cancelados</option>
      </select>
      {(month || venue || status) && <button onClick={reset}>Limpar filtros</button>}
    </div>
    <div className="plan-filter">
      <p className="cal-count" role="status">{filtered.length ? filtered.length + (filtered.length===1 ? ' jogo encontrado' : ' jogos encontrados') : 'Nenhum jogo com estes filtros.'}</p>
      {!showPicks && <button onClick={() => setRequestedPicks(true)}>Mostrar palpites</button>}
      {showPicks && !result && <Loading>Carregando palpites…</Loading>}
      {result && !!plans.length && <label>Palpites de
        <PlanSelect label="Projeção do calendário" value={plan?.id ?? 'none'} plan={plan} games={games}
          fallback="Sem palpites" onChange={e=>{
          setPicked(e.target.value)
          setSelection(e.target.value)
          window.history.replaceState({...window.history.state, calendarPlan:e.target.value},'')
        }}>
          <option value="none">Sem palpites</option>
          <PlanOptions plans={plans} games={games}/>
        </PlanSelect>
      </label>}
      {result && !plans.length && !result.warning && <span>Ainda não há projeções deste time para mostrar aqui.</span>}
      {result && !result.warning && origin !== (plan?.id ?? '') && <button data-return-focus="calendar-plan" onClick={()=>open(plan?.id ?? '')}>
        {plan ? 'Ver projeção' : plans.length ? 'Ver projeções' : 'Abrir página do time'} <ArrowUpRight size={17}/></button>}
      {result?.warning && (
        <LoadError retry={() => setRetry(n => n + 1)}>
          Não conseguimos carregar todos os palpites. Você ainda pode consultar os jogos.
        </LoadError>
      )}
      {result && !result.warning && !!choice && choice !== 'none' && !plan && (
        <p role="status">Esta projeção não está mais disponível.{!!plans.length && ' Escolha outra para ver os palpites.'}</p>
      )}
    </div>
    {groups.map(m=>{
      const entries = filtered.filter(item=>item.month===m)
      if (!entries.length) return null
      return <section className="cal-month" key={m}>
        <h3>{name(m)}</h3>
        <table aria-label={name(m)}><tbody>{entries.map(({g,label})=>{
          const pick = plan?.picks[g.key]
          return <tr key={g.key}>
            <td><span>R{g.round}</span> {label}</td>
            <td><div className="cal-match">
              <span>{g.home}<Badge team={g.home}/></span>
              <b>{g.score?.join(' × ') ?? '×'}</b>
              <span><Badge team={g.away}/>{g.away}</span>
            </div></td>
            <td>{statuses[g.status] ?? 'Agendado'}</td>
            {plan && <td>{pick ? <span data-result={pick}>Palpite · {outcomes[pick]}</span> : 'Sem palpite'}</td>}
          </tr>
        })}</tbody></table>
      </section>
    })}
  </section>
}
