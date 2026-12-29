import type { ReactNode } from 'react'

export function Offline() {
  return <p className="offline" role="status">Você está sem internet. Ainda pode ver os dados já carregados. Para acessar sua conta, conecte-se novamente.</p>
}

export function Loading({ children, reserve = false }: { children: ReactNode; reserve?: boolean }) {
  return <p className={reserve ? 'track-loading waiting-team' : 'track-loading'} role="status">{children}</p>
}

export function LoadingCards({ children }: { children: ReactNode }) {
  return (
    <div className="loading-cards">
      <Loading>{children}</Loading>
      <div className="projection-grid" aria-hidden="true">
        {[0, 1].map((card) => (
          <div className="card-placeholder" key={card}><span /><span /><span /></div>
        ))}
      </div>
    </div>
  )
}

export function LoadError({ children, retry, actions }: { children?: ReactNode; retry?: () => void; actions?: ReactNode }) {
  return (
    <div className="card row load-error" role="alert">
      <span>{children ?? 'Não conseguimos carregar as projeções. Tente novamente.'}</span>
      {retry && <button onClick={retry}>Tentar novamente</button>}
      {actions}
    </div>
  )
}

export function DraftSaved({ resume }: { resume: () => void }) {
  return (
    <div className="card draft-saved">
      <span role="status">Rascunho salvo neste dispositivo.</span>
      <button type="button" onClick={resume}>Continuar editando</button>
    </div>
  )
}

export function PageNotice({ title, children, actions, className = '', insidePage = false }: {
  title: string
  children: ReactNode
  actions: ReactNode
  className?: string
  insidePage?: boolean
}) {
  const Heading = insidePage ? 'h2' : 'h1'
  return <section className={'card page-notice ' + className}>
    <Heading>{title}</Heading>
    {children}
    <div className="route-actions">{actions}</div>
  </section>
}

export function AdminAccessNotice({ signedIn, children, feedback }: { signedIn: boolean; children: ReactNode; feedback?: ReactNode }) {
  return (
    <PageNotice title="Acesso restrito" className="admin-restriction" actions={children}>
      <p>{signedIn
        ? 'Só administradores podem acessar esta área.'
        : 'Entre com uma conta administradora para acessar esta área.'}</p>
      {feedback}
    </PageNotice>
  )
}
