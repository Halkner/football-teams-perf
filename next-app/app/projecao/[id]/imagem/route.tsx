import {publication} from '../../../publication'
import {ImageResponse} from 'next/og'
import {renderBudget} from '../../../renderBudget'

const limited=renderBudget()
const headers={'Cache-Control':'private, no-store'}
function label(text:string){
  const chars=Array.from(text.slice(0,100))
  return chars.length>32 ? chars.slice(0,31).join('')+'…' : text
}

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params
  if(!/^(?:v[12]|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.test(id))
    return new Response(null,{status:404,headers})
  const plan=await publication(id)
  if(plan===undefined) return new Response(null,{status:503,headers})
  if(!plan) return new Response(null,{status:404,headers})
  const name=label(plan.name), author=label(plan.author)
  const task=limited(JSON.stringify([id,name,author,plan.total,plan.team,plan.year]),()=>new ImageResponse(
    <div style={{display:'flex',flexDirection:'column',justifyContent:'space-between',background:'#08111e',color:'white',padding:70,width:'100%',height:'100%',fontSize:50}}>
      <div style={{color:'#70f5bf'}}>{'Projeta FC · '+plan.team+' '+plan.year}</div>
      <div>{name}</div>
      <div style={{color:'#ffca55',fontSize:140}}>{plan.total + ' pts'}</div>
      <div>{author}</div>
    </div>,{width:1200,height:630}).arrayBuffer())
  if(!task) return new Response(null,{status:429,headers:{...headers,'Retry-After':'5'}})
  const bytes=await task
  return new Response(bytes,{headers:{...headers,'Content-Type':'image/png'}})
}
