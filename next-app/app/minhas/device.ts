import teams from '../teams.json'

export type Entry={id:string;name:string;picks:Record<string,string>;createdAt?:string;updatedAt?:string}
export const key=(year:number,team:string)=>'projeta:guest:'+year+':'+team
export const draft=(year:number,team:string)=>'projeta:draft:guest:'+year+':'+team+':new:edit'
export function valid(item:Entry,year:number,team:string){
  const clubs=year===2027?teams[2027]:teams[2026]
  return item && typeof item.name==='string' && item.name.length<=80 && item.picks &&
    typeof item.picks==='object' && !Array.isArray(item.picks) &&
    Object.entries(item.picks).every(([k,v])=>{
      const [opponent,venue]=k.split('/')
      return k===opponent+'/'+venue && clubs.includes(opponent) && opponent!==team &&
        ['CASA','FORA'].includes(venue)&&['V','E','D'].includes(v)
    })
}
export function entries(year:number,team:string):Entry[]{
  const k=key(year,team)
  const local=JSON.parse(localStorage.getItem(k)??'[]')
  const legacy=JSON.parse(sessionStorage.getItem(k)??'[]')
  if(!Array.isArray(local)||!Array.isArray(legacy)) throw Error('Formato desconhecido')
  return [...local,...legacy.filter(p=>!local.some(l=>l.id===p.id))]
}
export function unfinished(year:number,team:string){
  const k=draft(year,team)
  return JSON.parse(sessionStorage.getItem(k+':recovery')??localStorage.getItem(k)??'null')
}
