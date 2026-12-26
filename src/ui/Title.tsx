import { useMemo, useState } from 'react'
import { ROOMS } from '../game/rooms'
import { compileRoom, runVariant } from '../game/runner'
import { actions, canLeave, nextRoom, useGame, useTexts } from '../game/store'
import { Code } from './Code'
import { Import } from './Import'
import { LanguageButton } from './Menu'
import { RoomsButton } from './Rooms'
import { SavedNote } from './SavedNote'
import { useSceneRegion } from './stage-context'

/** La salle de la ronde infinie : son programme fait une démonstration qui ne s'arrête jamais. */
export const TITLE_ROOM = ROOMS.findIndex((r) => r.id === 'endless')

export function Title({ step }: { step: number }) {
  const t = useTexts()
  const region = useSceneRegion()
  const [importing, setImporting] = useState(false)
  const solved = useGame((s) => s.solved)
  const openAll = useGame((s) => s.openAll)
  const started = Object.keys(solved).length > 0
  const next = nextRoom({ solved, openAll })
  const room = ROOMS[TITLE_ROOM]
  const steps = useMemo(() => runVariant(room, compileRoom(room, room.broken), 0).steps, [room])

  return (
    <main className="title-screen">
      <div className="title-copy">
        <h1>Debugeon</h1>
        <p>{t.title.pitch}</p>
        <div className="actions">
          {started && next !== -1 ? (
            <>
              <button className="slab primary" onClick={() => actions.go({ kind: 'room', index: next })}>{t.title.resume(t.rooms[ROOMS[next].id].title)}</button>
              <button className="slab" onClick={() => actions.go({ kind: 'map', floor: ROOMS[next].floor })}>{t.title.map}</button>
            </>
          ) : started ? (
            <button className="slab primary" onClick={() => actions.go({ kind: 'map', floor: 0 })}>{t.title.map}</button>
          ) : (
            <button className="slab primary" onClick={() => actions.go({ kind: 'map', floor: 0 })}>{t.title.start}</button>
          )}
          {started && <RoomsButton />}
          {canLeave({ solved }) && <button className="slab" onClick={() => actions.go({ kind: 'end' })}>{t.ending.again}</button>}
          <LanguageButton full />
        </div>
        <div className="title-save">
          <SavedNote />
          <button className="link" onClick={() => setImporting(true)}>{t.import.open}</button>
        </div>
      </div>
      <div className="title-scene" ref={region} />
      <figure className="title-code">
        <Code source={room.broken} line={steps[Math.min(step, steps.length - 1)].line} />
        <figcaption>{t.title.demo}</figcaption>
      </figure>
      <footer className="title-version">{t.title.version} {__VERSION__}{__COMMIT__ && ` (${__COMMIT__})`}</footer>
      {importing && <Import onClose={() => setImporting(false)} />}
    </main>
  )
}
