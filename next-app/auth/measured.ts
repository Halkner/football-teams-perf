// Never log the request, URL, RPC arguments or exception.
export const measured:typeof fetch=async(input,init)=>{
  if(process.env.PROJETA_METRICS!=='1')return fetch(input,init)
  const path=new URL(input instanceof Request?input.url:input.toString()).pathname
  const method=path.split('/rpc/')[1]
  const route=method==='fc_team_page'?'equipes':method==='fc_creator_page'?'criador':
    method?.startsWith('fc_public')?'projecao':method?'private-rpc':'auth'
  const start=performance.now()
  let ok=false
  try{
    const result=await fetch(input,init)
    ok=result.ok
    return result
  }finally{
    console.info('projeta.rpc',JSON.stringify({route,ok,ms:Math.round(performance.now()-start)}))
  }
}
