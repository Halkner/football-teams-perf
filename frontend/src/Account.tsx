import { returnPath } from './platform'
import { useEffect, useState } from 'react'
import { PublicForm } from './Author'
import Avatar from './Avatar'
import type { User } from '@supabase/supabase-js'
import { callbackMessage, redirectTo, supabase } from './supabase'

export default function Account({
  canPublish,
  openProfile,
  onUser,
  afterLogout,
  onLogin,
}: {
  openProfile?: boolean
  canPublish: boolean
  onUser: (id: string, name: string) => void
  afterLogout: () => void
  onLogin?: () => void
}) {
  const [user, setUser] = useState<User | null>(null)
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!supabase) return
    let active = true
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null)
      const profile = session?.user.user_metadata
      const display = profile?.full_name ?? profile?.name
      onUser(session?.user.id ?? '', typeof display === 'string' ? display.trim() : '')
    })
    callbackMessage.then((text) => {
      if (active) {
        setMessage(text)
        setBusy(false)
      }
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [onUser])

  async function toggleLogin() {
    if (!supabase) return
    setBusy(true)
    setMessage('')
    try {
      if (user) {
        const { error } = await supabase.auth.signOut({ scope: 'local' })
        if (error) throw error
        afterLogout()
      } else {
        if(onLogin) {
          onLogin()
          return
        }
        try {
          sessionStorage.setItem('projeta:return', returnPath())
        } catch {
          /* login sem armazenamento */
        }
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo },
        })
        if (error) throw error
        return
      }
    } catch {
      setMessage(
        user ? 'Não foi possível sair. Tente novamente.' : 'Falha ao iniciar o login. Tente novamente.',
      )
    }
    setBusy(false)
  }

  const name = user?.user_metadata?.full_name
  const google = [user?.user_metadata?.avatar_url, user?.user_metadata?.picture].find(
    (url) => typeof url === 'string' && url.startsWith('https://'),
  )
  return (
    <div className="account">
      {user &&
        (canPublish ? (
          <PublicForm
            initiallyOpen={openProfile}
            key={user.id}
            google={google}
            accountName={typeof name === 'string' && name ? name : 'Meu perfil'}
          />
        ) : (
          <div className="account-user">
            <Avatar key={user.id} google={google} />
            <span>{typeof name === 'string' && name ? name : user.email}</span>
          </div>
        ))}
      <button disabled={busy || !supabase} onClick={toggleLogin}>
        {!supabase ? 'Login indisponível' : busy ? 'Aguarde…' : user ? 'Sair' : onLogin ? 'Entrar' : 'Entrar com Google'}
      </button>
      {message && <small role="status">{message}</small>}
    </div>
  )
}
