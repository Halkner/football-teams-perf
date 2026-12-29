import { useState } from 'react'
import { badges } from './season'

export default function Badge({ team }: { team: string }) {
  const [failed, setFailed] = useState('')
  return failed === team ? (
    <b>{team.slice(0, 3).toUpperCase()}</b>
  ) : (
    <img alt="" src={badges[team]} onError={() => setFailed(team)} />
  )
}
