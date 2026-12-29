// Executar após sincronizar o calendário. Conferir o SQL antes de aplicar no SQL Editor.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const quote = (s) => "'" + s.replaceAll("'", "''") + "'"
export function fixturesSQL(matches) {
  const statements = []
  for (const { mandante, visitante, api } of matches) {
    if (!api) continue
    if (api.status === 'POSTPONED' || api.status === 'CANCELLED') {
      statements.push(
        'delete from projeta_private.fixtures where season=2027 and home=' +
          quote(mandante) +
          ' and away=' +
          quote(visitante) +
          ' and home_goals is null;',
      )
      continue
    }
    if (!api.utcDate || !['TIMED', 'FINISHED', 'IN_PLAY', 'PAUSED'].includes(api.status)) continue
    const [home, away] = api.status === 'FINISHED' ? api.score : [null, null]
    if (api.status === 'FINISHED' && ![home, away].every((n) => Number.isInteger(n) && n >= 0))
      throw Error('Placar inválido')
    statements.push(
      'insert into projeta_private.fixtures(season,home,away,kickoff,home_goals,away_goals) values(2027,' +
        [
          quote(mandante),
          quote(visitante),
          quote(new Date(api.utcDate).toISOString()),
          home ?? 'null',
          away ?? 'null',
        ].join(',') +
        ') on conflict(season,home,away) do update set kickoff=excluded.kickoff,home_goals=excluded.home_goals,away_goals=excluded.away_goals where projeta_private.fixtures.home_goals is null or excluded.home_goals is not null;',
    )
  }
  return statements.length
    ? ['begin;',
       "do $$ begin if to_regprocedure('public.fc_calendar()') is not null then raise exception 'Use o workflow partidas.yml após 018'; end if; end $$;",
       ...statements, 'commit;'].join('\n')
    : '-- Sem horários confirmados disponíveis.'
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { matches } = JSON.parse(
    readFileSync(new URL('../data/2027/calendar.json', import.meta.url), 'utf8'),
  )
  console.log(fixturesSQL(matches))
}
