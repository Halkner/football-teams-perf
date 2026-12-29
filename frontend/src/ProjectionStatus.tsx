import { Globe, LockKeyhole, MonitorSmartphone } from 'lucide-react'

const statuses = {
  local: [MonitorSmartphone, 'Neste dispositivo'],
  temporary: [MonitorSmartphone, 'Nesta aba'],
  private: [LockKeyhole, 'Na sua conta'],
  published: [Globe, 'Publicada'],
  unknown: [LockKeyhole, 'Na sua conta'],
} as const

export type Visibility = keyof typeof statuses

export default function ProjectionStatus({ visibility }: { visibility: Visibility }) {
  const [Icon, label] = statuses[visibility]
  return <span className={'pc-tag ' + visibility}><Icon size={13} aria-hidden="true" />{label}</span>
}
