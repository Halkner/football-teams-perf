import { useRef, useState } from 'react'
import { address } from './routes'
import { points, type Scenario, type Match, type Year } from './season'

import ActionDialog from './ActionDialog'
import { Copy, Download, Share2 } from 'lucide-react'

export default function Share({
  plan,
  team,
  year,
  games,
}: {
  plan: Scenario
  team: string
  year: Year
  games: Match[]
}) {
  const [status, setStatus] = useState('')
  const addressField = useRef<HTMLInputElement>(null)
  const url = address(0, team, year, plan.id)
  const results = games.map((g) => plan.picks[g.key] ?? g.result)
  const total = results.reduce((sum, r) => sum + (r ? points[r] : 0), 0)
  const text = team + ' · ' + year + ' — ' + plan.name + ' · ' + total + ' pts'
  async function download() {
    try {
      await document.fonts.ready
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1080
      const c = canvas.getContext('2d')!
      c.fillStyle = '#08121f'
      c.fillRect(0, 0, 1080, 1080)
      const draw = (s: string, y: number, size: number, color = '#fff', weight = '700') => {
        c.fillStyle = color
        c.font = weight + ' ' + size + 'px "Inter Variable", sans-serif'
        c.fillText(s, 76, y, 928)
      }
      draw('Projeta FC', 115, 54, '#6af4b2', 'italic 900')
      draw('BRASILEIRÃO SÉRIE A    /    ' + year, 235, 32, '#b8cde4')
      draw(team.toUpperCase(), 365, 108)
      draw(total + ' PTS', 585, 175, '#ffc549', 'italic 900')
      draw(
        ['V', 'E', 'D'].map((k) => results.filter((r) => r === k).length + ' ' + k).join('     /     '),
        695,
        54,
      )
      c.fillStyle = '#425267'
      c.fillRect(76, 774, 928, 2)
      draw(plan.title ?? plan.name, 875, 46)
      draw('Por ' + plan.author, 959, 38, '#6af4b2')
      const a = document.createElement('a')
      a.download = 'projeta-fc-' + team + '-' + year + '.png'
      a.href = canvas.toDataURL()
      a.click()
    } catch {
      setStatus('Não foi possível gerar a imagem.')
    }
  }
  return (
    <ActionDialog
      title="Compartilhar projeção"
      trigger={
        <>
          <Share2 size={16} />
          <span className="detail-wide">Compartilhar projeção</span>
          <span className="detail-narrow" aria-hidden="true">Compartilhar</span>
        </>
      }
      onOpen={() => setStatus('')}
    >
      <div className="share">
        <div className="share-link">
          <input ref={addressField} aria-label="Link da projeção" readOnly value={url}
            onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.currentTarget.select()}/>
          <button className="share-copy" onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
              setStatus('Link copiado.')
            } catch {
              addressField.current?.focus()
              addressField.current?.select()
              setStatus('O endereço está selecionado. Copie pelo menu do navegador.')
            }
          }}>
            <Copy size={16} aria-hidden="true" /> Copiar link
          </button>
        </div>
        <small className="share-status" role="status">{status}</small>
        <div className="share-actions">
          <a
            target="_blank"
            rel="noreferrer"
            href={'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url)}
          >
            WhatsApp ↗
          </a>
          <a
            target="_blank"
            rel="noreferrer"
            href={
              'https://twitter.com/intent/tweet?text=' +
              encodeURIComponent(text) +
              '&url=' +
              encodeURIComponent(url)
            }
          >
            X ↗
          </a>
          <button className="share-download" onClick={download}>
            <Download size={16} aria-hidden="true" /> Baixar imagem
          </button>
        </div>
        {['localhost', '127.0.0.1'].includes(location.hostname) && (
          <small>
            Link local. Para compartilhar com outras pessoas, use o endereço do site publicado.
          </small>
        )}
      </div>
    </ActionDialog>
  )
}
