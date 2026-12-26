import { Color } from 'three'

/** Une ambiance par étage. La lumière, la pierre et l'interface en découlent. */
export interface Palette {
  skyTop: string
  skyBottom: string
  floor: string
  floorAlt: string
  wall: string
  cap: string
  /** Fût des piliers, de la couleur du sol sauf avis contraire. */
  shaft?: string
  leaf: string
  leafAlt: string
  /** Lueur des feuilles, dans les étages sans soleil. */
  leafGlow?: number
  crystal: string
  sun: string
  sunPower: number
  ambient: string
  ambientPower: number
  lantern: string
  /** Force de la lanterne de Pavé : inutile en plein soleil, précieuse la nuit. */
  lanternPower: number
}

export const PALETTES: Palette[] = [
  {
    skyTop: '#337a70', skyBottom: '#0d3540', floor: '#c9dcb9', floorAlt: '#a8c8a8', wall: '#5e9a8c', cap: '#dcebc8',
    leaf: '#3c8a54', leafAlt: '#7fb34f', crystal: '#ffcf4d', sun: '#fff1cc', sunPower: 3.1, ambient: '#8fd6cf', ambientPower: 1.7, lantern: '#ffb547', lanternPower: 2.6,
  },
  {
    skyTop: '#f0a08f', skyBottom: '#7a2f5e', floor: '#f7d8c4', floorAlt: '#eebfae', wall: '#cf7479', cap: '#ffe7d3',
    leaf: '#e8577f', leafAlt: '#ff9aa8', crystal: '#3fd4d2', sun: '#ffe6c4', sunPower: 3.0, ambient: '#f3a6c0', ambientPower: 1.7, lantern: '#ffa04a', lanternPower: 1.5,
  },
  {
    skyTop: '#f6bd62', skyBottom: '#9a3d2c', floor: '#fae0a6', floorAlt: '#f2c986', wall: '#d98545', cap: '#fff0c2',
    leaf: '#7f9440', leafAlt: '#b5a83e', crystal: '#27b3cc', sun: '#fff0c8', sunPower: 3.3, ambient: '#ffb98a', ambientPower: 1.6, lantern: '#ff9a3c', lanternPower: 0.8,
  },
  {
    skyTop: '#7fb9de', skyBottom: '#1f4a7a', floor: '#e6f3fb', floorAlt: '#c6dff0', wall: '#6496c2', cap: '#f7fcff',
    leaf: '#2f8f8a', leafAlt: '#8fd6c4', crystal: '#ff8a5c', sun: '#ffffff', sunPower: 2.7, ambient: '#9ccbf0', ambientPower: 1.7, lantern: '#ffb04a', lanternPower: 1.8,
  },
  {
    skyTop: '#4a45a6', skyBottom: '#100c30', floor: '#a7a2e2', floorAlt: '#8a84d0', wall: '#554cab', cap: '#c8c3ff',
    leaf: '#2fb8a8', leafAlt: '#6ff2d4', leafGlow: 0.35, crystal: '#ff77c4', sun: '#cfd0ff', sunPower: 2.2, ambient: '#6a63d8', ambientPower: 2.1, lantern: '#ffb45e', lanternPower: 4.6,
  },
]

/** Le petit matin, à la sortie du donjon. */
export const SURFACE: Palette = {
  skyTop: '#8fcdf0', skyBottom: '#ffdcb4', floor: '#bfe08f', floorAlt: '#a9d27c', wall: '#d3bf97', cap: '#fff3d6', shaft: '#f1e2c0',
  leaf: '#4da35a', leafAlt: '#a3d65c', crystal: '#ff7f6b', sun: '#fff0c8', sunPower: 3.3, ambient: '#bfe4ff', ambientPower: 1.6, lantern: '#ffb547', lanternPower: 0.6,
}
/** La surface est l'étage -1. */
export const paletteOf = (floor: number): Palette => PALETTES[floor] ?? SURFACE

const COLOR_KEYS = ['skyTop', 'skyBottom', 'sun', 'ambient', 'lantern'] as const
export type Ambience = Record<(typeof COLOR_KEYS)[number], Color> & { sunPower: number; ambientPower: number; lanternPower: number }

/** Mélange deux étages voisins pour une profondeur fractionnaire (la caméra descend entre les deux). */
export function ambienceAt(depth: number, out: Ambience): Ambience {
  const clamped = Math.min(PALETTES.length - 1, Math.max(-1, depth))
  const a = paletteOf(Math.floor(clamped))
  const b = paletteOf(Math.ceil(clamped))
  const t = clamped - Math.floor(clamped)
  for (const key of COLOR_KEYS) out[key].set(a[key]).lerp(scratch.set(b[key]), t)
  out.sunPower = a.sunPower + (b.sunPower - a.sunPower) * t
  out.ambientPower = a.ambientPower + (b.ambientPower - a.ambientPower) * t
  out.lanternPower = a.lanternPower + (b.lanternPower - a.lanternPower) * t
  return out
}
const scratch = new Color()

export const newAmbience = (): Ambience => ({
  skyTop: new Color(), skyBottom: new Color(), sun: new Color(), ambient: new Color(), lantern: new Color(), sunPower: 1, ambientPower: 1, lanternPower: 1,
})
