import { useEffect, useRef, useState } from 'react'
import { ROOMS } from '../game/rooms'
import { actions, isOpen, nextRoom, useGame, useTexts } from '../game/store'
import { SavedNote } from './SavedNote'

/** Ouvre la liste des salles, le même bouton sur tous les écrans. */
export function RoomsButton() {
  const t = useTexts()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="slab" aria-haspopup="dialog" onClick={() => setOpen(true)}>{t.roomList.open}</button>
      {open && <Rooms onClose={() => setOpen(false)} />}
    </>
  )
}

/** Toutes les salles d'un coup d'œil, pour changer de salle sans repasser par la carte. */
function Rooms({ onClose }: { onClose: () => void }) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  const solved = useGame((s) => s.solved)
  const openAll = useGame((s) => s.openAll)
  const current = useGame((s) => (s.screen.kind === 'room' ? s.screen.index : -1))
  const enter = (index: number) => {
    dialog.current?.close()
    if (index !== current) actions.go({ kind: 'room', index })
  }

  // Le clavier part de la salle où l'on est, ou de la prochaine à résoudre.
  useEffect(() => {
    dialog.current!.showModal()
    const { screen, ...progress } = useGame.getState()
    const start = screen.kind === 'room' ? screen.index : Math.max(0, nextRoom(progress))
    dialog.current!.querySelectorAll<HTMLButtonElement>('.room-list button')[start]?.focus()
  }, [])

  return (
    <dialog ref={dialog} className="sheet small-sheet rooms-sheet" onClose={onClose} aria-labelledby="rooms-title">
      <div className="sheet-copy">
        <h2 id="rooms-title">{t.roomList.title}</h2>
        <p className="contents">{t.map.progress(ROOMS.filter((r) => solved[r.id]).length, ROOMS.length)}</p>
        <SavedNote />
        <div className="room-floors">
          {t.floors.map((floor, f) => {
            const rooms = ROOMS.map((room, index) => ({ room, index })).filter(({ room }) => room.floor === f)
            const locked = rooms.some(({ index }) => !isOpen({ solved, openAll }, index))
            return (
              <section key={f}>
                <h3>{floor.name}</h3>
                <p>{locked ? t.map.locked : floor.subject}</p>
                <ol className="room-list">
                  {rooms.map(({ room, index }) => (
                    <li key={room.id}>
                      <button disabled={!isOpen({ solved, openAll }, index)} aria-current={index === current ? 'page' : undefined} onClick={() => enter(index)}>
                        <strong>{t.rooms[room.id].title}</strong>
                        <span>{[index === current && t.roomList.here, solved[room.id] && t.map.solved].filter(Boolean).join(' · ')}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            )
          })}
        </div>
        <div className="actions">
          <button className="slab" onClick={() => dialog.current?.close()}>{t.roomList.close}</button>
          <button className="slab" aria-pressed={openAll} onClick={actions.openAll}>{openAll ? t.map.closeAll : t.map.openAll}</button>
        </div>
      </div>
    </dialog>
  )
}
