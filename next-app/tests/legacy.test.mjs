import { test } from 'node:test'
import assert from 'node:assert/strict'
import { legacyPath } from '../app/legacy.ts'

const resolve = (hash, search='') => legacyPath({hash,search})
test('preserva acentos, anos e IDs públicos',()=>{
  assert.equal(resolve('#/projecoes/2027/S%C3%A3o%20Paulo'),'/equipes/S%C3%A3o%20Paulo/2027')
  assert.equal(resolve('#/projecoes/2027/Flamengo/v1'),'/projecao/v1')
  assert.equal(resolve('#/calendario/2027/Bahia'),'/equipes/Bahia/2027/calendario')
  assert.equal(resolve('#/classificacao/2026/Bahia'),'/classificacao/2026?equipe=Bahia')
  assert.equal(resolve('#/projecoes/2026/Bahia/historico'),'/equipes/Bahia/2026/historico')
  assert.equal(resolve('#/projecoes/2027/Bahia/pessoal'),'/minhas')
  assert.equal(resolve('#/criador/'+'b'.repeat(64)),'/criador/'+'b'.repeat(64))
})
test('ignora callback, caminhos externos e fragmentos inválidos',()=>{
  for(const search of ['?code=test','?error=access_denied'])
    assert.equal(resolve('#/projecoes/2027/Flamengo/v1',search),null)
  for(const club of ['%','..','%2F%2Fhost','%252f','a/b/c'])
    assert.equal(resolve('#/projecoes/2027/'+club),null)
})
