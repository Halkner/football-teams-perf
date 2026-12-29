'use client'

import ComparePicker,{type Context} from './ComparePicker'
import Badge from './Badge'
import {useState,useRef,useEffect} from 'react'

type Game = { opponent: string; round: number; total: number; points?:number }

export default function Chart({rows,base}: {rows: Game[];base?:Context}) {
  const [other,change]=useState<{label:string;rows:Game[]}|null>(null)
  useEffect(()=>{performance.mark('projeta-chart-ready')},[])
  useEffect(()=>{
    function clear(){change(null)}
    window.addEventListener('pagehide',clear)
    window.addEventListener('popstate',clear)
    return ()=>{
      window.removeEventListener('pagehide',clear)
      window.removeEventListener('popstate',clear)
    }
  },[])
  const modal=useRef<HTMLDialogElement>(null)
  const [open,setOpen]=useState(false)
  const [selected, setSelected] = useState(rows.length - 1)
  const game = rows[selected]
  if (!game) return <p>Sem jogos disponíveis.</p>
  const ceiling = Math.max(20, Math.ceil(Math.max(rows[rows.length-1].total,other?.rows.at(-1)?.total??0) / 20) * 20)
  const x = (index:number) => index * 100 / Math.max(1, rows.length - 1)
  const y = (total:number) => 100 - total * 100 / ceiling
  const label = game.round + 'ª rodada · ' + game.opponent + ' · ' + game.total + ' pts'
  return <>
    {base && <ComparePicker base={base} change={change}/>}
    {base && other && <div className="compare-key">
      <b>{base.label}</b>
      <span>{other.label}</span>
      <button className="show-picks" onClick={()=>change(null)}>Remover comparação</button>
      <small>Comparação por ordem de jogo. O eixo mostra os adversários da primeira projeção.</small>
    </div>}
    <div className="plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img"
        aria-label={'Pontos acumulados em ' + rows.length + ' rodadas'}>
        <polyline data-curve="points" points={rows.map((r,i)=>x(i)+','+y(r.total)).join(' ')}
          fill="none" stroke="#ffca55" strokeWidth="3" vectorEffect="non-scaling-stroke"/>
        {other && <polyline data-curve="comparison" points={other.rows.map((r,i)=>x(i)+','+y(r.total)).join(' ')}
          fill="none" stroke="#78bcff" strokeWidth="3" strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/>}
      </svg>
      {[0,1,2,3,4].map(i=><span className="tick" key={i} style={{bottom:i*25+'%'}}>{ceiling*i/4}</span>)}
      {rows.map((r,i)=><span className="opponent" key={r.round} style={{left:x(i)+'%'}}>
        <span>{r.opponent}</span>
        {(i%6===0 && i<rows.length-2 || i===rows.length-1) && <small>R{r.round}</small>}
      </span>)}
      <i style={{left:x(selected)+'%',top:y(game.total)+'%'}}/>
      <input type="range" min="0" max={rows.length-1} value={selected}
        aria-label="Consultar rodada" aria-valuetext={label}
        onPointerMove={event=>{
          if (event.pointerType !== 'mouse') return
          const box = event.currentTarget.getBoundingClientRect()
          setSelected(Math.round((rows.length-1)*Math.max(0,Math.min(1,(event.clientX-box.left)/box.width))))
        }}
        onChange={event=>setSelected(event.target.valueAsNumber)}/>
    </div>
    <output>{other && base?base.label+' · ':''}{label}</output>
    {other && other.rows[selected] && <p className="compare-result">{other.label} · {other.rows[selected].round}ª rodada · {other.rows[selected].opponent} · {other.rows[selected].total} pts</p>}
    {rows.some(row=>row.points!==undefined) && <>
      <button className="show-picks" onClick={()=>{setOpen(true);modal.current?.showModal()}}>Ver palpites</button>
      <dialog className="picks-dialog" ref={modal} aria-labelledby="picks-title" onClose={()=>setOpen(false)}>
        <div><h2 id="picks-title">Palpites por rodada</h2>
          <button onClick={()=>modal.current?.close()}>Fechar</button></div>
        {open && <ol className="games">{rows.map(row=><li key={row.round}>
          <span>R{row.round}<Badge team={row.opponent}/>{row.opponent}</span>
          <b>{row.points===3?'Vitória':row.points===1?'Empate':row.points===0?'Derrota':'Sem palpite'}</b>
        </li>)}</ol>}
      </dialog>
    </>}
  </>
}
