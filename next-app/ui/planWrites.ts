import {updatePlan,removePlan} from '../app/minhas/save'
import type {Picks,Scenario,Year} from '../generated-ui/src/season'

export async function persistPlan(team:string,year:Year,name:string,picks:Picks,original?:Scenario){
  const expected=original?.updatedAt??original?.createdAt
  if(original&&!expected) throw Error('Reabra a projeção antes de editar.')
  const result=await updatePlan(original?.id??null,expected??'',name,picks,team,year)
  if(typeof result==='string')throw Error(result)
  return result
}

export async function deletePlan(plan:Scenario){
  const version=plan.updatedAt??plan.createdAt
  if(!version||!await removePlan(plan.id,version,!!plan.updatedAt))
    throw Error('Não foi possível excluir. Recarregue a lista para conferir a versão atual.')
}
