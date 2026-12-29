// Limite local por processo. A consulta de visibilidade precede cada chamada.
export function renderBudget(capacity=12, interval=5000, parallel=2, now=Date.now){
  const pending=new Map<string,Promise<ArrayBuffer>>()
  let tokens=capacity
  let last=now()
  return function render(key:string,produce:()=>Promise<ArrayBuffer>){
    const same=pending.get(key)
    if(same) return same
    const time=now()
    tokens=Math.min(capacity,tokens+Math.max(0,time-last)/interval)
    last=time
    if(tokens<1 || pending.size>=parallel) return null
    tokens--
    const task=Promise.resolve().then(produce).finally(()=>pending.delete(key))
    pending.set(key,task)
    return task
  }
}
