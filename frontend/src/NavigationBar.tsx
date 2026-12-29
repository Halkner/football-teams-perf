import { useEffect, type ReactNode } from 'react'
import { CalendarDays, ChartNoAxesCombined, FolderOpen, ListOrdered, Menu, X } from 'lucide-react'
import { baseUrl } from './platform'
import Help from './Help'

const pages = ['Projeções', 'Calendário', 'Classificação', 'Minhas projeções']
const destinations = [ChartNoAxesCombined, CalendarDays, ListOrdered, FolderOpen]

type Props = {
  page: number
  go: (page: number) => void
  menu: boolean
  setMenu: (open: boolean) => void
  signedIn?: boolean
  canPublish?: boolean
  admin?: boolean
  children?: ReactNode
}

export default function NavigationBar({
  page, go, menu, setMenu, signedIn = false, canPublish = false, admin = false, children,
}: Props) {
  useEffect(() => {
    if (!menu) return
    const first = Array.from(document.querySelectorAll<HTMLButtonElement>('#main-menu > button'))
      .find(button => button.getClientRects().length)
    first?.focus({ preventScroll: true })
    function outside(e: Event) {
      if (e.target instanceof Element && !e.target.closest('nav,.menu')) setMenu(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [menu, setMenu])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !document.querySelector('dialog[open]') &&
        document.querySelector('nav.open')
      ) {
        setMenu(false)
        document.querySelector<HTMLButtonElement>('.menu')?.focus()
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [setMenu])
  return (
    <>
      <header>
        <div className="top">
          <button className="brand" onClick={() => go(0)}>
            <img src={baseUrl + 'projeta.svg'} alt="" />
            Projeta FC
          </button>
          <nav aria-label="Menu principal" id="main-menu" className={menu ? 'open' : ''}>
            {(admin ? [...pages, 'Administração'] : pages).map((p, i) => (
              <button aria-current={page === i ? 'page' : undefined} key={p} onClick={() => go(i)}>
                {p}
              </button>
            ))}
            <Help signedIn={signedIn} canPublish={canPublish} />
          </nav>
          {children}
          <button className="menu" aria-controls="main-menu" aria-expanded={menu} aria-label="Menu" onClick={() => setMenu(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <div className="mobile-tabs" role="navigation" aria-label="Atalhos">
        {destinations.map((Icon,i) => (
          <button key={pages[i]} aria-label={pages[i]} aria-current={page === i ? 'page' : undefined}
            onClick={() => go(i)}>
            <Icon size={21} aria-hidden="true" />
            {['Projeções','Jogos','Tabela','Minhas'][i]}
          </button>
        ))}
      </div>
    </>
  )
}
