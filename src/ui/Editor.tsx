import { EditorView } from '@codemirror/view'
import { EditorState } from '@codemirror/state'
import { useEffect, useRef, useState } from 'react'
import { libraryOf, type Step } from '../game/runner'
import { actions, currentRoom, useGame } from '../game/store'
import { editorExtensions, setBreakpoints, setExecution, setHighlight, setPatched, showDiagnostics, type EditorBridge } from './editor-setup'
import { isTouch, KeyBar } from './KeyBar'

const NOTE_LENGTH = 34

/** Valeurs des variables citées sur la ligne en cours. */
function lineNote(source: string, step: Step): string {
  const line = source.split('\n')[step.line - 1] ?? ''
  const words = new Set(line.split('#')[0].match(/[\p{L}_][\p{L}\p{N}_]*/gu))
  const visible = new Map<string, string>()
  for (const v of step.frames[0].variables) if (v.global) visible.set(v.name, v.value)
  for (const v of step.frames.at(-1)!.variables) if (!v.global) visible.set(v.name, v.value)
  return [...visible].filter(([name]) => words.has(name)).map(([name, value]) => `${name} = ${value}`)
    .filter((text) => text.length <= NOTE_LENGTH).slice(0, 3).join(',  ')
}

export function Editor() {
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const [typing, setTyping] = useState(false)
  const roomId = useGame((s) => currentRoom(s).id)
  const source = useGame((s) => s.source)
  const compilation = useGame((s) => s.compilation)
  const patch = useGame((s) => s.patch)
  const highlight = useGame((s) => s.highlight)
  const breakpoints = useGame((s) => s.breakpoints)
  const run = useGame((s) => s.runs?.[s.variant] ?? null)
  const step = useGame((s) => s.step)
  const status = useGame((s) => s.status)

  useEffect(() => {
    const bridge: EditorBridge = {
      library: libraryOf(currentRoom(useGame.getState())),
      compilation: () => useGame.getState().compilation,
      onChange: actions.edit,
      onRun: actions.run,
      onBreakpoint: actions.toggleBreakpoint,
    }
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({ doc: useGame.getState().source, extensions: editorExtensions(bridge) }),
    })
    viewRef.current = view
    return () => {
      viewRef.current = null
      view.destroy()
    }
  }, [roomId])

  // Le texte peut changer de l'extérieur (retour au programme d'origine).
  useEffect(() => {
    const view = viewRef.current
    if (view && view.state.doc.toString() !== source) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: source } })
    }
  }, [source, roomId])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    showDiagnostics(view, compilation.diagnostics)
    view.dispatch({ effects: setPatched.of(patch.lines) })
  }, [compilation, patch, roomId])

  useEffect(() => void viewRef.current?.dispatch({ effects: setHighlight.of(highlight) }), [highlight])
  useEffect(() => void viewRef.current?.dispatch({ effects: setBreakpoints.of(breakpoints) }), [breakpoints, roomId])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const current = run && status !== 'editing' ? run.steps[step] : null
    if (!current) {
      view.dispatch({ effects: setExecution.of(null) })
      return
    }
    const fault = status === 'failed' && run!.outcome.kind !== 'done'
    view.dispatch({
      effects: setExecution.of({ span: current.span, line: current.line, mood: fault ? 'fault' : 'run', note: lineNote(source, current) }),
    })
    const block = view.lineBlockAt(Math.min(current.span.start, view.state.doc.length))
    const { scrollTop, clientHeight } = view.scrollDOM
    if (block.top < scrollTop + 20 || block.bottom > scrollTop + clientHeight - 20) {
      view.scrollDOM.scrollTop = block.top - clientHeight / 2
    }
  }, [run, step, status, source])

  return (
    <>
      <div className="editor" ref={host} onFocus={() => setTyping(isTouch())} onBlur={() => setTyping(false)} />
      {typing && <KeyBar view={() => viewRef.current} />}
    </>
  )
}
