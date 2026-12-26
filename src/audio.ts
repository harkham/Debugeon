import type { WorldEvent } from './game/world'

/** Tous les sons sont synthétisés : aucun fichier audio à charger. */
const SCALES = [
  [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3],
  [185, 220, 246.9, 277.2, 329.6, 370, 440, 493.9],
  [174.6, 196, 220, 261.6, 293.7, 349.2, 392, 440],
  [146.8, 185, 220, 246.9, 293.7, 370, 440, 493.9],
  [164.8, 196, 207.7, 246.9, 293.7, 329.6, 392, 415.3],
]

let context: AudioContext | null = null
let master: GainNode | null = null
let echo: DelayNode | null = null
let muted = false
let scale = SCALES[0]

function wake(): AudioContext | null {
  if (muted) return null
  if (!context) {
    context = new AudioContext()
    master = context.createGain()
    master.gain.value = 0.5
    const limiter = context.createDynamicsCompressor()
    master.connect(limiter).connect(context.destination)
    echo = context.createDelay(1)
    echo.delayTime.value = 0.23
    const feedback = context.createGain()
    feedback.gain.value = 0.34
    const damping = context.createBiquadFilter()
    damping.type = 'lowpass'
    damping.frequency.value = 1700
    echo.connect(damping).connect(feedback).connect(echo)
    damping.connect(master)
  }
  if (context.state === 'suspended') void context.resume()
  return context
}

export function setMuted(value: boolean) {
  muted = value
  if (value && context) void context.suspend()
}
export const setScale = (floor: number) => (scale = SCALES[floor] ?? SCALES[0])

function note(frequency: number, { at = 0, length = 0.3, gain = 0.2, type = 'triangle' as OscillatorType, slide = 1, wet = 0.4 } = {}) {
  const ctx = wake()
  if (!ctx || !master || !echo) return
  const start = ctx.currentTime + at
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(frequency, start)
  osc.frequency.exponentialRampToValueAtTime(frequency * slide, start + length)
  const envelope = ctx.createGain()
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(gain, start + 0.008)
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length)
  const send = ctx.createGain()
  send.gain.value = wet
  osc.connect(envelope).connect(master)
  envelope.connect(send).connect(echo)
  osc.start(start)
  osc.stop(start + length + 0.02)
}

function thud(cutoff: number, gain: number, length = 0.09) {
  const ctx = wake()
  if (!ctx || !master) return
  const frames = Math.floor(ctx.sampleRate * length)
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 3
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = cutoff
  const volume = ctx.createGain()
  volume.gain.value = gain
  source.connect(filter).connect(volume).connect(master)
  source.start()
}

let foot = 0
export function playEvent(event: WorldEvent, value = 0) {
  const pitch = (rank: number) => scale[((rank % scale.length) + scale.length) % scale.length]
  switch (event.type) {
    case 'move': foot ^= 1; thud(foot ? 620 : 480, 0.5); return
    case 'turn': thud(900, 0.16, 0.06); return
    case 'bump': thud(260, 1.1, 0.16); note(92, { length: 0.16, gain: 0.25, slide: 0.7, type: 'sine' }); return
    case 'pick': note(pitch(4) * 2, { gain: 0.14 }); note(pitch(7) * 2, { at: 0.08, length: 0.5, gain: 0.12 }); return
    case 'miss': note(140, { length: 0.12, gain: 0.12 }); return
    case 'fall': note(420, { length: 0.8, slide: 0.18, gain: 0.18, type: 'sine' }); return
    case 'door': event.accepted ? (thud(200, 1, 0.5), note(pitch(2), { at: 0.2, length: 0.6 })) : note(98, { length: 0.35, gain: 0.25, type: 'sawtooth', slide: 0.9 }); return
    case 'mark': note(pitch(event.cell) * 2, { length: 0.16, gain: 0.07, type: 'sine' }); return
    case 'read': note(pitch(value + 9) * 1.5, { length: 0.16, gain: 0.09 }); return
    case 'swap': thud(340, 0.7, 0.18); note(pitch(value + 9), { at: 0.1, length: 0.2, gain: 0.08 }); return
    case 'choose': note(pitch(3), { length: 0.5 }); note(pitch(5), { at: 0.1, length: 0.6 }); return
    case 'say': note(pitch(5) * 2, { length: 0.09, gain: 0.06, type: 'square', wet: 0.1 })
  }
}

export function playWin() {
  ;[0, 2, 4, 7].forEach((rank, i) => note(scale[rank] * 2, { at: i * 0.11, length: 0.9, gain: 0.14 }))
  note(scale[0], { at: 0.44, length: 1.6, gain: 0.16 })
}
export function playFail() {
  note(scale[2], { length: 0.3, gain: 0.14, slide: 0.94 })
  note(scale[0] * 0.75, { at: 0.17, length: 0.55, gain: 0.16, slide: 0.9 })
}
export const playTap = () => thud(1400, 0.22, 0.04)
