import {updates} from './football-data.mjs'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const calendar = fileURLToPath(new URL('../data/2027/calendar.json', import.meta.url))
const envFile = new URL('../../backend/.env', import.meta.url)
const endpoint = 'https://api.football-data.org/v4/competitions/BSA/matches?season=2027'
export function merge(matches, payload) {
  const pending = updates(payload)
  const ids = new Set()
  const result = matches.map(game => {
    const key = game.mandante + '/' + game.visitante
    const api = pending.get(key) ?? game.api
    pending.delete(key)
    if (!api) return game
    if (ids.has(api.id)) throw Error('ID repetido: ' + api.id)
    ids.add(api.id)
    return { ...game, api }
  })
  if (pending.size) throw Error('Confronto desconhecido')
  return result
}

export async function sync(token, path = calendar, request = fetch) {
  const res = await request(endpoint, {
    headers: { 'X-Auth-Token': token }, signal: AbortSignal.timeout(15000),
  })
  if (res.status === 404) return 'Temporada indisponível. Calendário preservado.'
  if (!res.ok) throw Error('HTTP ' + res.status)
  const data = JSON.parse(readFileSync(path, 'utf8'))
  const matches = merge(data.matches, await res.json())
  if (JSON.stringify(matches) === JSON.stringify(data.matches)) return 'Sem alterações.'
  const temp = path + '.' + process.pid + '.tmp'
  writeFileSync(temp, JSON.stringify({ updatedAt: new Date().toISOString(), matches }, null, 2) + '\n')
  renameSync(temp, path)
  return 'Calendário atualizado.'
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const token = process.env.FOOTBALL_API_KEY ||
    (existsSync(envFile) && parseEnv(readFileSync(envFile,'utf8')).FOOTBALL_API_KEY)
  try {
    if (token) console.log(await sync(token))
    else console.warn('FOOTBALL_API_KEY ausente. Usando calendário salvo.')
  } catch (err) {
    console.error('Calendário preservado.', err.message)
    if (process.env.npm_lifecycle_event !== 'predev') process.exitCode = 1
  }
}
