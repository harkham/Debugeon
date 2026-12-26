import { useEffect, useRef, useState } from 'react'
import { ROOMS } from '../game/rooms'
import { actions, isOpen, useGame, useTexts } from '../game/store'
import { Share } from './Share'

export function Victory({ index }: { index: number }) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  const lesson = t.lessons[ROOMS[index].id]
  const patch = useGame((s) => s.patch.size)
  const runs = useGame((s) => s.runs)
  const solved = useGame((s) => s.solved)
  const openAll = useGame((s) => s.openAll)
  // Un étage fini, c'est assez de travail pour vouloir le mettre à l'abri.
  const floorDone = ROOMS.every((r) => r.floor !== ROOMS[index].floor || solved[r.id])
  const last = ROOMS[index].id === 'queen'
  const [sharing, setSharing] = useState(false)
  const cycles = Math.max(0, ...(runs?.map((r) => r.cycles) ?? []))
  const after = [...ROOMS.keys()].map((i) => (index + 1 + i) % ROOMS.length).find((i) => !solved[ROOMS[i].id] && isOpen({ solved, openAll }, i))

  useEffect(() => {
    dialog.current!.showModal()
    // Sinon le navigateur choisit le lien de sauvegarde, qui vient avant.
    dialog.current!.querySelector<HTMLButtonElement>('.primary')!.focus()
  }, [])

  return (
    <>
      <dialog ref={dialog} className="sheet small-sheet" onClose={actions.closeVictory} aria-labelledby="victory-title">
        <div className="sheet-copy">
          <h2 id="victory-title">{t.victory.title}</h2>
          <p className="contents">{lesson.error}</p>
          <p>{lesson.spot}</p>
          <p>{t.victory.stats(patch, cycles)}</p>
          {floorDone && <p>{t.victory.floorDone} <button className="link" onClick={() => setSharing(true)}>{t.share.open}</button></p>}
          <div className="actions">
            {last && <button className="slab primary" onClick={() => actions.go({ kind: 'end' })}>{t.ending.leave}</button>}
            {after !== undefined
              ? <button className={`slab ${last ? '' : 'primary'}`} onClick={() => actions.go({ kind: 'room', index: after })}>{t.victory.next}</button>
              : <button className={`slab ${last ? '' : 'primary'}`} onClick={() => actions.go({ kind: 'map', floor: ROOMS[index].floor })}>{t.victory.map}</button>}
            {after !== undefined && <button className="slab" onClick={() => actions.go({ kind: 'map', floor: ROOMS[index].floor })}>{t.victory.map}</button>}
            <button className="slab" onClick={() => dialog.current?.close()}>{t.victory.stay}</button>
          </div>
        </div>
      </dialog>
      {sharing && <Share onClose={() => setSharing(false)} />}
    </>
  )
}
