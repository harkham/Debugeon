import type { Quality } from './species'

/** Le meilleur résultat obtenu dans une salle. */
export interface Capture {
  patch: number
  cycles: number
  quality: Quality
}

export function qualityOf(patch: number, par: number): Quality {
  if (patch <= par) return 'intact'
  return patch <= par * 2 + 3 ? 'chipped' : 'damaged'
}

const RANK: Record<Quality, number> = { damaged: 0, chipped: 1, intact: 2 }

/** Vrai si `capture` mérite de remplacer `previous`. */
export const beats = (capture: Capture, previous: Capture | undefined): boolean =>
  !previous || RANK[capture.quality] > RANK[previous.quality]
  || (capture.quality === previous.quality && capture.patch < previous.patch)
