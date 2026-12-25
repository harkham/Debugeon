import { insertBracket } from '@codemirror/autocomplete'
import { undo } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { useLayoutEffect, useRef } from 'react'
import { useTexts } from '../game/store'

/** Les signes d'Elytra que les claviers de téléphone cachent derrière une ou deux touches. */
const SIGNS = ['{', '}', '(', ')', '=', '<', '>', '+', '-', '[', ']', '*', '/', '%']

/** Écran tactile : c'est le clavier du téléphone qui s'ouvre. */
export const isTouch = () => matchMedia('(pointer: coarse)').matches

/** Écrit un signe comme s'il venait du clavier : les accolades se ferment, la frappe s'annule. */
function type(view: EditorView, sign: string) {
  view.dispatch(insertBracket(view.state, sign)
    ?? view.state.update(view.state.replaceSelection(sign), { userEvent: 'input.type', scrollIntoView: true }))
}

/** Rangée de signes, posée sur le clavier du téléphone tant que l'on écrit. */
export function KeyBar({ view }: { view: () => EditorView | null }) {
  const t = useTexts()
  const bar = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const place = () => {
      const visible = viewport ? viewport.offsetTop + viewport.height : innerHeight
      // Le clavier recouvre le bas de la page, ou bien la raccourcit. Dans ce cas, la barre de lecture reste visible.
      const covered = innerHeight - visible > 120
      const transport = document.querySelector<HTMLElement>('.transport')
      const below = !covered && transport && getComputedStyle(transport).position === 'fixed' ? transport.offsetHeight : 0
      bar.current!.style.top = `${visible - below}px`
    }
    place()
    viewport?.addEventListener('resize', place)
    viewport?.addEventListener('scroll', place)
    addEventListener('resize', place)
    return () => {
      viewport?.removeEventListener('resize', place)
      viewport?.removeEventListener('scroll', place)
      removeEventListener('resize', place)
    }
  }, [])

  const press = (action: (view: EditorView) => void) => () => {
    const editor = view()
    if (editor) action(editor)
  }
  return (
    // Sans preventDefault, toucher la rangée fermerait le clavier.
    <div ref={bar} className="key-bar" role="toolbar" aria-label={t.editor.keys} onMouseDown={(e) => e.preventDefault()}>
      <button tabIndex={-1} aria-label={t.editor.undo} onClick={press(undo)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H9" /></svg>
      </button>
      <div>{SIGNS.map((sign) => <button key={sign} tabIndex={-1} onClick={press((v) => type(v, sign))}>{sign}</button>)}</div>
    </div>
  )
}
