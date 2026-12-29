import {calendar} from '../../calendar'

export async function GET(){
  const data=await calendar()
  return Response.json(data,{status:data?200:503,headers:{
    'Cache-Control':data?'public, max-age=60, s-maxage=120':'no-store'
  }})
}
