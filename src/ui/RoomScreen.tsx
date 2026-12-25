import { useEffect, useMemo, useRef, useState } from 'react'
import { SPEEDS } from '../game/player'
import { limitOf, ROOMS } from '../game/rooms'
import { actions, useGame, useTexts } from '../game/store'
import type { WorldEvent } from '../game/world'
import { Editor } from './Editor'
import { Guide } from './Guide'
import { Inspector } from './Inspector'
import { HomeButton, LanguageButton, SoundButton } from './Menu'
import { Prose } from './Prose'
import { RoomsButton } from './Rooms'
import { Victory } from './Victory'
import { pin, useSceneFrame, useSceneRegion, useStage } from './stage-context'

export function RoomScreen({ index }: { index: number }) {
  const t = useTexts()
  const room = ROOMS[index]
  const stage = useStage()
  const region = useSceneRegion()
  const bubble = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(false)
  const [guide, setGuide] = useState(false)
  const run = useGame((s) => s.runs?.[s.variant] ?? null)
  const step = useGame((s) => s.step)
  const status = useGame((s) => s.status)
  const showVictory = useGame((s) => s.showVictory)
  const drag = useRef<{ x: number; y: number } | null>(null)

  // Au lancement, la doc s'efface : elle cacherait Pavé. Rouverte, elle reprend où on l'avait laissée.
  useEffect(() => {
    if (status === 'playing') setGuide(false)
  }, [status])

  // Une parole reste affichée quelques pas, le temps d'être lue.
  const speech = useMemo(() => {
    if (!run || status === 'editing') return null
    for (let i = step; i >= Math.max(0, step - 6); i--) {
      const { event } = run.steps[i]
      if (event?.type === 'say') return event.text
    }
    return null
  }, [run, step, status])

  useSceneFrame((s) => {
    if (bubble.current) pin(bubble.current, s.golemScreen(index), '-50%, -100%')
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !target.closest('.cm-editor, dialog')) {
        e.preventDefault()
        actions.run()
        return
      }
      if (target.closest('.cm-editor, input, select, dialog') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === ' ' && !target.closest('button, summary')) actions.toggle()
      else if (e.key === 'ArrowRight') actions.scrub((p) => p.nudge(1))
      else if (e.key === 'ArrowLeft') actions.scrub((p) => p.nudge(-1))
      else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  return (
    <main className={`room-screen ${wide ? 'wide-inspector' : ''}`}>
      <div className="room-stage">
        <header className="room-header">
          <HomeButton />
          <button className="slab" onClick={() => actions.go({ kind: 'map', floor: room.floor })}>{t.room.map}</button>
          <RoomsButton />
          <LanguageButton />
          <SoundButton />
        </header>
        <Brief index={index} />
        <div
          className="scene-space" ref={region}
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, y: e.clientY }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (!drag.current) return
            stage?.drag(e.clientX - drag.current.x, e.clientY - drag.current.y)
            drag.current = { x: e.clientX, y: e.clientY }
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onWheel={(e) => stage?.zoom(Math.exp(e.deltaY * 0.0012))}
        />
        {speech !== null && <div className="speech" ref={bubble}><span>{speech}</span></div>}
        <Report />
      </div>
      <div className="workbench">
        <EditorHeader index={index} guide={guide} onGuide={() => setGuide(!guide)} />
        <Transport />
        <Editor />
        <Problems />
        <Inspector onExpand={setWide} />
      </div>
      <Guide open={guide} onClose={() => setGuide(false)} />
      {showVictory && <Victory index={index} />}
    </main>
  )
}

