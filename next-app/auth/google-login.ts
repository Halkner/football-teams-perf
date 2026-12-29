export const googleLoginPath='/entrar'
export const googleLoginDraftKey='projeta:login-copy'
export const googleLoginReturnKey='projeta:login-return'
export type GoogleLoginIntent='account'|'library'|'save'|'admin'

export function googleLoginClientId(){
  return process.env.GOOGLE_LOGIN_CLIENT_ID
}

export function googleLoginHref(intent:GoogleLoginIntent,next:string){
  return googleLoginPath+'?'+new URLSearchParams({intent,next})
}

export function googleLoginDestination(next:unknown){
  if(typeof next!=='string'||!next.startsWith('/')||next.startsWith('//')||/[\\\x00-\x20]/.test(next)) return '/minhas'
  const origin='https://projeta.invalid'
  const target=new URL(next,origin)
  if(target.origin!==origin || !/^\/(?:$|(?:minhas|admin|perfil|equipes|classificacao|projecao|criador)(?:\/|$))/.test(target.pathname)) return '/minhas'
  return target.pathname+target.search+target.hash
}
