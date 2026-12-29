import { handleCallback } from './loginCallback'
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: { flowType: 'pkce', detectSessionInUrl: false },
      })
    : null

export const redirectTo = new URL(import.meta.env.BASE_URL, window.location.origin).href

export const callbackMessage = handleCallback(supabase, redirectTo)

export async function localOperation<T>(_name: string, _args: Record<string, unknown>): Promise<T> {
  throw Error('Conexão indisponível.')
}
