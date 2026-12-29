import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export default function ActionDialog({
  title,
  trigger,
  children,
  className = '',
  onOpen,
  canClose,
  initiallyOpen = false,
}: {
  title: string
  trigger: ReactNode
  children: ReactNode
  className?: string
  onOpen?: () => void
  initiallyOpen?: boolean
  canClose?: () => boolean | Promise<boolean>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const triggerButton = useRef<HTMLButtonElement>(null)
  const opened = useRef(false)
  useEffect(() => {
    if (!initiallyOpen || opened.current) return
    opened.current = true
    triggerButton.current?.click()
  }, [initiallyOpen])
  async function requestClose() {
    if (!canClose || await canClose()) dialog.current?.close()
  }
  return (
    <>
      <button
        type="button"
        ref={triggerButton}
        className={'dialog-trigger ' + className}
        aria-label={title}
        title={title}
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal()
          onOpen?.()
        }}
      >
        {trigger}
      </button>
      {createPortal(
        <dialog
          className="action-dialog"
          ref={dialog}
          aria-label={title}
          onCancel={(e) => {
            e.preventDefault()
            void requestClose()
          }}
        >
          <div className="row">
            <h2>{title}</h2>
            <button
              type="button"
              aria-label="Fechar"
              onClick={requestClose}
            >
              <X size={21} />
            </button>
          </div>
          {children}
        </dialog>,
        document.body,
      )}
    </>
  )
}
