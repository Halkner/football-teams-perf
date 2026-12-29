import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, copyFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { merge, sync } from './sync.mjs'

const source = new URL('../data/2027/calendar.json', import.meta.url)
const base = JSON.parse(readFileSync(source)).matches.map(({mandante, visitante, rodada, datas}) =>
  ({mandante, visitante, rodada, datas}))
const payload = matches => ({ competition: {code:'BSA'}, matches })
const fixture = {
  id: 123, homeTeam: {name:'Vila Nova FC'}, awayTeam: {id:1783},
  season: {startDate:'2027-01-27'}, matchday:1,
  utcDate:'2027-01-28T00:30:00Z', status:'TIMED',
}
const game = games => games.find(g => g.mandante === 'Vila Nova' && g.visitante === 'Flamengo')
test('380 jogos, 20 clubes por rodada, returno invertido', () => {
  assert.equal(base.length,380)
  assert.equal(new Set(base.map(g => g.mandante+'/'+g.visitante)).size,380)
  for (let r=1;r<=38;r++) {
    const round = base.filter(g => g.rodada===r)
    assert.equal(round.length,10)
    assert.equal(new Set(round.flatMap(g => [g.mandante,g.visitante])).size,20)
  }
  for (const g of base.slice(0,190))
    assert.ok(base.some(h => h.rodada===g.rodada+19 && h.mandante===g.visitante && h.visitante===g.mandante))
})
test('resposta completa em ordem inversa, nova data, rodada e ID em resposta parcial', () => {
  const ids = [1777,4286,1779,4241,1771,1783,1765,1767,1766,4364,1769,1768,6685,1776,1780,1782]
  const names = ['Bahia','Bragantino','Corinthians','Coritiba','Cruzeiro','Flamengo','Fluminense','Grêmio','Atlético-MG','Mirassol','Palmeiras','Athletico-PR','Santos','São Paulo','Vasco','Vitória']
  const team = name => ({id:ids[names.indexOf(name)],name})
  const all = base.map((g,i) => ({...fixture,id:i+1,homeTeam:team(g.mandante),awayTeam:team(g.visitante),matchday:g.rodada}))
  const first = merge(base,payload(all.reverse()))
  assert.equal(first.filter(g => g.api).length,380)
  const moved = {...fixture,id:999,utcDate:'2027-05-09T20:00:00Z',matchday:12}
  const next = merge(first,payload([moved]))
  assert.equal(game(next).api.utcDate,moved.utcDate)
  assert.equal(game(next).api.matchday,12)
  assert.equal(game(next).api.id,999)
  assert.deepEqual(next.filter(g=>g!==game(next)),first.filter(g=>g!==game(first)))
  assert.deepEqual(merge(next,payload([moved])),next)
})
test('adiamento sem data, remarcação e placar zero', () => {
  const postponed = merge(base,payload([{...fixture,status:'POSTPONED',utcDate:null}]))
  assert.equal(game(postponed).api.utcDate,null)
  const finished = merge(postponed,payload([{...fixture,status:'FINISHED',score:{fullTime:{home:0,away:2}}}]))
  assert.deepEqual(game(finished).api.score,[0,2])
  assert.equal(game(finished).api.utcDate,fixture.utcDate)
})
test('gravação real em pasta temporária, falhas e repetições preservam o último JSON', async t => {
  const dir = mkdtempSync(join(tmpdir(),'bsa-'))
  const path = join(dir,'calendar.json')
  copyFileSync(source,path)
  t.after(()=>{unlinkSync(path);rmdirSync(dir)})
  const run = (matches,status=200) => sync('mock',path,async()=>Response.json(payload(matches),{status}))
  await run([fixture])
  const saved = readFileSync(path,'utf8')
  assert.equal(game(JSON.parse(saved).matches).api.id,123)
  await run([fixture])
  await run([])
  await run([],404)
  for (const status of [401,429,500]) await assert.rejects(run([],status))
  await assert.rejects(sync('mock',path,async()=>{throw Error('offline')}))
  await assert.rejects(run([fixture,fixture]))
  for (const change of [{utcDate:'inválida'},{season:{startDate:'2026-01-01'}},{awayTeam:{name:'Outro'}},{status:'FINISHED'}])
    await assert.rejects(run([{...fixture,...change}]))
  assert.equal(readFileSync(path,'utf8'),saved)
})
