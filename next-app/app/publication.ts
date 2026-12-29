import {publicPlan,useRpc} from './publicRpc'
import {readFile} from 'node:fs/promises'
import {cache} from 'react'
import {plan,creatorId} from './plan'

// Estado do ensaio de integração, definido apenas no processo de teste local.
const original={...plan,creatorId,team:'Flamengo',year:2027,main:false}
export const publications = cache(async ():Promise<typeof original[] | undefined> => {
  const file = process.env.PROJETA_TEST_PUBLICATION
  if (!file) return [original]
  try {
    const state = await readFile(file,'utf8')
    if (state === 'published') return [original]
    if (state === 'updated') return [{...original,name:'Cenário atualizado',author:'Canal atualizado'}]
    if (state === 'removed') return []
    if (state === 'homonyms') return [original,{...original,creatorId:'b'.repeat(64),id:'v2',name:'Outro cenário'}]
  } catch {
    // Falha de leitura não significa que a publicação foi retirada.
  }
  return undefined
})

export async function publication(id:string){
  if(useRpc) return publicPlan(id)
  const list=await publications()
  return list && (list.find(item=>item.id===id)??null)
}
