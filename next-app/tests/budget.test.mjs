import {test} from 'node:test'
import assert from 'node:assert/strict'
import {renderBudget} from '../app/renderBudget.ts'

test('deduplica apenas tarefas simultâneas e repõe o orçamento gradualmente',async()=>{
  let clock=0,calls=0
  const render=renderBudget(2,5000,1,()=>clock)
  const run=async()=>{calls++;return new ArrayBuffer(1)}
  const first=render('a',run)
  assert.equal(render('a',run),first)
  assert.equal(render('b',run),null)
  await first
  await render('a',run)
  assert.equal(calls,2)
  clock=4999
  assert.equal(render('a',run),null)
  clock=5001
  await render('b',run)
  assert.equal(calls,3)
})
test('falha de geração libera a vaga',async()=>{
  const render=renderBudget(2,5000,1)
  await assert.rejects(render('x',async()=>{throw Error('erro simulado')}))
  assert.ok(await render('x',async()=>new ArrayBuffer(1)))
})
