'use client'
import {usePathname,useRouter} from 'next/navigation'
import {useTransition} from 'react'
import {ArrowLeft} from 'lucide-react'
import {PageNotice} from '../generated-ui/src/Feedback'

type Kind='missing'|'offline'|'login'|'restricted'|'page'

export default function RouteFailure({kind,reset}:{kind:Kind;reset?:()=>void}){
  const path=usePathname()
  const router=useRouter()
  const [pending,start]=useTransition()
  const personal=path.startsWith('/minhas')||path==='/perfil'
  const isPlan=path.startsWith('/projecao/')
  const retry=kind==='offline'||kind==='page'
  const title=kind==='login'?'Entre na sua conta':
    kind==='restricted'?'Acesso restrito':
    retry?(isPlan?'Não conseguimos abrir esta publicação agora':'Não conseguimos abrir esta página agora'):
    isPlan?'Esta publicação não está mais disponível':personal?'Projeção indisponível':'Página indisponível'
  const message=kind==='login'?'Acesse Minhas projeções para entrar com Google e consultar o que você salvou.':
    kind==='restricted'?'Área exclusiva para criadores e administradores.':
    retry?'Confira sua conexão e tente novamente.':
    personal?'Confira suas projeções salvas.':
    isPlan?'O link pode ter mudado ou o criador pode ter retirado a publicação.':'Volte à lista para escolher uma equipe ou projeção.'
  return <div data-native-error="">
    <PageNotice title={title} actions={<>
      {retry&&<button className="notice-primary" disabled={pending}
        onClick={()=>start(reset ?? (()=>router.refresh()))}>
        {pending?'Carregando…':'Tentar novamente'}
      </button>}
      <a href={personal?'/minhas':'/'}><ArrowLeft size={17} aria-hidden="true"/>
        {personal?'Minhas projeções':'Voltar às projeções'}
      </a>
    </>}>
      <p role={retry?'alert':undefined}>{message}</p>
    </PageNotice>
  </div>
}
