import { confirmAction } from './confirmAction'
import { useEffect, useState } from 'react'
import { creatorLink } from './routes'
import { saveReturnPoint } from './navigation'
import { Identity } from './CreatorPage'
import Avatar from './Avatar'
import ActionDialog from './ActionDialog'
import { BadgeCheck, CircleUserRound, Pencil, Info } from 'lucide-react'
import { operation } from './publications'

export type Details = {
  name?: string
  logo?: string
  bio?: string
  channel?: string
  instagram?: string
  description?: string
  video?: string
  verified?: boolean
}

export function Author({
  version,
  creatorId,
  name,
  channel,
}: {
  version: string
  creatorId?: string
  name: string
  channel?: string | null
}) {
  const [data, setData] = useState<Details>()
  useEffect(() => {
    let active = true
    function refresh() {
      operation<Details>('public_details', { p_version: version })
        .then((info) => {
          if (active) setData(info)
        })
        .catch(() => {})
    }
    refresh()
    window.addEventListener('public-profile-saved', refresh)
    return () => {
      window.removeEventListener('public-profile-saved', refresh)
      active = false
    }
  }, [version])
  const link = data?.channel ?? channel
  return (
    <>
      <h2 className="author">
        {data?.logo && <img alt="" src={data.logo} />}
        {name}
        {data?.verified && (
          <BadgeCheck aria-label="Criador reconhecido pela administração" size={19} color="#6af4b2" />
        )}
      </h2>
      {link?.startsWith('https://') && (
        <a href={link} target="_blank" rel="noreferrer">
          Ver canal ↗
        </a>
      )}
      {data?.description && (
        <ActionDialog
          title="Sobre a projeção"
          trigger={
            <>
              <Info size={15} />
              Sobre a projeção
            </>
          }
        >
          <p>{data.description}</p>
        </ActionDialog>
      )}
      {data?.video?.startsWith('https://') && (
        <a href={data.video} target="_blank" rel="noreferrer">
          Vídeo da projeção ↗
        </a>
      )}
      {creatorId && /^[a-f0-9]{64}$/.test(creatorId) && (
        <a className="creator-link" href={creatorLink(creatorId)} data-return-focus="creator"
          onClick={e => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            saveReturnPoint(e.currentTarget)
            window.history.pushState({ fromAuthor: true }, '', creatorLink(creatorId))
            window.dispatchEvent(new PopStateEvent('popstate'))
          }}>
          <CircleUserRound size={16} /> Ver perfil
        </a>
      )}
    </>
  )
}

async function thumbnail(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5000000)
    throw Error('Escolha um PNG, JPEG ou WebP de até 5 MB.')
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 160
  const context = canvas.getContext('2d')!
  context.fillStyle = '#101c2c'
  context.fillRect(0, 0, 160, 160)
  const scale = 160 / Math.max(image.width, image.height)
  context.drawImage(
    image,
    (160 - image.width * scale) / 2,
    (160 - image.height * scale) / 2,
    image.width * scale,
    image.height * scale,
  )
  image.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}

