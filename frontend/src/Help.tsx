import { useRef } from 'react'
import { CircleHelp, X } from 'lucide-react'

const topics = [
  ['escolher', 'Escolher uma projeção'],
  ['criar', 'Criar projeção'],
  ['salvar', 'Salvamento e visibilidade'],
  ['comparar', 'Comparar projeções'],
] as const

export default function Help({ signedIn, canPublish }: { signedIn: boolean; canPublish: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const content = useRef<HTMLDivElement>(null)
  function jump(topic: string) {
    const area = content.current
    const target = area?.querySelector<HTMLElement>('[data-topic="' + topic + '"]')
    if (!area || !target) return
    area.scrollTop += target.getBoundingClientRect().top - area.getBoundingClientRect().top - 8
    target.focus({ preventScroll: true })
  }
  return (
    <>
      <button
        className="help-menu"
        aria-label="Como funciona?"
        title="Como funciona?"
        onClick={() => {
          dialog.current?.showModal()
          content.current?.scrollTo(0, 0)
        }}
      >
        <CircleHelp size={18} />
        <span>Como funciona?</span>
      </button>
      <dialog className="guide" ref={dialog} aria-label="Como funciona?">
        <div className="row">
          <h2>Como funciona?</h2>
          <button aria-label="Fechar ajuda" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <div className="guide-content" tabIndex={0} ref={content}>
          <div className="guide-topics" role="group" aria-label="Assuntos da ajuda" data-topic="inicio" tabIndex={-1}>
            {topics.map(([id, label]) => <button key={id} onClick={() => jump(id)}>{label}</button>)}
            {canPublish && <button onClick={() => jump('publicar')}>Publicar no site</button>}
          </div>
          <h3 data-topic="escolher" tabIndex={-1}>Escolha uma projeção</h3>
          <p>
            Em <strong>Projeções</strong>, selecione a temporada e escolha seu time no topo.
            Os cartões dos criadores aparecem antes dos seus cenários.
            A estrela indica a projeção em destaque para a equipe naquela temporada.
            O selo ao lado do nome identifica um criador autorizado a publicar pelo Projeta FC.
            Os pontos projetados são palpites. A classificação mostra os resultados reais.
          </p>
          <p>
            Abra <strong>Ver detalhes</strong> para acompanhar os pontos. Em{' '}
            <strong>Ver palpites por confronto</strong>, filtre os jogos por resultado previsto, mando ou
            turno.
          </p>
          <p>Use <strong>Favoritar time</strong> para abrir essa equipe por padrão neste navegador.
            Um link direto continua abrindo a equipe indicada. Nos detalhes de uma publicação, use
            <strong> Ver perfil</strong> para consultar os outros cenários do criador e copiar o link.</p>
          <h3>Acompanhe a temporada</h3>
          <p>No celular, use <strong>Jogos</strong> para abrir o calendário e <strong>Tabela</strong> para consultar a classificação real.
          Em <strong>Minhas</strong>, acesse seus cenários. No calendário, escolha a projeção para ver os palpites junto aos jogos.
          Na classificação, selecione um clube para abrir suas projeções.</p>
          <h3 data-topic="criar" tabIndex={-1}>Crie seu cenário</h3>
          <p>
            Em <strong>Criar projeção</strong>, dê um nome ao cenário para concluir e marque todos os jogos
            disponíveis. Cada vitória (V) vale 3 pontos, empate (E) vale 1 e derrota (D) vale 0. Jogos
            bloqueados mantêm o palpite original ou o resultado real.
          </p>
          <p>
            Para partir dos palpites de um criador, abra a projeção dele e escolha{' '}
            <strong>Criar a partir desta</strong> (no celular, <strong>Usar base</strong>). Para começar sem
            palpites preenchidos, use <strong>Criar do zero</strong>.
          </p>
          <p>
            Use <strong>Preencher em lote</strong> para marcar só os jogos sem palpite nos dois turnos.
            Para corrigir uma escolha, toque nela outra vez ou use <strong>Desfazer</strong>.
          </p>
          <p>
            Em <strong>Pendentes</strong>, confira o que falta. Quando terminar, escolha{' '}
            <strong>Revisar projeção</strong> e confirme. Para continuar depois, salve um rascunho e
            retome em <strong>Minhas projeções</strong> neste dispositivo.
          </p>
          <h3 data-topic="salvar" tabIndex={-1}>Quem pode ver sua projeção?</h3>
          <p>
            <strong>Neste dispositivo.</strong> Você encontra a simulação no mesmo navegador em que a
            salvou. Ela fica ali mesmo sem login. Se você limpar os dados do navegador, pode perdê-la.
          </p>
          <p>
            <strong>Na sua conta.</strong> Só você vê essa versão. Para abri-la em outro celular ou
            computador, entre com a mesma conta do Google.
          </p>
          <p>
            <strong>Publicada.</strong> Qualquer pessoa pode ver essa versão no site. Se o criador
            mudar os palpites na própria conta, quem visita o site continua vendo a versão
            anterior até o criador publicar as mudanças.
          </p>
          <p>
            {!signedIn && <>Para levar uma simulação para sua conta, entre com Google. </>}
            Em <strong>Minhas projeções</strong>, abra o menu de três pontos no cartão da simulação e
            escolha <strong>Importar para minha conta</strong>. Isso copia os palpites dos jogos que ainda
            aceitam palpite e mantém a simulação neste navegador.
          </p>
          <p>
            No mesmo menu, você pode editar, duplicar ou excluir uma projeção.
            Use os filtros para encontrar um time ou uma temporada.
          </p>
          <h3 data-topic="comparar" tabIndex={-1}>Compare as curvas</h3>
          <p>
            A linha <strong className="gold">amarela</strong> mostra os pontos acumulados da projeção. A{' '}
            <strong className="mint">verde</strong> mostra os pontos conquistados a partir do primeiro
            resultado. No celular, toque no gráfico ou use as setas abaixo dele para mudar de rodada.
            No computador, passe o mouse sobre a curva ou use as setas do teclado.
          </p>
          <p>
            Quando houver outro cenário na temporada, use <strong>Comparar</strong> para exibi-lo em{' '}
            <strong className="guide-blue">azul</strong>. Escolha outro time para comparar por rodada. Só
            aparecem times com projeções disponíveis. Abra o mesmo menu para trocar de cenário ou voltar
            a <strong>Sem comparação</strong>. Abaixo do gráfico, confira pontos, vitórias, empates e
            derrotas. Para o mesmo time, a concordância considera só jogos com dois palpites.
            Abra a lista de divergências para ver onde os cenários diferem.
          </p>
          {canPublish && (
            <>
              <h3 data-topic="publicar" tabIndex={-1}>Publique para todos</h3>
              <p>
                Em <strong>Minhas projeções</strong>, abra o menu de três pontos e escolha
                <strong> Publicar</strong>. Antes de confirmar, confira o nome e os palpites que vão
                aparecer no site.
              </p>
              <p>
                <strong>Alterações pendentes</strong> quer dizer que suas últimas mudanças ainda só
                aparecem para você. Para mostrá-las no site, escolha <strong>Atualizar publicação</strong>.
              </p>
            </>
          )}
          <button className="guide-start" onClick={() => jump('inicio')}>Voltar aos assuntos</button>
        </div>
        <button className="primary" onClick={() => dialog.current?.close()}>
          Entendi
        </button>
      </dialog>
    </>
  )
}
