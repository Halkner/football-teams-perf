import { save, updatePlan, removePlan } from './plans'
import type { Picks, Scenario, Year } from './season'

export async function persistPlan(team: string, year: Year, name: string, picks: Picks, original?: Scenario) {
  const id = original ? await updatePlan(original, name, picks) : await save(team, year, name, picks)
  const now = new Date().toISOString()
  return { id, createdAt: original ? original.createdAt : now, updatedAt: original ? now : undefined }
}

export function deletePlan(plan: Scenario) {
  return removePlan(plan.id)
}
