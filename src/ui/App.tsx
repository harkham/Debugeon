import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import * as audio from '../audio'
import { Player } from '../game/player'
import { EPILOGUE, PLACES, ROOMS } from '../game/rooms'
import { compileRoom, runVariant } from '../game/runner'
import { currentRoom, player, useGame, useTexts } from '../game/store'
import { Stage } from '../scene/stage'
import { Ending } from './Ending'
import { MapScreen } from './MapScreen'
import { Restore } from './Restore'
import { TITLE_ROOM, Title } from './Title'
import { StageContext } from './stage-context'

// L'éditeur ne se charge qu'à l'entrée de la première salle.
const RoomScreen = lazy(() => import('./RoomScreen').then((m) => ({ default: m.RoomScreen })))

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const [failure, setFailure] = useState(false)
  const t = useTexts()
  const locale = useGame((s) => s.locale)
  const screen = useGame((s) => s.screen)
  const variant = useGame((s) => s.variant)
  const [climbing, setClimbing] = useState(false)
  const [demoStep, setDemoStep] = useState(0)

  useEffect(() => {
    let created: Stage | null = null
    let cancelled = false
    // Les nombres gravés sont dessinés dans des textures : la police doit être prête avant.
    const fonts = Promise.race([
      document.fonts.load('700 40px "Grenze Gotisch Variable"', '0123456789−'),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ])
    fonts.catch(() => {}).then(async () => {
      if (cancelled) return
      try {
        created = new Stage(canvas.current!)
        created.resize(innerWidth, innerHeight)
        await created.prepare()
        if (!cancelled) setStage(created)
      } catch (error) {
        console.error(error)
        setFailure(true)
      }
    })
    const onResize = () => created?.resize(innerWidth, innerHeight)
    addEventListener('resize', onResize)
    return () => {
      cancelled = true
      removeEventListener('resize', onResize)
      created?.dispose()
    }
  }, [])

  // Sur téléphone, un écran ne doit pas s'ouvrir là où le précédent avait défilé.
  // `void` : dans les navigateurs récents scrollTo renvoie une promesse, que React prendrait pour un nettoyage.
  useEffect(() => void scrollTo({ top: 0, behavior: 'instant' }), [screen])

  const floor = screen.kind === 'room' ? ROOMS[screen.index].floor : screen.kind === 'map' ? screen.floor : screen.kind === 'end' ? EPILOGUE.floor : ROOMS[TITLE_ROOM].floor
  useEffect(() => {
    document.documentElement.dataset.floor = String(floor)
  }, [floor])
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  // La scène suit l'écran ; en salle, chaque image demande sa pose au lecteur.
  useEffect(() => {
    if (!stage) return
    if (screen.kind === 'map') {
      stage.onPose = null
      stage.setView({ kind: 'map', floor: screen.floor })
    } else if (screen.kind === 'room') {
      const rest = () => stage.restOf(screen.index)
      stage.onPose = (dt) => player.tick(dt, rest())
      stage.setView({ kind: 'room', index: screen.index })
    } else if (screen.kind === 'end') {
      const index = PLACES.indexOf(EPILOGUE)
      stage.setView({ kind: 'room', index })
      setClimbing(stage.climbing)
      const walk = new Player({ onStep: setDemoStep, onEnd: audio.playWin, onPause: () => {} })
      const run = runVariant(EPILOGUE, compileRoom(EPILOGUE, EPILOGUE.program), 0)
      walk.speed = 0.8
      walk.load(run)
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      if (calm) walk.seek(run.steps.length - 1)
      let waiting = !calm
      stage.onPose = (dt) => {
        // Pavé attend que la caméra l'ait rejoint.
        if (waiting && !stage.climbing) {
          waiting = false
          setClimbing(false)
          walk.play()
        }
        return walk.tick(dt, stage.restOf(index))
      }
    } else {
      stage.setVariant(TITLE_ROOM, 0)
      stage.setView({ kind: 'room', index: TITLE_ROOM })
      const room = ROOMS[TITLE_ROOM]
      const demo = new Player({ onStep: setDemoStep, onEnd: () => demo.play(), onPause: () => {} })
      demo.speed = 0.8
      demo.load(runVariant(room, compileRoom(room, room.broken), 0))
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!calm) demo.play()
      stage.onPose = (dt) => demo.tick(dt, stage.restOf(TITLE_ROOM))
    }
  }, [stage, screen])

  useEffect(() => {
    if (stage && screen.kind === 'room') stage.setVariant(screen.index, variant)
  }, [stage, screen, variant])

  const roomId = useGame((s) => currentRoom(s).id)

  return (
    <StageContext value={stage}>
      <canvas ref={canvas} className={`stage ${stage ? 'ready' : ''}`} aria-hidden="true" />
      {failure && <p className="no-webgl" role="alert">{t.app.noWebGL}</p>}
      {(screen.kind === 'title' || screen.kind === 'save') && <Title step={demoStep} />}
      {screen.kind === 'save' && <Restore key={screen.code} code={screen.code} />}
      {screen.kind === 'end' && <Ending step={demoStep} climbing={climbing} />}
      {screen.kind === 'map' && <MapScreen floor={screen.floor} />}
      {screen.kind === 'room' && <Suspense><RoomScreen key={roomId} index={screen.index} /></Suspense>}
    </StageContext>
  )
}
