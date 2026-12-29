import {cache} from 'react'
import {url,key} from '../auth/config'
import {useRpc} from './publicRpc'

const details=cache(async(version:string)=>{
  if(!url||!key||!useRpc)return null
  try{
    const res=await fetch(url+'/rest/v1/rpc/fc_public_details',{method:'POST',cache:'no-store',
      headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_version:version}),
      signal:AbortSignal.timeout(3000)})
    return res.ok?await res.json():null
  }catch{return null}
})
export default async function AuthorInfo({version,profile=false}:{version:string;profile?:boolean}){
  const info=await details(version)
  if(!info)return null
  return <div className="author-info">
    {info.verified&&<small>✓ Criador verificado</small>}
    {typeof info.logo==='string'&&info.logo.length<=65000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(info.logo)&&
      <img width="64" height="64" alt="Foto pública do criador" src={info.logo}/>}
    {typeof info.bio==='string'&&<p>{info.bio}</p>}
    {typeof info.channel==='string'&&/^https:\/\/(www\.)?youtube\.com\//.test(info.channel)&&<a href={info.channel}>Canal no YouTube</a>}
    {typeof info.instagram==='string'&&/^[a-zA-Z0-9._]{1,30}$/.test(info.instagram)&&<a href={'https://www.instagram.com/'+info.instagram+'/'}>@{info.instagram}</a>}
    {!profile&&typeof info.description==='string'&&<p>{info.description}</p>}
    {!profile&&typeof info.video==='string'&&/^https:\/\/((www\.)?youtube\.com|youtu\.be)\//.test(info.video)&&<a href={info.video}>Vídeo da projeção</a>}
  </div>
}
