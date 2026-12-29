import {test} from 'node:test'
import assert from 'node:assert/strict'
import {destination} from '../auth/config.ts'

test('aceita apenas áreas internas conhecidas no retorno',()=>{
  for(const value of ['/minhas','/admin']) assert.equal(destination(value),value)
  for(const value of [null,'//host','https://host','/%2fhost','/admin/../x','/minhas?next=//host'])
    assert.equal(destination(value),'/')
})