export function PublicForm({
  initiallyOpen,
  version,
  accountName,
  google,
}: {
  version?: string
  initiallyOpen?: boolean
  accountName?: string
  google?: string
}) {
  const [logo, setLogo] = useState<string>()
  useEffect(() => {
    if (version) return
    let active = true
    operation<Details>('author_profile')
      .then((profile) => {
        if (active) setLogo((previous) => previous ?? profile?.logo ?? '')
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [version])
  const [dirty, setDirty] = useState(false)
  const [data, setData] = useState<Details>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function load() {
    if (busy) return
    setDirty(false)
    setMessage('')
    setData(undefined)
    setBusy(true)
    try {
      const result = await operation<Details>(
        version ? 'public_details' : 'author_profile',
        version ? { p_version: version } : {},
      )
      if (result) {
        setData(result)
        if (!version) setLogo(result.logo ?? '')
      }
      setMessage(result ? '' : 'Dados indisponíveis.')
    } catch {
      setMessage('Perfil indisponível. Confira se a atualização do banco foi instalada.')
    } finally {
      setBusy(false)
    }
  }
  async function save() {
    if (!data || busy) return
    setBusy(true)
    try {
      if (version)
        await operation('describe', {
          p_version: version,
          p_description: data.description ?? '',
          p_video: data.video ?? '',
        })
      else
        await operation('save_author', {
          p_bio: data.bio ?? '',
          p_instagram: data.instagram ?? '',
          p_channel: data.channel ?? '',
          p_logo: data.logo ?? '',
        })
      setDirty(false)
      if (!version) setLogo(data.logo ?? '')
      window.dispatchEvent(new Event('public-profile-saved'))
      setMessage('Dados públicos atualizados.')
    } catch {
      setMessage('Não foi possível salvar. Confira os links, permissões e conexão.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <ActionDialog
      className={version ? 'edit-publication' : 'account-profile'}
      title={version ? 'Descrição e vídeo' : 'Meu perfil público'}
      trigger={
        version ? (
          <>
            <Pencil size={15} />
            Descrição e vídeo
          </>
        ) : (
          <>
            <Avatar logo={logo} google={google} />
            <span>{accountName}</span>
            <Pencil size={13} />
          </>
        )
      }
      initiallyOpen={initiallyOpen}
      onOpen={load}
      canClose={() => !busy && (!dirty || confirmAction('Descartar as alterações não salvas?', 'Descartar', true))}
    >
      <div className="profile-form">
        {data && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
            onChange={() => {
              setDirty(true)
              setMessage('')
            }}
          >
            {version ? (
              <>
                <label>
                  Descrição da projeção
                  <textarea
                    maxLength={600}
                    value={data.description ?? ''}
                    onChange={(e) => setData({ ...data, description: e.target.value })}
                  />
                </label>
                <label>
                  Vídeo do YouTube
                  <input
                    type="url"
                    maxLength={512}
                    placeholder="https://youtu.be/…"
                    value={data.video ?? ''}
                    onChange={(e) => setData({ ...data, video: e.target.value })}
                  />
                </label>
              </>
            ) : (
              <>
                <div className="profile-identity">
                  {data.logo ? <img alt="Foto atual" src={data.logo} /> : <CircleUserRound size={46} />}
                  <div>
                    <strong>{data.name}</strong>
                    <small>Nome público definido pela administração</small>
                  </div>
                </div>
                <div className="photo-controls">
                  <label>
                    {data.logo ? 'Trocar foto ou logo' : 'Adicionar foto ou logo'}
                    <input
                      type="file"
                      disabled={busy}
                      accept="image/png,image/jpeg,image/webp"
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        e.target.value = ''
                        setBusy(true)
                        try {
                          const logo = await thumbnail(file)
                          setData((prev) => ({ ...prev, logo }))
                        } catch {
                          setMessage('Selecione uma imagem PNG, JPEG ou WebP válida de até 5 MB.')
                        } finally {
                          setBusy(false)
                        }
                      }}
                    />
                  </label>
                  {data.logo && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setData({ ...data, logo: '' })
                        setDirty(true)
                        setMessage('')
                      }}
                    >
                      Remover foto
                    </button>
                  )}
                </div>
                <small>Estas informações aparecem nas suas publicações.</small>
                <label>
                  Biografia
                  <textarea
                    maxLength={280}
                    value={data.bio ?? ''}
                    onChange={(e) => setData({ ...data, bio: e.target.value })}
                  />
                </label>
                <label>
                  Canal do YouTube
                  <input
                    type="url"
                    maxLength={512}
                    placeholder="https://www.youtube.com/@canal"
                    value={data.channel ?? ''}
                    onChange={(e) => setData({ ...data, channel: e.target.value })}
                  />
                </label>
                <label>
                  Instagram
                  <input
                    maxLength={30}
                    pattern="[A-Za-z0-9._]+"
                    placeholder="Nome sem @"
                    value={data.instagram ?? ''}
                    onChange={(e) => setData({ ...data, instagram: e.target.value.replace(/^@/, '') })}
                  />
                </label>
              </>
            )}
            {!version && <div className="profile-preview">
              <small>Prévia do perfil público</small>
              <Identity data={data} />
            </div>}
            <button disabled={busy || !dirty} className="primary">
              {version ? 'Salvar detalhes' : 'Salvar perfil'}
            </button>
          </form>
        )}
        <small role={!busy && message && message !== 'Dados públicos atualizados.' ? 'alert' : 'status'}>{busy ? 'Aguarde…' : message}</small>
      </div>
    </ActionDialog>
  )
}
