import {existsSync} from 'node:fs'
if(existsSync(new URL('../frontend/src/App.tsx',import.meta.url))){
  const {prepareUi}=await import('./prepare-ui.mjs')
  prepareUi()
}else if(!existsSync(new URL('./generated-ui/src/App.tsx',import.meta.url))){
  throw Error('Interface ausente. Execute node package-vercel.mjs no projeto completo.')
}
export default {
  poweredByHeader:false,
  async headers(){
    return [{source:'/:path*',headers:[
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'X-Frame-Options',value:'DENY'},
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'}
    ]}]
  }
}
