import {version} from '../package.json'
import {connection} from 'next/server'
import {origin} from '../auth/server'
import {googleLoginClientId} from '../auth/google-login'
import styles from '../generated-ui/styles.json'
import Metrics from './Metrics'
import Frame from '../ui/Frame'
import '../generated-ui/interface.css'
export const metadata = {
  metadataBase: new URL(origin()),
  title: 'Projeta FC · Brasileirão',
  icons: {icon:'/projeta.svg'},
  robots: {index:false,follow:false},
  other: {'app-version': version},
}
export default async function Layout({children}:{children:React.ReactNode}) {
  await connection()
  return <html lang="pt-BR"><head>
    <link rel="stylesheet" href={styles.shared}/>
    <noscript><link rel="stylesheet" href={styles.native}/></noscript>
  </head><body>
    <Frame publicRpc={process.env.PROJETA_PUBLIC_RPC==='1'} googleLogin={Boolean(googleLoginClientId())} releaseVersion={version}>{children}</Frame><Metrics/>
  </body></html>
}
