import type { SupabaseClient } from '@supabase/supabase-js'
// Run once, including under React StrictMode. Never leave OAuth codes in history.
export async function handleCallback(supabase: SupabaseClient | null, redirectTo: string) {
  const params = new URLSearchParams(location.search)
  const fragment = new URLSearchParams(location.hash.slice(1))
  const code = params.get('code')
  const error = params.get('error') || fragment.get('error')
  if (!code && !error) return ''
  let path = ''
  try {
    const saved = sessionStorage.getItem('projeta:return')
    if (saved?.startsWith('#/')) path = saved
    sessionStorage.removeItem('projeta:return')
    if (error) sessionStorage.removeItem('projeta:import')
  } catch {
    /* sem acesso ao armazenamento */
  }
  history.replaceState(null, '', redirectTo + path)
  if (error === 'access_denied') return 'Login cancelado.'
  if (code && supabase) {
    try {
      const result = await supabase.auth.exchangeCodeForSession(code)
      if (!result.error) return ''
    } catch {
      return 'Falha de conexão. Tente entrar novamente.'
    }
  }
  return 'Não foi possível concluir o login. Tente novamente neste navegador.'
}



