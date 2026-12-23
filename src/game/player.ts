import type { Pose } from '../scene/room-view'
import type { Run, Step } from './runner'
import type { WorldState } from './world'

/** Durée d'un pas à vitesse 1, en millisecondes. */
const DURATIONS: Record<string, number> = {
  move: 360, turn: 260, bump: 430, pick: 420, miss: 300, door: 850, mark: 120, read: 260, swap: 520, choose: 700, say: 480, fall: 900,
}
const PLAIN_STEP = 130

export const SPEEDS = [1, 2, 4, 12] as const

interface Hooks {
  /** Un pas vient de commencer (lecture) ou d'être atteint (défilement manuel). */
  onStep: (index: number, step: Step, live: boolean) => void
  onEnd: () => void
  onPause: () => void
}

/**
 * Tête de lecture sur une exécution déjà calculée. Avancer, reculer, défiler : tout revient à
 * déplacer (index, t), la scène se déduisant entièrement de ces deux nombres.
 */
export class Player {
  private run: Run | null = null
  private index = 0
  private t = 1
  private capture = 0
  private capturing: (() => void) | null = null
  playing = false
  speed = 1
  breakpoints = new Set<number>()

  constructor(private hooks: Hooks) {}

  load(run: Run | null) {
    this.run = run
    this.index = 0
    this.t = 1
    this.playing = false
    this.capture = 0
    this.capturing = null
    if (run) this.hooks.onStep(0, run.steps[0], false)
  }

  get finished() {
    return this.run !== null && this.index === this.run.steps.length - 1 && this.t >= 1
  }

  play() {
    if (!this.run) return
    if (this.finished) this.seek(0)
    this.playing = true
  }

  pause() {
    this.playing = false
  }

  seek(index: number) {
    if (!this.run) return
    this.index = Math.max(0, Math.min(this.run.steps.length - 1, index))
    this.t = 1
    this.capture = 0
    this.hooks.onStep(this.index, this.run.steps[this.index], false)
  }

  /** Un pas à la main : en avant on joue l'animation, en arrière on revient d'un cran. */
  nudge(direction: 1 | -1) {
    if (!this.run) return
    this.playing = false
    if (direction === -1) return this.seek(this.index - 1)
    if (this.index >= this.run.steps.length - 1) return this.hooks.onEnd()
    this.t = 0
    this.index++
    this.hooks.onStep(this.index, this.run.steps[this.index], true)
  }

  captureBug(done: () => void) {
    this.capturing = done
  }

  private duration(step: Step): number {
    // Plusieurs pas instantanés par image restent possibles à grande vitesse.
    return (step.event ? DURATIONS[step.event.type] : PLAIN_STEP) / this.speed
  }

  /** Avance le temps et décrit ce que la scène doit montrer. */
  tick(dt: number, rest: WorldState): Pose {
    if (this.capturing) {
      this.capture = Math.min(1, this.capture + dt / 1.7)
      if (this.capture === 1) {
        const done = this.capturing
        this.capturing = null
        done()
      }
    }
    const { run } = this
    if (!run) return { from: rest, to: rest, event: null, t: 1, mood: 'calm', capture: this.capture }

    let budget = dt * 1000
    while (budget > 0 && (this.t < 1 || this.playing)) {
      if (this.t < 1) {
        const duration = this.duration(run.steps[this.index])
        const left = (1 - this.t) * duration
        const used = Math.min(left, budget)
        this.t = used === left ? 1 : this.t + used / duration
        budget -= used
        continue
      }
      if (this.index >= run.steps.length - 1) {
        this.playing = false
        this.hooks.onEnd()
        break
      }
      const step = run.steps[++this.index]
      this.t = 0
      this.hooks.onStep(this.index, step, true)
      const entersLine = !step.event && step.line !== run.steps[this.index - 1].line
      if (entersLine && this.breakpoints.has(step.line)) {
        this.t = 1
        this.playing = false
        this.hooks.onPause()
      }
    }
    const to = run.steps[this.index]
    const from = run.steps[Math.max(0, this.index - 1)]
    const ended = this.finished && !this.playing
    return {
      from: from.state, to: to.state, event: to.event, t: this.t,
      mood: ended ? (run.verdict.ok ? 'joy' : 'broken') : 'calm', capture: this.capture,
    }
  }
}
