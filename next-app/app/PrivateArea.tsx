import {ArrowLeft} from 'lucide-react'
import {AdminAccessNotice,PageNotice} from '../generated-ui/src/Feedback'
import DeviceList from './minhas/DeviceList'
import Transfer from './minhas/Transfer'
import teams from './teams.json'
import DraftList from './minhas/DraftList'
import Panel from './admin/Panel'
import Plans from './minhas/Plans'
import Link from 'next/link'
import {login,logout} from '../auth/actions'
import {serverClient} from '../auth/server'

export type Query={searchParams:Promise<{login?:string;pagina?:string}>}
export async function PrivateArea({admin=false,searchParams}:Query & {admin?:boolean}){
  const {login:status,pagina}=await searchParams
  const page=Number(pagina??1)
  const client=await serverClient()
  const identity=await client?.auth.getUser()
  const user=identity?.data.user
  const unavailable=identity?.error && identity.error.name!=='AuthSessionMissingError'
  const role=client && user ? await client.rpc('fc_role') : null
  const target=admin?'/admin':'/minhas'
  const adminAllowed=admin && !!user && !unavailable && !role?.error && role?.data==='admin'
  const statusMessage=status && <p role="status">{status==='cancelado'?'Login cancelado.':status==='saida'?'Não foi possível sair. Tente novamente.':'Não foi possível entrar. Tente novamente.'}</p>
  if(admin && !adminAllowed){
    const back=<a href="/"><ArrowLeft aria-hidden="true" size={17}/>Voltar às projeções</a>
    return <div data-native-error="">
      {unavailable || role?.error ? <PageNotice title="Não conseguimos verificar seu acesso" actions={<>
        <a className="notice-primary" href={target}>Tentar novamente</a>{back}
      </>}>
        <p role="alert">{unavailable ? 'Não foi possível confirmar a sessão.' : 'Não foi possível verificar o acesso.'} Tente novamente em instantes.</p>
      </PageNotice> : <AdminAccessNotice signedIn={!!user} feedback={<>
        {statusMessage}
        {!client&&<p>Login indisponível nesta prévia local.</p>}
      </>}>
        {back}
        {user ? <form action={logout}><button>Sair</button></form> :
          client && <form action={login.bind(null,target)}><button className="notice-primary">Entrar com Google</button></form>}
      </AdminAccessNotice>}
    </div>
  }
  return <>
    {adminAllowed && <span hidden data-admin-ready=""/>}
    <Link href="/"><ArrowLeft aria-hidden="true" size="17"/>Voltar às projeções</Link>
    <h1>{admin?'Administração':'Minhas projeções'}</h1>
    {statusMessage}
    {!client ? <p>Login indisponível nesta prévia local.</p> : unavailable ?
      <p role="alert">Não foi possível confirmar a sessão. <a href={target}>Tentar novamente</a></p> : !user ?
      <form action={login.bind(null,target)}>
        <p>{admin ? 'Entre com uma conta administradora para acessar esta área.' : 'Entre para acessar esta área.'}</p>
        <button className="pc-open">Entrar com Google</button>
      </form> :
      <>
        {role?.error ? <p role="alert">Não foi possível verificar o acesso. <a href={target}>Tentar novamente</a></p> :
          adminAllowed ? <><p>Sessão confirmada.</p><Panel/></> : null}
        {!admin && <Link href="/minhas/nova" prefetch={false}>+ Criar projeção</Link>}
        {!admin && <Plans publish={['creator','admin'].includes(role?.data)} client={client} page={Number.isSafeInteger(page)&&page>0&&page<=100000?page:1}/>}
        {['admin','creator'].includes(role?.data) && <Link href="/perfil" prefetch={false}>Meu perfil público</Link>}
        {!admin&&role?.data==='admin'&&<Link href="/admin" prefetch={false}>Administração</Link>}
        <form action={logout}><button className="pc-open">Sair</button></form>
      </>}
    {!admin&&<><DraftList owner={user?.id??''}/><DeviceList/><Transfer owner={user?.id??''} clubs={teams}/></>}
  </>
}
