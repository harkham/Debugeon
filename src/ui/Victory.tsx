import { useEffect, useRef } from 'react'
import { ROOMS } from '../game/rooms'
import { actions, isOpen, useGame, useTexts } from '../game/store'

export function Victory({ index }: { index: number }) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  const lesson = t.lessons[ROOMS[index].id]
  const patch = useGame((s) => s.patch.size)
  const runs = useGame((s) => s.runs)
  const solved = useGame((s) => s.solved)
  const openAll = useGame((s) => s.openAll)
  const cycles = Math.max(0, ...(runs?.map((r) => r.cycles) ?? []))
  const after = [...ROOMS.keys()].map((i) => (index + 1 + i) % ROOMS.length).find((i) => !solved[ROOMS[i].id] && isOpen({ solved, openAll }, i))

  useEffect(() => void dialog.current?.showModal(), [])

  return (
    <dialog ref={dialog} className="sheet small-sheet" onClose={actions.closeVictory} aria-labelledby="victory-title">
      <div className="sheet-copy">
        <h2 id="victory-title">{t.victory.title}</h2>
        <p className="contents">{lesson.error}</p>
        <p>{lesson.spot}</p>
        <p>{t.victory.stats(patch, cycles)}</p>
        <div className="actions">
          {after !== undefined
            ? <button className="slab primary" autoFocus onClick={() => actions.go({ kind: 'room', index: after })}>{t.victory.next}</button>
            : <button className="slab primary" autoFocus onClick={() => actions.go({ kind: 'map', floor: ROOMS[index].floor })}>{t.victory.map}</button>}
          <button className="slab" onClick={() => dialog.current?.close()}>{t.victory.stay}</button>
        </div>
      </div>
    </dialog>
  )
}
