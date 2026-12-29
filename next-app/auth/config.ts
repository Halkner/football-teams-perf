export const url=process.env.NEXT_PUBLIC_SUPABASE_URL
export const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export function destination(value:unknown){
  return value==='/admin' || value==='/minhas' ? value : '/'
}
