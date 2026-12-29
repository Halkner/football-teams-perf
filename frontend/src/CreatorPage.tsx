import { useEffect, useId, useState, type ReactNode } from 'react'
import { ArrowLeft, BadgeCheck, Link2, Star } from 'lucide-react'
import type { Details } from './Author'
import Avatar from './Avatar'
import ProjectionCard from './ProjectionCard'
import { summarize } from './cardStats'
import { favoriteKey, readFavorite } from './plans'
import { published, publicScenario, operation, type CatalogItem } from './publications'
import { creatorLink } from './routes'
import { fixtures, seasons, type Year } from './season'

export function Favorite({team,year,choose}: {
  team:string; year:Year; choose:(club:string,year:Year)=>void
}) {
  const [favorite,setFavorite] = useState(readFavorite)
  const [message,setMessage] = useState('')
  useEffect(()=>{
    function sync(event:StorageEvent) {
      if(event.key===favoriteKey || event.key===null) {
        setFavorite(readFavorite())
        setMessage('')
      }
    }
    window.addEventListener('storage',sync)
    return ()=>window.removeEventListener('storage',sync)
  },[])
  const active = favorite === team
  function toggle() {
    try {
      if (active) localStorage.removeItem(favoriteKey)
      else localStorage.setItem(favoriteKey,team)
      setFavorite(active ? '' : team)
      setMessage(active ? 'Favorito removido.' : team+' será aberto por padrão neste navegador.')
    } catch {
      setMessage('Não foi possível guardar a preferência neste navegador.')
    }
  }
  const target = seasons[year].some(g=>g.home===favorite) ? year : year===2026 ? 2027 : 2026
  return <div className="favorite">
    <button aria-pressed={active} onClick={toggle} title={active ? 'Remover favorito' : 'Abrir este time por padrão'}>
      <Star size={16} fill={active ? 'currentColor':'none'}/>{active ? 'Time favorito' : 'Favoritar time'}
    </button>
    {favorite && !active && <button className="favorite-jump" onClick={()=>choose(favorite,target)}>Ir para {favorite} ↗</button>}
    {!!message && <span role="status">{message}</span>}
  </div>
}

function Biography({bio, compact}: {bio: string; compact: boolean}) {
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const characters = Array.from(bio)
  const shorten = compact && characters.length > 140
  const excerpt = shorten ? characters.slice(0, 120).join('').replace(/\s+\S*$/, '') : ''
  return <div className="creator-bio">
    <p id={id}>{shorten && !expanded ? excerpt + '…' : bio}</p>
    {shorten && <button className="bio-toggle" aria-expanded={expanded} aria-controls={id}
      onClick={() => setExpanded(value => !value)}>
      {expanded ? 'Mostrar menos' : 'Ver biografia completa'}
    </button>}
  </div>
}

export function Identity({data, actions}: {data: Details; actions?: ReactNode}) {
  const Name = actions ? 'h1' : 'strong'
  const channel = data.channel?.startsWith('https://') ? data.channel : undefined
  return <div className="creator-identity">
    <Avatar logo={data.logo}/>
    <div>
      <Name className="creator-name">{data.name}{data.verified && <BadgeCheck size={19} className="mint" aria-label="Criador verificado"/>}</Name>
      {data.bio && <Biography bio={data.bio} compact={!!actions}/>}
      {(channel || data.instagram || actions) && <div className="social-links">
        {actions}
        {channel && <a target="_blank" rel="noreferrer" href={channel}>YouTube ↗</a>}
        {data.instagram && <a target="_blank" rel="noreferrer" href={'https://www.instagram.com/'+encodeURIComponent(data.instagram)}>@{data.instagram} ↗</a>}
      </div>}
    </div>
  </div>
}

async function creatorPlans(id:string,year:Year) {
  const catalog = await operation<CatalogItem[]>('catalog',{p_season:year})
  const dates = new Map(catalog.map(x=>[x.version,x.published_at]))
  const teams = [...new Set(catalog.map(x=>x.team))]
  const all = await Promise.allSettled(teams.map(async team=>{
    const items = await published(team,year)
    return items.map(publicScenario).filter(plan=>plan.creatorId===id).map(plan=>({
      team,year,item:summarize(plan,fixtures(year,team),dates.get(plan.id.slice(7))),
    }))
  }))
  return {
    plans: all.flatMap(result => result.status === 'fulfilled' ? result.value : []),
    failed: all.flatMap((result,i) => result.status === 'rejected' ? [teams[i] + ' · ' + year] : []),
  }
}

