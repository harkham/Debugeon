import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { FLOOR_COUNT, ROOMS } from '../game/rooms'
import { actions, isOpen, useGame, useTexts } from '../game/store'
import { Menu } from './Menu'
import { Share } from './Share'
import { pin, useSceneFrame, useSceneRegion, useStage } from './stage-context'

export function MapScreen({ floor }: { floor: number }) {
  const t = useTexts()
  const region = useSceneRegion()
  const stage = useStage()
  const captures = useGame((s) => s.captures)
  const openAll = useGame((s) => s.openAll)
  const labels = useRef(new Map<number, HTMLButtonElement>())
  const [hovered, setHovered] = useState<number | null>(null)
  const [sharing, setSharing] = useState(false)
  const wheel = useRef({ sum: 0, until: 0 })
  const touch = useRef(0)
  const rooms = ROOMS.map((room, index) => ({ room, index })).filter(({ room }) => room.floor === floor)
  const go = (next: number) => {
    if (next >= 0 && next < FLOOR_COUNT) actions.go({ kind: 'map', floor: next })
  }

  useSceneFrame((s) => {
    for (const [index, element] of labels.current) pin(element, s.roomScreen(index), '-50%, 0')
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('dialog')) return
      if (e.key === 'ArrowDown' || e.key === 'PageDown') go(floor + 1)
      else if (e.key === 'ArrowUp' || e.key === 'PageUp') go(floor - 1)
      else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const pick = (e: PointerEvent) => {
    const index = stage?.pick(e.clientX, e.clientY) ?? null
    return index !== null && ROOMS[index].floor === floor ? index : null
  }
  const enter = (index: number) => {
    if (isOpen({ captures, openAll }, index)) actions.go({ kind: 'room', index })
  }

  return (
    <>
      <main
        className="map-screen"
        onTouchStart={(e) => (touch.current = e.touches[0].clientY)}
        onTouchEnd={(e) => {
          const travel = touch.current - e.changedTouches[0].clientY
          if (Math.abs(travel) > 70) go(floor + Math.sign(travel))
        }}
        onWheel={(e) => {
          const now = performance.now()
          if (now < wheel.current.until) return
          wheel.current.sum += e.deltaY
          if (Math.abs(wheel.current.sum) < 60) return
          go(floor + Math.sign(wheel.current.sum))
          wheel.current = { sum: 0, until: now + 750 }
        }}
      >
        <div
          className="map-scene" ref={region} style={{ cursor: hovered !== null ? 'pointer' : undefined }}
          onPointerMove={(e) => e.pointerType === 'mouse' && setHovered(pick(e))}
          onClick={(e) => {
            const index = pick(e as unknown as PointerEvent)
            if (index !== null) enter(index)
          }}
        />
        <header className="map-header">
          <h1>{t.floors[floor].name}</h1>
          <p>{t.floors[floor].subject}</p>
        </header>
        <Menu onShare={() => setSharing(true)} />
        <div className="map-labels">
          {rooms.map(({ room, index }) => {
            const capture = captures[room.id]
            const open = isOpen({ captures, openAll }, index)
            return (
              <button
                key={room.id} disabled={!open} className={`room-label ${hovered === index ? 'hovered' : ''}`} onClick={() => enter(index)}
                ref={(element) => {
                  if (element) labels.current.set(index, element)
                  else labels.current.delete(index)
                }}
              >
                <strong>{t.rooms[room.id].title}</strong>
                <span>{capture ? t.map.caught[capture.quality](t.species[room.id].name) : open ? t.map.atLarge : t.map.locked}</span>
              </button>
            )
          })}
        </div>
        <nav className="depth" aria-label={t.map.floors}>
          {t.floors.map((f, i) => {
            const done = ROOMS.filter((r) => r.floor === i && captures[r.id]).length
            return (
              <button key={i} aria-current={i === floor} onClick={() => go(i)}>
                <span>{f.name}</span>
                <span className="pips" aria-label={t.map.progress(done, 3)}>{[0, 1, 2].map((k) => <i key={k} className={k < done ? 'on' : ''} />)}</span>
              </button>
            )
          })}
        </nav>
      </main>
      {sharing && <Share onClose={() => setSharing(false)} />}
    </>
  )
}