function Brief({ index }: { index: number }) {
  const t = useTexts()
  const room = ROOMS[index]
  const { title, brief, hints: all } = t.rooms[room.id]
  const siblings = ROOMS.filter((r) => r.floor === room.floor)
  const hints = useGame((s) => s.hints)
  const variant = useGame((s) => s.variant)
  const seen = useGame((s) => s.seen)
  const list = useRef<HTMLOListElement>(null)
  // Les indices recouvrent une partie de la scène : on peut les replier sans les perdre.
  const [open, setOpen] = useState(true)
  const solved = useGame((s) => s.solved[room.id])
  const [lesson, setLesson] = useState(false)
  const ask = () => {
    setOpen(true)
    actions.hint()
  }
  // Sur téléphone, les indices défilent un par un : on amène le nouveau.
  useEffect(() => void list.current?.lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'start' }), [hints, open])
  return (
    <section className="brief">
      <p className="place">{t.room.place(t.floors[room.floor].name, siblings.indexOf(room) + 1, siblings.length)}</p>
      <h1>{title}</h1>
      <p><Prose>{brief}</Prose></p>
      {room.variants.length > 1 && (
        <div className="trials" role="group" aria-label={t.room.trials}>
          {room.variants.map((_, i) => (
            <button key={i} className={`trial ${seen[i] === true ? 'ok' : seen[i] === false ? 'ko' : ''}`} aria-pressed={variant === i} onClick={() => actions.selectVariant(i)}>
              {t.room.trial(i + 1)}
              {seen[i] !== null && <span className="visually-hidden">{seen[i] ? t.room.passed : t.room.failed}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="hint-actions">
        {hints > 0 && <button className="link more" onClick={() => setOpen(!open)}>{open ? t.room.hideHints : t.room.showHints(hints)}</button>}
        {hints < 3 && <button className={`link ${hints > 0 || solved ? 'more' : ''}`} onClick={ask}>{hints === 0 ? t.room.hint : t.room.nextHint}</button>}
        {solved && <button className="link more" aria-expanded={lesson} onClick={() => setLesson(!lesson)}>{lesson ? t.room.hideLesson : t.room.lesson}</button>}
      </div>
      {solved && lesson && (
        <p className="lesson">
          <strong>{t.lessons[room.id].error}</strong>
          <span>{t.lessons[room.id].spot}</span>
        </p>
      )}
      <ol className="hints" aria-live="polite" ref={list}>
        {open && all.slice(0, hints).map((hint, i) => <li key={i}><Prose>{hint}</Prose></li>)}
      </ol>
    </section>
  )
}

/** Sur un petit téléphone, le verdict peut naître sous la barre de lecture. */
const reveal = (element: HTMLElement | null) => {
  void element?.scrollIntoView({ block: 'nearest' })
}

/** Compteurs de la salle et verdict de l'épreuve. */
function Report() {
  const t = useTexts()
  const room = useGame((s) => ROOMS[s.screen.kind === 'room' ? s.screen.index : 0])
  const run = useGame((s) => s.runs?.[s.variant] ?? null)
  const runs = useGame((s) => s.runs)
  const variant = useGame((s) => s.variant)
  const status = useGame((s) => s.status)
  const step = useGame((s) => s.step)
  const patch = useGame((s) => s.patch.size)
  const definition = room.variants[variant]
  const state = run && status !== 'editing' ? run.steps[step].state : null

  const crystals = definition.map.join('').match(/[*X]/g)?.length ?? 0
  const counters: [string, string][] = []
  if (crystals > 0) counters.push([t.room.crystals, `${state?.picked ?? 0}/${crystals}`])
  if (definition.oil !== undefined) counters.push([t.room.oil, String(state?.oil ?? definition.oil)])
  if (definition.target !== undefined) counters.push([t.room.target, String(definition.target).replace('-', '−')])
  if (definition.reads !== undefined) counters.push([t.room.reads, String(state?.readsLeft ?? definition.reads)])

  const nextFailing = runs?.findIndex((r) => !r.verdict.ok) ?? -1
  return (
    <div className="report">
      {counters.length > 0 && (
        <dl className="counters">
          {counters.map(([name, value]) => <div key={name}><dt>{name}</dt><dd key={value}>{value}</dd></div>)}
        </dl>
      )}
      <div className="verdict-slot" aria-live="polite">
        {status === 'failed' && run && !run.verdict.ok && (
          <div className="verdict ko" ref={reveal}>
            <strong><Prose>{run.verdict.title}</Prose></strong>
            {run.verdict.detail && <span><Prose>{run.verdict.detail}</Prose></span>}
          </div>
        )}
        {status === 'heavy' && (
          <div className="verdict ko" ref={reveal}>
            <strong>{t.room.tooHeavy}</strong>
            <span>{t.room.lighten(patch, limitOf(room))}</span>
          </div>
        )}
        {status === 'passed' && nextFailing !== -1 && (
          <div className="verdict ok" ref={reveal}>
            <strong>{t.room.notAll(variant + 1, nextFailing + 1)}</strong>
            <span>{t.room.sameProgram}</span>
            <button className="slab primary" onClick={() => actions.selectVariant(nextFailing, true)}>{t.room.seeTrial(nextFailing + 1)}</button>
          </div>
        )}
      </div>
    </div>
  )
}

const TICK: Partial<Record<WorldEvent['type'], string>> = {
  pick: 'gem', bump: 'bad', fall: 'bad', door: 'gem', choose: 'gem', swap: 'move', move: 'move', read: 'faint', mark: 'faint', say: 'say',
}

function Transport() {
  const t = useTexts()
  const run = useGame((s) => s.runs?.[s.variant] ?? null)
  const step = useGame((s) => s.step)
  const status = useGame((s) => s.status)
  const speed = useGame((s) => s.speed)
  const ready = useGame((s) => s.compilation.chunk !== null)
  const last = run ? run.steps.length - 1 : 0
  const ticks = useMemo(() => {
    if (!run) return {}
    const paths: Record<string, string> = {}
    run.steps.forEach((s, i) => {
      const kind = s.event && TICK[s.event.type]
      if (kind) paths[kind] = `${paths[kind] ?? ''}M${((i / Math.max(1, run.steps.length - 1)) * 1000).toFixed(1)} 0V10`
    })
    return paths
  }, [run])
  const playing = status === 'playing'
  // Sur téléphone, la barre suit le lecteur jusque dans le code : au lancement, on remonte voir la
  // scène. Une pause ou une reprise, elles, ne l'arrachent pas à la ligne qu'il est en train de lire.
  const play = () => {
    if (!playing && status !== 'paused') scrollTo(0, 0)
    actions.toggle()
  }
  return (
    <div className="transport">
      <button className="slab primary play" disabled={!ready} onClick={play}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M7 5h4v14H7zM14 5h4v14h-4z" fill="currentColor" /> : <path d="M7 4.5v15l13-7.5z" fill="currentColor" />}</svg>
        {playing ? t.room.pause : status === 'paused' ? t.room.resume : status === 'editing' ? t.room.run : t.room.rerun}
      </button>
      <button className="slab icon" disabled={!ready} aria-label={t.room.back} title={t.room.backKey} onClick={() => actions.scrub((p) => p.nudge(-1))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5v14l-9-7z" fill="currentColor" /><path d="M6 5v14" /></svg>
      </button>
      <button className="slab icon" disabled={!ready} aria-label={t.room.forward} title={t.room.forwardKey} onClick={() => actions.scrub((p) => p.nudge(1))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l9-7z" fill="currentColor" /><path d="M18 5v14" /></svg>
      </button>
      <div className="timeline">
        <svg viewBox="0 0 1000 10" preserveAspectRatio="none" aria-hidden="true">
          {Object.entries(ticks).map(([kind, d]) => <path key={kind} d={d} className={`tick-${kind}`} />)}
        </svg>
        <input
          type="range" min={0} max={Math.max(1, last)} value={Math.min(step, last)} disabled={!run} aria-label={t.room.timeline}
          aria-valuetext={t.room.step(step, last)} style={{ '--at': `${last ? (step / last) * 100 : 0}%` } as React.CSSProperties}
          onChange={(e) => actions.scrub((p) => p.seek(Number(e.target.value)))}
        />
      </div>
      <div className="speeds" role="group" aria-label={t.room.speed}>
        {SPEEDS.map((s) => <button key={s} aria-pressed={speed === s} onClick={() => actions.setSpeed(s)}>×{s}</button>)}
      </div>
    </div>
  )
}

function EditorHeader({ index, guide, onGuide }: { index: number; guide: boolean; onGuide: () => void }) {
  const t = useTexts()
  const patch = useGame((s) => s.patch.size)
  const room = ROOMS[index]
  const limit = limitOf(room)
  return (
    <header className="editor-header">
      <h2>program.ely</h2>
      <p className={patch > limit ? 'over' : ''} title={t.editor.patchHelp}>
        {t.editor.patch(patch, limit)}
      </p>
      <button className="link" disabled={patch === 0} onClick={actions.reset}>{t.editor.reset}</button>
      <button className="slab" aria-pressed={guide} title={t.guide.about} onClick={onGuide}>{t.guide.open}</button>
    </header>
  )
}

function Problems() {
  const t = useTexts()
  const diagnostics = useGame((s) => s.compilation.diagnostics)
  const source = useGame((s) => s.source)
  if (diagnostics.length === 0) return null
  const lineOf = (offset: number) => source.slice(0, offset).split('\n').length
  return (
    <ul className="problems" aria-live="polite">
      {diagnostics.slice(0, 3).map((d) => (
        <li key={`${d.code}${d.span.start}`} className={d.severity} onMouseEnter={() => actions.highlight(d.span)} onMouseLeave={() => actions.highlight(null)}>
          <span>{t.editor.line(lineOf(d.span.start))}</span>
          <p><Prose>{d.message}</Prose> {d.help && <em><Prose>{d.help}</Prose></em>}</p>
        </li>
      ))}
    </ul>
  )
}

