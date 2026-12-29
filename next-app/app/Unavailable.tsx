'use client'
import {useRouter} from 'next/navigation'
import {useTransition} from 'react'

import {LoadError,Loading} from '../generated-ui/src/Feedback'

export default function Unavailable(){
  const router=useRouter()
  const [pending,start]=useTransition()
  return pending?<Loading>Buscando projeções…</Loading>:
    <LoadError retry={()=>start(()=>router.refresh())}/>
}
