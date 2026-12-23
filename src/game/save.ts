import { beats, qualityOf, type Capture } from './captures'
import { patchBetween } from './patch'
import { parOf, ROOMS, type Room, type RoomId } from './rooms'
import { compileRoom, runAll } from './runner'

/** Ce qui voyage d'un appareil à l'autre. Le son, la vitesse et la langue restent propres à chacun. */
export interface Progress {
  captures: Record<string, Capture>
  /** Programmes modifiés par le joueur. */
  sources: Record<string, string>
  openAll: boolean
}

/** Différences ligne à ligne : n garde n lignes, −n en saute n, un texte s'insère. */
type Delta = (number | string)[]
/** Une salle sur le fil : [retouches, instructions] de la capture, puis [empreinte, différences] du programme. */
type WireRoom = [capture: [number, number] | 0, program: [number, Delta] | 0]
type Wire = [openAll: 0 | 1, rooms: Record<string, WireRoom>]

/** Au-delà, un lien est refusé : quelques lettres bien choisies pourraient sinon se décompresser en gigaoctets. */
const MAX_BYTES = 200_000

export const programsOf = ({ sources }: Pick<Progress, 'sources'>): Room[] =>
  ROOMS.filter((room) => sources[room.id] !== undefined && sources[room.id] !== room.broken)

/** Si une mise à jour du jeu change un programme d'origine, les différences ne veulent plus rien dire. */
function fingerprint(text: string): number {
  let hash = 0
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) & 0xffff
  return hash
}

function diff(before: string, after: string): Delta {
  const a = before.split('\n')
  const b = after.split('\n')
  const width = b.length + 1
  // Nombre de lignes communes à la fin de `a` à partir de i et à la fin de `b` à partir de j.
  const common = new Uint32Array((a.length + 1) * width)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i * width + j] = a[i] === b[j]
        ? common[(i + 1) * width + j + 1] + 1
        : Math.max(common[(i + 1) * width + j], common[i * width + j + 1])
    }
  }
  const delta: Delta = []
  const count = (step: 1 | -1) => {
    const last = delta.at(-1)
    if (typeof last === 'number' && Math.sign(last) === step) delta[delta.length - 1] = last + step
    else delta.push(step)
  }
  let [i, j] = [0, 0]
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      count(1)
      i++
      j++
    } else if (i < a.length && (j === b.length || common[(i + 1) * width + j] >= common[i * width + j + 1])) {
      count(-1)
      i++
    } else delta.push(b[j++])
  }
  return delta
}

function apply(before: string, delta: Delta): string {
  const lines = before.split('\n')
  const out: string[] = []
  let at = 0
  for (const step of delta) {
    if (typeof step === 'string') out.push(step)
    else {
      if (step > 0) out.push(...lines.slice(at, at + step))
      at += Math.abs(step)
    }
  }
  return out.join('\n')
}

const through = (bytes: Uint8Array<ArrayBuffer>, ...steps: ReadableWritablePair[]) =>
  new Response(steps.reduce<ReadableStream>((stream, step) => stream.pipeThrough(step), new Blob([bytes]).stream()))

/** « deflate » porte une somme de contrôle : un lien coupé ou abîmé est reconnu, pas lu de travers. */
async function pack(progress: Progress): Promise<string | null> {
  const rooms: Wire[1] = {}
  const edited = new Set(programsOf(progress))
  for (const room of ROOMS) {
    const capture = progress.captures[room.id]
    if (!capture && !edited.has(room)) continue
    rooms[room.id] = [
      capture ? [capture.patch, capture.cycles] : 0,
      edited.has(room) ? [fingerprint(room.broken), diff(room.broken, progress.sources[room.id])] : 0,
    ]
  }
  const wire: Wire = [progress.openAll ? 1 : 0, rooms]
  const bytes = new TextEncoder().encode(JSON.stringify(wire))
  if (bytes.length > MAX_BYTES) return null
  const packed = new Uint8Array(await through(bytes, new CompressionStream('deflate')).arrayBuffer())
  return btoa(Array.from(packed, (byte) => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** Écrit une partie en `limit` caractères au plus, en laissant les programmes de côté s'ils n'y tiennent pas. */
export async function encode(progress: Progress, limit: number): Promise<{ code: string; complete: boolean }> {
  const code = await pack(progress)
  if (code !== null && code.length <= limit) return { code, complete: true }
  return { code: (await pack({ ...progress, sources: {} }))!, complete: false }
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0
const isDelta = (value: unknown): value is Delta =>
  Array.isArray(value) && value.every((step) => typeof step === 'string' || Number.isSafeInteger(step))

/** Lit une partie. Le code vient d'un lien, donc de n'importe qui : ce qui n'a pas la bonne forme est ignoré ou refusé. */
export async function decode(code: string): Promise<Progress> {
  const packed = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0))
  let size = 0
  const guard = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, out) {
      size += chunk.length
      if (size > MAX_BYTES) out.error(new RangeError('partie trop grosse'))
      else out.enqueue(chunk)
    },
  })
  const wire: unknown = JSON.parse(await through(packed, new DecompressionStream('deflate'), guard).text())
  if (!Array.isArray(wire) || typeof wire[1] !== 'object' || wire[1] === null) throw new TypeError('partie illisible')

  const progress: Progress = { captures: {}, sources: {}, openAll: wire[0] === 1 }
  for (const room of ROOMS) {
    const entry: unknown = wire[1][room.id]
    if (!Array.isArray(entry)) continue
    const [capture, program] = entry
    if (Array.isArray(capture) && isCount(capture[0]) && isCount(capture[1])) {
      const [patch, cycles] = capture
      progress.captures[room.id] = { patch, cycles, quality: qualityOf(patch, parOf(room)) }
    }
    if (Array.isArray(program) && program[0] === fingerprint(room.broken) && isDelta(program[1])) {
      progress.sources[room.id] = apply(room.broken, program[1])
    }
  }
  return progress
}

/** Retouches d'un programme qui répare la salle, l'infini s'il ne la répare pas. */
function weigh(room: Room, source: string): number {
  const compilation = compileRoom(room, source)
  if (!compilation.chunk || !runAll(room, compilation).every((run) => run.verdict.ok)) return Infinity
  return patchBetween(room.broken, source).size
}

export interface Merge {
  progress: Progress
  /** Faux quand la partie reçue n'apporte rien. */
  changed: boolean
  /** Salles où un programme du joueur cède la place à un meilleur. */
  replaced: RoomId[]
}

/** Ajoute une partie à une autre. Dans chaque salle, le meilleur résultat reste ; à égalité, celui du joueur. */
export function merge(mine: Progress, theirs: Progress): Merge {
  const captures = { ...mine.captures }
  const sources = { ...mine.sources }
  const replaced: RoomId[] = []
  let changed = theirs.openAll && !mine.openAll
  for (const { id } of ROOMS) {
    if (!theirs.captures[id] || !beats(theirs.captures[id], captures[id])) continue
    captures[id] = theirs.captures[id]
    changed = true
  }
  const edited = new Set(programsOf(mine))
  for (const room of programsOf(theirs)) {
    const [own, other] = [mine.sources[room.id], theirs.sources[room.id]]
    if (own === other) continue
    if (edited.has(room)) {
      if (weigh(room, other) >= weigh(room, own)) continue
      replaced.push(room.id)
    }
    sources[room.id] = other
    changed = true
  }
  return { progress: { captures, sources, openAll: mine.openAll || theirs.openAll }, changed, replaced }
}
