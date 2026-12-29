import {createHash,randomBytes} from 'node:crypto'
import Image from 'next/image'
import {headers} from 'next/headers'
import {notFound,redirect} from 'next/navigation'
import {googleLoginClientId,googleLoginDestination,type GoogleLoginIntent} from '../../auth/google-login'
import {serverClient} from '../../auth/server'
import GoogleButton from './GoogleButton'
import styles from './login.module.css'

export const metadata={title:'Entrar no Projeta FC'}

const copy={
  account:{title:'Entrar no Projeta FC',body:'Acesse suas projeções em qualquer celular ou computador.',back:'Continuar sem entrar'},
  library:{title:'Acesse suas projeções',body:'Entre para ver as projeções que você salvou na sua conta.',back:'Voltar para Minhas projeções'},
  save:{title:'Salve na sua conta',body:'Entre para revisar e salvar uma cópia. A projeção que está neste navegador continua aqui.',back:'Voltar à simulação'},
  admin:{title:'Entrar na administração',body:'Use a conta Google que tem acesso à administração do Projeta FC.',back:'Voltar às projeções'},
} satisfies Record<GoogleLoginIntent,{title:string;body:string;back:string}>

export default async function GoogleLoginPage({searchParams}:{searchParams:Promise<{intent?:string|string[];next?:string|string[]}>}){
  const clientId=googleLoginClientId()
  if(!clientId) notFound()

  const {intent,next}=await searchParams
  const reason=intent==='library'||intent==='save'||intent==='admin'?intent:'account'
  const destination=googleLoginDestination(next)
  const text=copy[reason]
  const supabase=await serverClient()
  const user=supabase?(await supabase.auth.getUser()).data.user:null
  if(user) redirect(destination)
  const nonce=randomBytes(32).toString('base64url')
  const scriptNonce=(await headers()).get('x-nonce')??undefined
  return <div className={styles.screen}>
    <header className={styles.header}>
      <a className="brand" href="/"><Image src="/projeta.svg" width={44} height={30} alt="" unoptimized/>Projeta FC</a>
    </header>
    <main className={styles.main}>
      <section className={styles.panel} aria-labelledby="login-title">
        <h1 id="login-title">{text.title}</h1>
        <p className={styles.description}>{text.body}</p>
        <GoogleButton clientId={clientId} nonce={nonce} googleNonce={createHash('sha256').update(nonce).digest('hex')} scriptNonce={scriptNonce}
          destination={destination} backHref={reason==='admin'?'/':destination} backLabel={text.back} restoreDraft={reason==='save'}/>
      </section>
    </main>
  </div>
}
