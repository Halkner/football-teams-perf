import { ArrowUpRight, Trophy } from 'lucide-react'
import Badge from './Badge'
import { outcomes, type standings, type Year } from './season'

type Props = { table: ReturnType<typeof standings>; team: string; year: Year }
const zones = [
  ['groups', 'Libertadores · grupos'],
  ['playoff', 'Pré-Libertadores'],
  ['sula', 'Sul-Americana'],
  ['down', 'Rebaixamento'],
]
const archive = 'https://ge.globo.com/rs/futebol/brasileirao-serie-a/noticia/2026/12/02/brasileirao-2026-veja-todos-classificados-para-a-libertadores-sul-americana-e-rebaixados.ghtml'
const regulation = 'https://stcbfsiteprdimgbrs.blob.core.windows.net/img-site/cdn/REC_Brasileiro_Serie_A_2027_bf53ea2cb5.pdf'

function zone(position: number, club: string, final2026: boolean) {
  if (position >= 17) return 'down'
  if (final2026) {
    if (club === 'Grêmio' || position <= 5) return 'groups'
    return position <= 7 ? 'playoff' : position <= 13 ? 'sula' : ''
  }
  return position <= 4 ? 'groups' : position === 5 ? 'playoff' : position <= 11 ? 'sula' : ''
}

function finished(table: Props['table']) {
  return table.length === 20 && table.every(t => t.played === 38)
}

export function SeasonSummary({table,team,year}: Props) {
  const index = table.findIndex(t => t.team === team)
  if (!finished(table) || index < 0) return null
  const row = table[index]
  return <section className="season-summary" aria-label="Resumo da temporada">
    <div><Trophy size={25}/><div><small>Temporada encerrada · {year}</small>
      <strong>{index === 0 ? 'Campeão brasileiro' : team} · {index+1}º lugar</strong></div></div>
    <div><b>{row.pts} pts</b><span>{row.wins}V · {row.draws}E · {row.losses}D</span></div>
    <div><b>{row.rate}</b><span>Aproveitamento</span></div>
  </section>
}

export default function Ranking({table,team,year,full,open,choose}: Props & {
  full: boolean; open: () => void; choose: (club:string) => void
}) {
  const started = table.some(t => t.played)
  const final = finished(table)
  const historical = year === 2026 && final
  const pos = table.findIndex(t => t.team === team)
  const start = full ? 0 : Math.max(0, Math.min(pos-1, table.length-3))
  return <section className={'card standings' + (full ? ' all-clubs' : '') + (started ? '' : ' preseason')}>
    <div className="row">
      <h2>Classificação{full && final ? ' final' : ''}</h2>
      {!full && <button data-return-focus="ranking" aria-label="Ver classificação" onClick={open}><ArrowUpRight/></button>}
      {full && <span className="rank-season">{year} · Resultados reais</span>}
    </div>
    {full && <p>{started ? 'Selecione um clube para ver suas projeções.' : 'Aguardando os primeiros resultados. Clubes em ordem alfabética. Selecione um para ver as projeções.'}</p>}
    {full && started && <div className="rank-key" aria-label="Legenda da tabela">
      <span><b>J</b> jogos</span><span><b>V</b> vitórias</span>
      <span><b>E</b> empates</span><span><b>D</b> derrotas</span>
    </div>}
    <table aria-label={'Classificação real de '+year}>
      {full && <thead><tr>
        <th>#</th><th>Clube</th><th>Pts</th>
        {['J','V','E','D','GP','GC','SG','%','Últimos 5'].map(x => <th key={x}>{x}</th>)}
      </tr></thead>}
      <tbody>{table.slice(start,full ? undefined : start+3).map((row,i) => {
        const place = start + i + 1
        const band = started ? zone(place,row.team,historical) : ''
        const label = zones.find(z=>z[0]===band)?.[1]
        return <tr key={row.team} className={row.team === team ? 'selected' : ''}>
          <td data-zone={band} aria-label={label ? place+'º · '+label : undefined}>{started ? place : '–'}</td>
          <th scope="row">
            <button className="rank-team" data-return-focus={'rank-'+row.team} onClick={() => choose(row.team)}>
              <Badge team={row.team}/>{row.team}
            </button>
          </th>
          <td><b>{row.pts}{!full && ' pts'}</b></td>
          {full && <>
            <td data-stat="J">{row.played}</td><td data-stat="V">{row.wins}</td><td data-stat="E">{row.draws}</td><td data-stat="D">{row.losses}</td>
            <td data-stat="GP">{row.gf}</td><td data-stat="GC">{row.gf-row.gd}</td><td data-stat="SG">{row.gd > 0 ? '+' : ''}{row.gd}</td>
            <td data-stat="%">{row.rate}</td>
            <td><span className="form-strip">{row.form.length ? row.form.map((r,k) =>
              <span key={k} data-result={r} title={outcomes[r]}>{r}</span>) : '–'}</span></td>
          </>}
        </tr>
      })}</tbody>
    </table>
    {full && <div className="rank-guide">
      {started && <>
        <div className="rank-zones">{zones.map(([id, name])=><span key={id} data-zone={id}>{name}</span>)}</div>
        {historical ? <p>Vagas após as copas, incluindo o Grêmio pela Copa do Brasil. <a href={archive} target="_blank" rel="noreferrer">Desfecho de 2026 ↗</a></p> :
          <p>Faixas provisórias. As copas podem redistribuir vagas. A Sul-Americana recebe os seis melhores fora da Libertadores. <a href={regulation} target="_blank" rel="noreferrer">Regulamento da CBF ↗</a></p>}
      </>}
      <p><b>Pts</b> pontos · <b>GP</b> gols pró · <b>GC</b> gols contra · <b>SG</b> saldo de gols · <b>%</b> aproveitamento.</p>
      <p>Últimos 5 jogos do mais antigo ao mais recente. Desempate por vitórias, saldo e gols pró. Entre dois clubes, também vale o confronto direto completo. Sem dados de cartões, empates restantes aparecem em ordem alfabética.</p>
    </div>}
  </section>
}
