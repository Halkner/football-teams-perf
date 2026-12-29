import { useState } from 'react'

// A aba guarda somente escolhas de interface. Nunca coloque dados da conta na URL.
export function useTabChoice(scope: string, name: string, initial = '') {
  const key = 'projeta:ui:' + scope + ':' + name
  const [value, setValue] = useState(() => {
    try {
      return sessionStorage.getItem(key) ?? initial
    } catch {
      return initial
    }
  })
  return [
    value,
    (next: string) => {
      setValue(next)
      try {
        sessionStorage.setItem(key, next)
      } catch {
        /* a seleção continua disponível em memória */
      }
    },
  ] as const
}

export function saveReturnPoint(active = document.activeElement) {
  const focus = active instanceof HTMLElement ? active.dataset.returnFocus : undefined
  history.replaceState({ ...history.state, top: window.scrollY, focus }, '')
}

export function restoreReturnPoint() {
  const { top, focus } = history.state ?? {}
  if (typeof top !== 'number') return
  let attempts = 0
  function restore() {
    const el = focus
      ? document.querySelector<HTMLElement>('[data-return-focus="' + CSS.escape(focus) + '"]')
      : null
    if (
      ++attempts < 45 &&
      ((focus && !el) || document.documentElement.scrollHeight < top + innerHeight - 1)
    ) {
      timer = window.setTimeout(restore, 50)
      return
    }
    el?.focus({ preventScroll: true })
    window.scrollTo(0, top)
    stop()
  }
  function stop() {
    clearTimeout(timer)
    for (const event of events) window.removeEventListener(event, stop)
  }
  const events = ['pointerdown', 'wheel', 'keydown', 'popstate']
  let timer = window.setTimeout(restore, 40)
  for (const event of events) window.addEventListener(event, stop)
  return stop
}

export function useBreakdownFilters(scope: string) {
  const [result, setResult] = useTabChoice(scope, 'result')
  const [venue, setVenue] = useTabChoice(scope, 'venue')
  const [half, setHalf] = useTabChoice(scope, 'half')
  return { result, setResult, venue, setVenue, half, setHalf }
}