async function loadCreator(id:string) {
  const years = [2027, 2026] as const
  const catalogs = await Promise.allSettled(years.map(year => creatorPlans(id,year)))
  const failed = catalogs.flatMap((result,i) =>
    result.status === 'fulfilled' ? result.value.failed : ['temporada ' + years[i]])
  const plans = catalogs.flatMap(result => result.status === 'fulfilled' ? result.value.plans : [])
    .sort((a,b)=>b.year-a.year || b.item.timestamp-a.item.timestamp)
  if (!plans.length) {
    if (failed.length) throw Error('Consulta incompleta')
    return null
  }
  const latest = plans[0].item.plan
  const profile = await operation<Details | null>('public_details',{p_version:latest.id.slice(7)})
    .catch(() => null)
  return { plans, failed, profileIncomplete: !profile, profile:{...profile,name:latest.author} }
}

export function CreatorPage({id,home,open}:{
  id:string;home:()=>void;open:(club:string,year:Year,id:string)=>void
}) {
  const [data,setData] = useState<Awaited<ReturnType<typeof loadCreator>>>()
  const [error,setError] = useState(false)
  const [retry,setRetry] = useState(0)
  const [refreshing,setRefreshing] = useState(false)
  const [copy,setCopy] = useState('')
  useEffect(()=>{
    let request = 0
    async function refresh() {
      const current = ++request
      try {
        const value = await loadCreator(id)
        if (current === request) {
          setData(value)
          setError(false)
        }
      } catch {
        if (current === request) setError(true)
      } finally {
        if (current === request) setRefreshing(false)
      }
    }
    void refresh()
    window.addEventListener('public-profile-saved',refresh)
    return ()=>{request++;window.removeEventListener('public-profile-saved',refresh)}
  },[id,retry])
  const fromAuthor=window.history.state?.fromAuthor
  return <section className="creator-page">
    <button className="back-grid" onClick={()=>fromAuthor ? window.history.back() : home()}>
      <ArrowLeft size={17}/>{fromAuthor ? 'Voltar à projeção':'Ir para projeções'}
    </button>
    {(error || !!data?.failed.length || data?.profileIncomplete) && (
      <div className="card row load-error profile-warning" role="alert">
        <span>{error
          ? data ? 'Não conseguimos atualizar o perfil. Os dados anteriores continuam visíveis.' : 'Não conseguimos carregar as publicações deste criador.'
          : data?.failed.length ? 'Não conseguimos carregar todas as projeções. As que estão disponíveis aparecem abaixo.'
            : 'Não conseguimos carregar todos os dados do perfil. As projeções estão disponíveis abaixo.'}</span>
        <button disabled={refreshing} onClick={()=>{setRefreshing(true);setRetry(n=>n+1)}}>
          {refreshing ? 'Atualizando…' : 'Tentar novamente'}
        </button>
      </div>
    )}
    {error && !data ? null
      : data===undefined ? <p role="status" className="track-loading">Carregando publicações…</p>
      : !data ? <p role="status">Este criador ainda não tem projeções públicas para mostrar.</p>
      : <>
        <div className="card creator-banner">
          <Identity data={data.profile} actions={<>
            <button className="copy-profile" aria-label="Copiar link do perfil" onClick={async()=>{
              try { await navigator.clipboard.writeText(creatorLink(id));setCopy('Link copiado.') }
              catch {setCopy('Copie o endereço da barra do navegador.')}
            }}><Link2 size={17} aria-hidden="true"/> Copiar link</button>
            <small className="profile-copy-status" role="status">{copy}</small>
          </>}/>
        </div>
        <h2>Projeções públicas · {data.plans.length}</h2>
        <div className="projection-grid">
          {data.plans.map(({item,team,year})=><ProjectionCard key={item.plan.id} item={item} team={team} year={year}
            showClub returnKey={'profile-'+item.plan.id} open={()=>open(team,year,item.plan.id)}/>)}
        </div>
      </>}
  </section>
}
