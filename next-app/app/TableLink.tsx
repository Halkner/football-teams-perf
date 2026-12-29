'use client'
import Link, { useLinkStatus } from 'next/link'

function TableStatus() {
  const {pending} = useLinkStatus()
  return <span role="status">{pending ? 'Carregando…' : 'Classificação'}</span>
}

export default function TableLink({href}:{href:string}) {
  return <Link href={href} prefetch={false}><TableStatus/></Link>
}
