import {Suspense} from 'react'
import {Loading} from '../generated-ui/src/Feedback'
import {Cards} from './Cards'
import TeamPicker from './TeamPicker'
import Upcoming from './Upcoming'

import {teamPath} from './plan'
export const metadata={alternates:{canonical:teamPath}}
export default function Home(){return <><TeamPicker team="Flamengo" year={2027}/><Suspense fallback={<Loading>Buscando projeções de Flamengo…</Loading>}><Cards/></Suspense>
  <Upcoming team="Flamengo" year={2027}/></>}
export const dynamic = 'force-dynamic'
