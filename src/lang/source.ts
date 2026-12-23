/** Intervalle [start, end) dans le texte source, en unités UTF-16 (comme CodeMirror). */
export interface Span {
  start: number
  end: number
}

export const span = (start: number, end: number): Span => ({ start, end })
export const join = (a: Span, b: Span): Span => ({ start: a.start, end: b.end })

export interface Diagnostic {
  severity: 'error' | 'warning'
  /** Identifiant stable (E101…), utile aux tests et à la documentation. */
  code: string
  message: string
  span: Span
  /** Piste de résolution, affichée sous le message. */
  help?: string
}

/** Message destiné au joueur, suivi au besoin d'une piste de résolution. Le code y est entre accents graves. */
export type Note = readonly [message: string, help?: string]
export const note = (message: string, help?: string): Note => [message, help]
export const code = (text: string) => `\`${text}\``
/** Sépare la prose (rangs pairs) du code cité (rangs impairs). */
export const fragments = (text: string): string[] => text.split(/`(`|[^`]+)`/)

export function lineAt(source: string, offset: number): number {
  let line = 1
  for (let i = 0; i < offset && i < source.length; i++) if (source.charCodeAt(i) === 10) line++
  return line
}

/** Distance de Levenshtein bornée, pour les suggestions « vouliez-vous dire ». */
export function closest(name: string, candidates: Iterable<string>): string | undefined {
  let best: string | undefined
  let bestDistance = Math.max(1, Math.floor(name.length / 3)) + 1
  const a = fold(name)
  for (const candidate of candidates) {
    const d = levenshtein(a, fold(candidate))
    if (d < bestDistance) {
      best = candidate
      bestDistance = d
    }
  }
  return best
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function levenshtein(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]
}
