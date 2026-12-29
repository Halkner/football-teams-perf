// Dialog modal compartilhado, inclusive quando o editor já está em outro dialog.
export function confirmAction(message: string, action = 'Confirmar', destructive = false) {
  return new Promise<boolean>(resolve => {
    const dialog = document.createElement('dialog')
    dialog.className = 'action-dialog decision'
    dialog.setAttribute('aria-labelledby','decision-title')
    dialog.setAttribute('aria-describedby','decision-detail')
    const title = document.createElement('h2')
    title.id = 'decision-title'
    title.textContent = 'Confirmar ação'
    const detail = document.createElement('p')
    detail.id = 'decision-detail'
    detail.textContent = message
    const controls = document.createElement('div')
    controls.className = 'decision-buttons'
    const cancel = document.createElement('button')
    cancel.textContent = 'Cancelar'
    cancel.autofocus = true
    const proceed = document.createElement('button')
    proceed.textContent = action
    proceed.className = destructive ? 'decision-danger' : 'decision-save'
    const dismiss = () => dialog.close()
    cancel.onclick = dismiss
    proceed.onclick = () => dialog.close('continue')
    controls.append(cancel,proceed)
    dialog.append(title,detail,controls)
    dialog.onclose = () => {
      window.removeEventListener('popstate',dismiss)
      dialog.remove()
      resolve(dialog.returnValue === 'continue')
    }
    document.body.append(dialog)
    window.addEventListener('popstate',dismiss)
    dialog.showModal()
  })
}
