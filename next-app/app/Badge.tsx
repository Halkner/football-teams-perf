export default function Badge({team,size=24}:{team:string,size?:number}){
  const slug=team.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replaceAll(' ','-')
  const src=slug==='mirassol'?'/badges/mirassol.webp':['flamengo','athletico-pr'].includes(slug)?'/'+slug+'.png':'/badges/'+slug+'.svg'
  return <img className="badge" src={src} width={size} height={size} alt=""/>
}
