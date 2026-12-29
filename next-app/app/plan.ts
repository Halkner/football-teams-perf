// Mesmo cenário simulado de frontend/tests/journeys.py
import opponents from './opponents.json'

let total = 0
const rows = opponents.map((opponent, i) => {
  const round = i + 1
  const points = round === 7 || round === 28 ? 0 : round <= 11 ? 1 : 3
  total += points
  return {round, opponent, points, total}
})
export const plan = {id:'v1', name:'Projeção original', author:'Autor de teste', rows, total}

export const creatorId = 'a'.repeat(64)
export const teamPath = '/equipes/Flamengo/2027'
export const publicPath = '/projecao/' + plan.id
export const creatorPath = '/criador/' + creatorId
