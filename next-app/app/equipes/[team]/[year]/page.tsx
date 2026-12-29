import {Suspense} from 'react'
import {Loading} from '../../../../generated-ui/src/Feedback'
import {notFound} from 'next/navigation'
import {useRpc} from '../../../publicRpc'
import TeamPicker from '../../../TeamPicker'
import Upcoming from '../../../Upcoming'
import Link from 'next/link'
import {Cards} from '../../../Cards'
import {teamPath} from '../../../plan'
import {historicalPicks,readTeam,type TeamProps} from '../../../season'
export async function generateMetadata({params}:TeamProps){
  const {team,year,path}=await readTeam(params)
  return {title:team+' · '+year+' | Projeta FC',alternates:{canonical:path}}
}
export default async function Team({params,searchParams}:TeamProps & {searchParams:Promise<{pagina?:string}>}){
  const page=Number((await searchParams).pagina??1)
  if(!Number.isSafeInteger(page)||page<1||page>100000) notFound()
  const {team,year,path}=await readTeam(params)
  const historical=year===2026 && historicalPicks(team)
  return <>
    <TeamPicker key={path} team={team} year={year}/>
    {(useRpc || path===teamPath) ? <Suspense fallback={<Loading>Buscando projeções de {team}…</Loading>}><Cards team={team} year={year} page={page}/></Suspense> :
      !historical && <p>Sem projeções nesta prévia.</p>}
    {historical && <Link prefetch={false} href={path+'/historico'}>Ver projeção de 2026</Link>}
    <Upcoming team={team} year={year}/>
  </>
}

export const dynamic = 'force-dynamic'
