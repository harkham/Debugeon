import { useEffect, useRef } from 'react'
import { qualityOf } from '../game/captures'
import { parOf, ROOMS } from '../game/rooms'
import { SPECIES } from '../game/species'
import { actions, isOpen, useGame, useTexts } from '../game/store'
import { Specimen } from './Specimen'

export function Victory({ index }: { index: number }) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  const room = ROOMS[index]
  const species = t.species[room.id]
  const patch = useGame((s) => s.patch.size)
  const runs = useGame((s) => s.runs)
  const captures = useGame((s) => s.captures)
  const openAll = useGame((s) => s.openAll)
  const par = parOf(room)
  const quality = qualityOf(patch, par)
  const cycles = Math.max(0, ...(runs?.map((r) => r.cycles) ?? []))
  const complete = Object.keys(captures).length === ROOMS.length
  const after = [...ROOMS.keys()].map((i) => (index + 1 + i) % ROOMS.length).find((i) => !captures[ROOMS[i].id] && isOpen({ captures, openAll }, i))

  useEffect(() => void dialog.current?.showModal(), [])

  return (
    <dialog ref={dialog} className="sheet" onClose={actions.closeVictory} aria-labelledby="species-name">
      <div className="tray">
        <Specimen id={room.id} quality={quality} />
      </div>
      <div className="sheet-copy">
        <h2 id="species-name">{species.name}</h2>
        <p className="latin" lang="la">{SPECIES[room.id].latin}</p>
        <p className="bug-name">{species.bug}</p>
        <p>{species.about}</p>
        <p>{species.spot}</p>
        <p className={`quality ${quality}`}>
          <strong>{t.quality[quality]}.</strong>{' '}
          {quality === 'intact' ? t.victory.intact(patch) : t.victory.heavy(patch, par)}{' '}
          {t.victory.cycles(cycles)}
        </p>
        <div className="actions">
          {after !== undefined && !complete
            ? <button className="slab primary" autoFocus onClick={() => actions.go({ kind: 'room', index: after })}>{t.victory.next}</button>
            : <button className="slab primary" autoFocus onClick={() => actions.go({ kind: 'collection' })}>{t.victory.collection}</button>}
          <button className="slab" onClick={() => dialog.current?.close()}>{t.victory.stay}</button>
        </div>
      </div>
    </dialog>
  )
}
