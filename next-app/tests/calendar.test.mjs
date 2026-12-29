import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {generate} from '../fixture.mjs'

test('calendário por temporada, mudanças parciais e última versão válida',t=>{
  const folder=mkdtempSync(join(tmpdir(),'projeta-calendar-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  const out=pathToFileURL(folder+sep)
  const source=JSON.parse(readFileSync(new URL('../../frontend/data/2027/calendar.json',import.meta.url)))
  for(const game of source.matches) delete game.api
  const season=()=>JSON.parse(readFileSync(join(folder,'matches2027.json')))
  assert.equal(generate(source,out),5)
  assert.equal(generate(source,out),0)
  assert.equal(season()[0].status,'BASE')
  const original=season()[1]
  const game=source.matches[0]
  game.api={id:1,matchday:3,utcDate:null,status:'POSTPONED',score:null}
  assert.equal(generate(source,out),1)
  assert.equal(season()[0].utc,null)
  assert.equal(season()[0].round,3)
  Object.assign(game.api,{status:'TIMED',utcDate:'2027-02-12T00:00:00Z'})
  assert.equal(generate(source,out),1)
  assert.equal(season()[0].utc,game.api.utcDate)
  Object.assign(game.api,{status:'FINISHED',score:[0,0]})
  assert.equal(generate(source,out),1)
  assert.deepEqual(season()[0].score,[0,0])
  assert.deepEqual(season()[1],original)
  const snapshot=()=>readdirSync(folder).map(name=>readFileSync(join(folder,name),'utf8'))
  const before=snapshot()
  for(const patch of [{score:[0,null]},{utcDate:'invalid'},{matchday:39},{id:null}]){
    const broken=structuredClone(source)
    Object.assign(broken.matches[0].api,patch)
    assert.throws(()=>generate(broken,out))
    assert.deepEqual(snapshot(),before)
  }
  source.matches.pop()
  assert.throws(()=>generate(source,out))
  assert.deepEqual(snapshot(),before)
})
