'use client'
import RouteFailure from '../ui/RouteFailure'

export default function Failure({reset}:{reset:()=>void}){
  return <RouteFailure kind="page" reset={reset}/>
}
