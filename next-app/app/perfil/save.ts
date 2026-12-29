'use server'
import {headers} from 'next/headers'
import {revalidatePath} from 'next/cache'
import {serverClient,origin} from '../../auth/server'
import {normalizePhoto} from '../../auth/photo'

export async function saveProfile(form:FormData){
  const denied='Acesso indisponível. Confira sua sessão.'
  if((await headers()).get('origin')!==origin()) return denied
  const client=await serverClient(true)
  if(!client || !(await client.auth.getUser()).data.user) return denied
  const {data:profile,error}=await client.rpc('fc_author_profile')
  if(error || !profile) return denied
  const bio=String(form.get('bio')??'').trim()
  const instagram=String(form.get('instagram')??'').trim().replace(/^@/,'')
  const channel=String(form.get('channel')??'').trim()
  if(bio.length>280) return 'Use até 280 caracteres na biografia.'
  if(instagram && !/^[a-zA-Z0-9._]{1,30}$/.test(instagram)) return 'Confira o nome do Instagram.'
  if(channel && (channel.length>512 || !/^https:\/\/(www\.)?youtube\.com\/[^\s]+$/.test(channel)))
    return 'Use um link https do YouTube.'
  let logo=profile.logo
  const file=form.get('photo')
  if(file && typeof file!=='string' && file.size){
    try { logo=await normalizePhoto(file) }
    catch { return 'Escolha uma imagem JPEG ou PNG válida de até 800 KB e 12 megapixels.' }
  }else if(form.has('remove')) logo=null
  if((profile.bio??'')===bio && (profile.instagram??'')===instagram &&
     (profile.channel??'')===channel && profile.logo===logo) return 'Perfil salvo.'
  const saved=await client.rpc('fc_save_author',{
    p_bio:bio||null,p_instagram:instagram||null,p_channel:channel||null,p_logo:logo
  })
  if(saved.error?.code==='P0001') return 'Aguarde um minuto antes de editar o perfil novamente.'
  if(saved.error) return 'Falha ao salvar. Tente novamente.'
  revalidatePath('/perfil')
  return 'Perfil salvo.'
}
