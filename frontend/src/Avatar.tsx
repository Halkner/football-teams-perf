import { useState } from 'react'
import { CircleUserRound } from 'lucide-react'

export default function Avatar({ logo, google }: { logo?: string; google?: string }) {
  const [failed, setFailed] = useState<string[]>([])
  const src = [logo, google].find((url) => url && !failed.includes(url))
  return src ? (
    <img
      key={src}
      className="account-avatar"
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed((prev) => [...prev, src])}
    />
  ) : (
    <CircleUserRound size={20} aria-hidden />
  )
}
