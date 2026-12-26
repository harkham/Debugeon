import { useMemo, useRef, useState } from 'react'
import { EPILOGUE, ROOMS } from '../game/rooms'
import { compileRoom, runVariant } from '../game/runner'
import { actions, isOpen, useGame, useTexts } from '../game/store'
import { Code } from './Code'
import { HomeButton, LanguageButton, SoundButton } from './Menu'
import { Share } from './Share'
import { pin, useSceneFrame, useSceneRegion } from './stage-context'

/** La sortie du donjon : Pavé retrouve le jour, et le joueur ce qu'il a appris. */
export function Ending({ step, climbing }: { step: number; climbing: boolean }) {
  const t = useTexts()
  const region = useSceneRegion()
  const bubble = useRef<HTMLDivElement>(null)
  const [sharing, setSharing] = useState(false)
  const solved = useGame((s) => s.solved)
  const openAll = useGame((s) => s.openAll)
  const { steps } = useMemo(() => runVariant(EPILOGUE, compileRoom(EPILOGUE, EPILOGUE.program), 0), [])
  const current = steps[Math.min(step, steps.length - 1)]
  const speech = steps.slice(0, step + 1).map((s) => s.event).find((event) => event?.type === 'say')
  const left = ROOMS.filter((room) => !solved[room.id]).length

  useSceneFrame((s) => {
    if (bubble.current) pin(bubble.current, s.golemScreen(ROOMS.length), '-50%, -100%')
  })

  return (
    <main className={`ending ${climbing ? 'climbing' : ''}`}>
      <div className="ending-stage">
        <header className="room-header">
          <HomeButton />
          <LanguageButton />
          <SoundButton />
        </header>
        <div className="ending-copy">
          <h1>{t.ending.title}</h1>
          <p>{t.ending.text}</p>
          <div className="actions">
            <button className="slab primary" onClick={() => actions.go({ kind: 'map', floor: 0 })}>{t.title.map}</button>
            <button className="slab" onClick={() => setSharing(true)}>{t.share.open}</button>
          </div>
        </div>
        <div className="ending-scene" ref={region} />
        {speech && <div className="speech" ref={bubble}><span>{speech.text}</span></div>}
      </div>
      <div className="ending-bench">
        <figure>
          <Code source={EPILOGUE.program} line={current.line} />
          <figcaption>{t.ending.program}</figcaption>
        </figure>
        <h2>{t.ending.learned}</h2>
        <p className="contents">{left ? t.ending.missing(left) : t.ending.all(ROOMS.length)}</p>
        <ul className="learned">
          {ROOMS.map((room, index) => (
            <li key={room.id} className={solved[room.id] ? '' : 'missing'}>
              {solved[room.id] ? (
                <>
                  <strong>{t.lessons[room.id].error}</strong>
                  <p>{t.lessons[room.id].spot}</p>
                </>
              ) : (
                // Le nom du bug gâcherait la salle : on ne montre que son titre.
                <>
                  <button className="link" disabled={!isOpen({ solved, openAll }, index)} onClick={() => actions.go({ kind: 'room', index })}>{t.rooms[room.id].title}</button>
                  <p>{t.map.unsolved}</p>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
      {sharing && <Share onClose={() => setSharing(false)} />}
    </main>
  )
}
