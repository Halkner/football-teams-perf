import type {Legacy,Result} from '../generated-ui/src/season'
import teams from '../generated-ui/data/legacy.json'
import projections from '../generated-ui/data/plans.json'
export const files=teams as unknown as Record<string,Legacy>
export const plans=projections as unknown as {team:string;projections:{matchId:number;r:Result}[]}[]
