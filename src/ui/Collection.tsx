import { useState } from 'react'
import { parOf, ROOMS } from '../game/rooms'
import { SPECIES } from '../game/species'
import { actions, isOpen, useGame, useTexts } from '../game/store'
import { Silhouette, Specimen } from './Specimen'

export function Collection() {
  const t = useTexts()
  const captures = useGame((s) => s.captures)
  const openAll = useGame((s) => s.openAll)
  const first = ROOMS.findIndex((r) => captures[r.id])
  const [selected, setSelected] = useState(Math.max(0, first))
  const room = ROOMS[selected]
  const species = t.species[room.id]
  const { title } = t.rooms[room.id]
  const floor = t.floors[room.floor].name
  const capture = captures[room.id]
  const count = Object.keys(captures).length
  const open = isOpen({ captures, openAll }, selected)

  return (
    <main className="collection">
      <header>
        <h1>{t.collection.title}</h1>
        <p>{t.collection.count(count, ROOMS.length)}</p>
        <button className="slab" onClick={() => actions.go({ kind: 'map', floor: room.floor })}>{t.collection.leave}</button>
      </header>
      <div className="case">
        {ROOMS.map((r, i) => {
          const c = captures[r.id]
          return (
            <button key={r.id} aria-pressed={i === selected} className={c ? 'caught' : ''} onClick={() => setSelected(i)} aria-label={c ? t.species[r.id].name : t.collection.emptySlot(t.rooms[r.id].title)}>
              {c ? <Specimen id={r.id} quality={c.quality} /> : <Silhouette id={r.id} />}
            </button>
          )
        })}
      </div>
      <aside className="card" key={room.id}>
        {capture ? (
          <>
            <h2>{species.name}</h2>
            <p className="latin" lang="la">{SPECIES[room.id].latin}</p>
            <p className="bug-name">{species.bug}</p>
            <p>{species.about}</p>
            <h3>{t.collection.spot}</h3>
            <p>{species.spot}</p>
            <h3>{t.quality[capture.quality]}</h3>
            <p>{t.collection.caught(capture.patch, capture.quality === 'intact' ? null : parOf(room), floor, title)}</p>
          </>
        ) : (
          <>
            <h2>{t.collection.empty}</h2>
            <p>{t.collection.lives(title, floor)}</p>
          </>
        )}
        <button className="slab primary" disabled={!open} onClick={() => actions.go({ kind: 'room', index: selected })}>
          {capture ? t.collection.again : open ? t.collection.hunt : t.collection.locked}
        </button>
      </aside>
    </main>
  )
}
