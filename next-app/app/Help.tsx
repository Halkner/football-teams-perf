'use client'
import {useEffect,useRef,useState} from 'react'
export default function Help(){
  const ref=useRef<HTMLDialogElement>(null)
  const [offline,set]=useState(false)
  useEffect(()=>{
    const sync=()=>set(!navigator.onLine)
    sync()
    window.addEventListener('offline',sync)
    window.addEventListener('online',sync)
    return ()=>{window.removeEventListener('offline',sync);window.removeEventListener('online',sync)}
  },[])
  return <>
    <button className="help" aria-label="Como funciona?" title="Como funciona?" onClick={()=>ref.current?.showModal()}>?</button>
    {offline&&<p role="status" className="offline">Sem conexão. Guarde seu rascunho antes de sair.</p>}
    <dialog className="picks-dialog" ref={ref} aria-labelledby="guide">
      <div><h2 id="guide">Como funciona?</h2><button onClick={()=>ref.current?.close()}>Fechar</button></div>
      <h3>Escolha seu time</h3><p>Toque no nome do clube para trocar de equipe. Favoritar time abre essa equipe no início neste navegador.</p>
      <h3>Entenda os pontos</h3><p>Vitória vale 3, empate vale 1 e derrota vale 0. Jogos sem palpite não somam pontos. A classificação usa apenas resultados reais.</p>
      <h3>Crie e compare</h3><p>Em Minhas projeções, use Simular neste dispositivo ou entre com Google e escolha Criar projeção. Toque novamente em V, E ou D para retirar o palpite. O preenchimento em lote só completa jogos disponíveis em branco.</p>
      <p>No gráfico, arraste ou use as setas para conferir cada rodada. Comparar projeções permite sobrepor outro cenário da mesma temporada, inclusive de outro time.</p>
      <h3>Guarde seu trabalho</h3><p>Rascunhos ficam no navegador. Para mudar de dispositivo, exporte o arquivo em Minhas projeções e importe no destino. Entre e escolha Copiar para minha conta para salvar uma simulação na nuvem.</p>
      <h3>Publicações</h3><p>Só criadores e administradores publicam. Revise a prévia antes de confirmar. Edições pessoais ficam pendentes até atualizar a publicação. A estrela indica a principal da equipe na temporada.</p>
    </dialog>
  </>
}
