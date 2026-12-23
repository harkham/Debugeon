import type { RoomId } from './rooms'

export type Quality = 'intact' | 'chipped' | 'damaged'

/** Ce qui ne se traduit pas : le nom latin et les teintes de la carapace, en 3D comme sur la planche. */
export interface Species {
  latin: string
  color: string
  sheen: string
  deep: string
}

export const SPECIES: Record<RoomId, Species> = {
  fencepost: { latin: 'Scarabaeus palisadis', color: '#1f9d78', sheen: '#9be36a', deep: '#0b4a56' },
  inverted: { latin: 'Pyrrhocoris inversus', color: '#d9412f', sheen: '#ffb14a', deep: '#5a1326' },
  misplaced: { latin: 'Geotrupes erraticus', color: '#4c5fd0', sheen: '#7fe0ff', deep: '#1a1b57' },
  endless: { latin: 'Iulus perpetuus', color: '#a8456e', sheen: '#ffb08a', deep: '#3f1238' },
  shadowed: { latin: 'Bacillus homonymus', color: '#7f9b3c', sheen: '#e3e27a', deep: '#33441f' },
  greedy: { latin: 'Mantis avara', color: '#58b368', sheen: '#e9f58f', deep: '#1d5245' },
  zero: { latin: 'Curculio nihil', color: '#c98a2b', sheen: '#ffe08a', deep: '#5c2f17' },
  overflow: { latin: 'Formica excedens', color: '#8f2f24', sheen: '#ff9460', deep: '#33100f' },
  bisect: { latin: 'Cerambyx bisectus', color: '#1c7f95', sheen: '#8ff0e0', deep: '#0d2f52' },
  abyss: { latin: 'Lampyris abyssus', color: '#3a2f6b', sheen: '#b8ff6a', deep: '#130f33' },
  detour: { latin: 'Noctua confusa', color: '#7a5bd0', sheen: '#ffb0e0', deep: '#2a1a5e' },
  queen: { latin: 'Regina errorum', color: '#d6a12c', sheen: '#fff0a0', deep: '#6b1d4e' },
}
