import {Suspense} from 'react'
import {Loading} from '../../generated-ui/src/Feedback'
import {PrivateArea,type Query} from '../PrivateArea'
export const dynamic='force-dynamic'
export default function Page(props:Query){
  return <Suspense fallback={<Loading>Buscando criadores…</Loading>}><PrivateArea {...props} admin/></Suspense>
}
