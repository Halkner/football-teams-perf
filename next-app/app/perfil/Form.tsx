'use client'
import {useState,useTransition} from 'react'
import {saveProfile} from './save'

type Profile={bio:string|null;instagram:string|null;channel:string|null;logo:string|null}
export default function Form({profile}:{profile:Profile}){
  const [message,setMessage]=useState('')
  const [pending,startTransition]=useTransition()
  return <form className="profile-form" onSubmit={event=>{
    event.preventDefault()
    const form=event.currentTarget
    const data=new FormData(form)
    setMessage('')
    startTransition(async()=>{
      try {
        const result=await saveProfile(data)
        if(result==='Perfil salvo.'){
          const photo=form.querySelector<HTMLInputElement>('input[type=file]')
          if(photo) photo.value=''
        }
        setMessage(result)
      }catch{setMessage('Falha ao salvar. Tente novamente.')}
    })
  }}>
    {profile.logo?.startsWith('data:image/jpeg;base64,') && <>
      <img src={profile.logo} width="80" height="80" alt="Foto atual"/>
      <label><input type="checkbox" name="remove"/> Remover foto</label>
    </>}
    <label>Foto ou logo · JPEG ou PNG até 800 KB<input type="file" name="photo" accept="image/jpeg,image/png"/></label>
    <label>Biografia<textarea name="bio" maxLength={280} defaultValue={profile.bio??''}/></label>
    <label>Instagram<input name="instagram" maxLength={31} defaultValue={profile.instagram??''}/></label>
    <label>Canal do YouTube<input type="url" name="channel" maxLength={512} defaultValue={profile.channel??''}/></label>
    <button className="pc-open" disabled={pending}>{pending?'Salvando…':'Salvar perfil'}</button>
    <span role="status">{message}</span>
  </form>
}
