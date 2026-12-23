import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three'

/** Générateur pseudo-aléatoire déterministe (mulberry32) : une salle a toujours le même visage. */
export function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const easeOut = (t: number) => 1 - (1 - t) ** 3
export const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2
export const bell = (t: number) => Math.sin(Math.PI * clamp01(t))
/** Lissage exponentiel indépendant du nombre d'images par seconde. */
export const damp = (from: number, to: number, rate: number, dt: number) => lerp(from, to, 1 - Math.exp(-rate * dt))

const labels = new Map<string, CanvasTexture>()

/** Nombre gravé, en blanc sur fond transparent ; la couleur vient du matériau. */
export function labelTexture(text: string): CanvasTexture {
  let texture = labels.get(text)
  if (texture) return texture
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `700 ${text.length > 1 ? 170 : 215}px "Grenze Gotisch Variable", serif`
  g.fillText(text, size / 2, size / 2 + 8)
  texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.minFilter = LinearFilter
  texture.anisotropy = 8
  labels.set(text, texture)
  return texture
}

let glow: CanvasTexture | null = null
export function glowTexture(): CanvasTexture {
  if (glow) return glow
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const g = canvas.getContext('2d')!
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gradient
  g.fillRect(0, 0, 128, 128)
  glow = new CanvasTexture(canvas)
  return glow
}
