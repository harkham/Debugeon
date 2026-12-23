import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Player } from '../src/game/player'
import { ROOMS } from '../src/game/rooms'
import { compileRoom, runVariant } from '../src/game/runner'

const room = ROOMS.find((r) => r.id === 'fencepost')!
const run = runVariant(room, compileRoom(room, room.fixed), 0)
const rest = run.steps[0].state

describe('lecteur', () => {
  let player: Player
  let steps: number[]
  let ended: number
  let paused: number
  beforeEach(() => {
    steps = []
    ended = paused = 0
    player = new Player({ onStep: (i) => steps.push(i), onEnd: () => ended++, onPause: () => paused++ })
    player.load(run)
  })
  const finish = (dt = 1 / 60) => {
    for (let i = 0; i < 5000 && player.playing; i++) player.tick(dt, rest)
  }

  it('passe par chaque pas, dans l’ordre, quelle que soit la cadence d’images', () => {
    for (const dt of [1 / 240, 1 / 60, 0.1]) {
      player.load(run)
      steps = []
      player.play()
      finish(dt)
      expect(steps).toEqual(run.steps.map((_, i) => i).slice(1))
    }
    expect(ended).toBe(3)
  })
  it('à grande vitesse, plusieurs pas tiennent dans une image', () => {
    player.speed = 1000
    player.play()
    player.tick(0.1, rest)
    expect(steps.length).toBeGreaterThan(5)
  })
  it('défiler donne exactement l’état calculé', () => {
    for (const i of [9, 3, run.steps.length - 1, 0]) {
      player.seek(i)
      const pose = player.tick(0, rest)
      expect(pose.to).toBe(run.steps[i].state)
      expect(pose.t).toBe(1)
    }
  })
  it('s’arrête sur un point d’arrêt, puis repart', () => {
    player.breakpoints = new Set([3])
    player.play()
    finish()
    expect(paused).toBe(1)
    expect(run.steps[steps.at(-1)!].line).toBe(3)
    player.play()
    finish()
    expect(paused).toBe(2)
  })
  it('se relance depuis le début une fois terminé', () => {
    player.play()
    finish()
    player.play()
    expect(player.playing).toBe(true)
    expect(player.tick(0, rest).to).toBe(run.steps[0].state)
  })
})

describe('programme qui ne fait rien', () => {
  it.each([[''], ['# rien\n'], ['function f() { forward() }\n']])('%j se lit jusqu’au bout', (source) => {
    const ended = vi.fn()
    const player = new Player({ onStep: () => {}, onEnd: ended, onPause: () => {} })
    const run = runVariant(ROOMS[0], compileRoom(ROOMS[0], source), 0)
    expect(run.steps).toHaveLength(1)
    expect(run.verdict.ok).toBe(false)
    player.load(run)
    player.play()
    player.tick(1, run.steps[0].state)
    expect(ended).toHaveBeenCalledOnce()
  })
})
