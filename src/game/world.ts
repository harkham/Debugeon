import { t, type Texts } from '../i18n'
import type { Builtin } from '../lang/builtins'
import { BOOL, DIRECTION, listOf, NOTHING, NUMBER, type Type } from '../lang/types'
import { Atom, Fault, List, showValue, type Value } from '../lang/values'
import type { Host } from '../lang/vm'

/**
 * Plan d'une salle, une chaîne par rangée :
 *   .  sol            #  mur          o  pilier (bloque)     (espace)  vide
 *   *  cristal        E  sortie       X  sortie + cristal    D  porte
 *   > v < ^  départ du golem, tourné dans ce sens      @  départ et sortie, vers la droite
 *   1-9  dalle à péage
 */
export interface Variant {
  map: string[]
  /** Nombre gravé sur la porte. */
  door?: number
  /** Huile disponible dans la lanterne ; absente, elle est inépuisable. */
  oil?: number
  stelae?: number[]
  /** Stèles voilées : nombre de lectures permises. */
  reads?: number
  target?: number
}

export type CellKind = 'floor' | 'wall' | 'pillar' | 'void' | 'door'

export interface Cell {
  kind: CellKind
  crystal: boolean
  exit: boolean
  /** Péage affiché, 0 s'il n'y en a pas. */
  toll: number
}

export interface Layout {
  width: number
  height: number
  cells: Cell[]
  start: { x: number; y: number; dir: number }
  exit: { x: number; y: number } | null
  variant: Variant
}

export interface WorldState {
  x: number
  y: number
  /** Quarts de tour cumulés : 0 est, 1 sud… Non borné pour que l'animation tourne du bon côté. */
  dir: number
  fallen: boolean
  crystals: boolean[]
  picked: number
  doorOpen: boolean
  /** Cases marquées, dans l'ordre. */
  marks: number[]
  oil: number
  stelae: { id: number; value: number }[]
  revealed: boolean[]
  readsLeft: number
  chosen: number | null
  /** Stèle devant laquelle se tient le golem. Purement visuel. */
  focus: number | null
}

export type WorldEvent =
  | { type: 'move' | 'bump' | 'turn' | 'pick' | 'miss' | 'fall' }
  | { type: 'door'; accepted: boolean }
  | { type: 'mark'; cell: number }
  | { type: 'read'; index: number }
  | { type: 'swap'; a: number; b: number }
  | { type: 'choose'; index: number }
  | { type: 'say'; text: string }

export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const
const mod4 = (n: number) => ((n % 4) + 4) % 4

export function parseLayout(variant: Variant): Layout {
  const { map } = variant
  const width = Math.max(...map.map((row) => row.length))
  const cells: Cell[] = []
  let start = { x: 0, y: 0, dir: 0 }
  let exit: Layout['exit'] = null
  map.forEach((row, y) => {
    for (let x = 0; x < width; x++) {
      const c = row[x] ?? ' '
      const kind: CellKind = c === '#' ? 'wall' : c === 'o' ? 'pillar' : c === ' ' ? 'void' : c === 'D' ? 'door' : 'floor'
      if ('>v<^@'.includes(c)) start = { x, y, dir: Math.max(0, '>v<^'.indexOf(c)) }
      if ('EX@'.includes(c)) exit = { x, y }
      cells.push({ kind, crystal: c === '*' || c === 'X', exit: 'EX@'.includes(c), toll: /[1-9]/.test(c) ? Number(c) : 0 })
    }
  })
  return { width, height: map.length, cells, start, exit, variant }
}

export function initialState(layout: Layout): WorldState {
  const { variant, start, cells } = layout
  return {
    ...start,
    fallen: false,
    crystals: cells.map((c) => c.crystal),
    picked: 0,
    doorOpen: false,
    marks: [],
    oil: variant.oil ?? Infinity,
    stelae: (variant.stelae ?? []).map((value, id) => ({ id, value })),
    revealed: (variant.stelae ?? []).map(() => variant.reads === undefined),
    readsLeft: variant.reads ?? Infinity,
    chosen: null,
    focus: null,
  }
}

/** Nombre minimal de pas entre deux cases (parcours en largeur), ou -1. */
export function distance(layout: Layout, from: number, to: number): number {
  const seen = new Map([[from, 0]])
  const queue = [from]
  for (const cell of queue) {
    if (cell === to) return seen.get(cell)!
    for (const next of neighbours(layout, cell, true)) {
      if (seen.has(next)) continue
      seen.set(next, seen.get(cell)! + 1)
      queue.push(next)
    }
  }
  return -1
}

function neighbours(layout: Layout, cell: number, throughDoors: boolean): number[] {
  const x = cell % layout.width
  const y = Math.floor(cell / layout.width)
  const out: number[] = []
  for (const [dx, dy] of DIRS) {
    const [nx, ny] = [x + dx, y + dy]
    if (nx < 0 || ny < 0 || nx >= layout.width || ny >= layout.height) continue
    const index = ny * layout.width + nx
    const { kind } = layout.cells[index]
    if (kind === 'floor' || (kind === 'door' && throughDoors)) out.push(index)
  }
  return out
}

export type SpellId = keyof Texts['spells']

/** Arguments montrés dans l'aide, leurs types, puis le type du résultat. */
const SIGNATURES: Record<SpellId, [args: string, params: Type[], result: Type]> = {
  forward: ['', [], NOTHING],
  turn: ['left', [DIRECTION], NOTHING],
  wall: ['ahead', [DIRECTION], BOOL],
  arrived: ['', [], BOOL],
  crystal: ['', [], BOOL],
  grab: ['', [], NOTHING],
  open: ['number', [NUMBER], NOTHING],
  count: ['', [], NUMBER],
  read: ['index', [NUMBER], NUMBER],
  swap: ['a, b', [NUMBER, NUMBER], NOTHING],
  choose: ['index', [NUMBER], NOTHING],
  target: ['', [], NUMBER],
  start: ['', [], NUMBER],
  goal: ['', [], NUMBER],
  tiles: ['', [], NUMBER],
  width: ['', [], NUMBER],
  cost: ['tile', [NUMBER], NUMBER],
  neighbors: ['tile', [NUMBER], listOf(NUMBER)],
  mark: ['tile', [NUMBER], NOTHING],
  go: ['tile', [NUMBER], NOTHING],
  say: ['value', [], NOTHING],
}

/** Tous les sorts existants. Chaque salle n'en ouvre que quelques-uns. */
export const SPELLS = Object.fromEntries(Object.entries(SIGNATURES).map(([name, [args, params, result]]): [string, Builtin] => [
  name, { name, usage: `${name}(${args})`, signature: () => ({ params, result }), variadic: name === 'say' },
])) as Record<SpellId, Builtin>

/** Quarts de tour vers chaque direction. */
const TURNS: Record<string, number> = { ahead: 0, right: 1, back: 2, left: -1 }
export const DIRECTIONS = Object.keys(TURNS).map((name) => ({ name, type: DIRECTION, value: new Atom(name) as Value }))

/** La salle vue par la VM : chaque sort produit un nouvel état et l'événement qui y mène. */
export class World implements Host {
  state: WorldState

  constructor(readonly layout: Layout, private onEvent: (event: WorldEvent, state: WorldState) => void = () => {}) {
    this.state = initialState(layout)
  }

  fingerprint(): string {
    const s = this.state
    return [
      s.x, s.y, mod4(s.dir), +s.doorOpen, s.crystals.map(Number).join(''), s.marks.join('.'), s.oil,
      s.stelae.map((e) => e.id).join('.'), s.readsLeft, s.chosen,
    ].join(',')
  }

  private commit(event: WorldEvent, change: Partial<WorldState> = {}) {
    this.state = { ...this.state, ...change }
    this.onEvent(event, this.state)
  }

  private get cell() {
    return this.state.y * this.layout.width + this.state.x
  }

  private kindAt(x: number, y: number): CellKind {
    const { width, height, cells } = this.layout
    if (x < 0 || y < 0 || x >= width || y >= height) return 'wall'
    const { kind } = cells[y * width + x]
    return kind === 'door' && this.state.doorOpen ? 'floor' : kind
  }

  private ahead(turn = 0) {
    const [dx, dy] = DIRS[mod4(this.state.dir + turn)]
    const [x, y] = [this.state.x + dx, this.state.y + dy]
    return { x, y, kind: this.kindAt(x, y) }
  }

  private stela(index: Value): number {
    const i = index as number
    const n = this.state.stelae.length
    if (i >= 0 && i < n) return i
    throw new Fault(t.faults.noStone(showValue(i), n))
  }

  private cellIndex(value: Value): number {
    const i = value as number
    const n = this.layout.cells.length
    if (i >= 0 && i < n) return i
    throw new Fault(t.faults.noTile(showValue(i), n))
  }

  private walk(x: number, y: number, dir: number) {
    const cost = this.layout.cells[y * this.layout.width + x].toll || (this.hasTolls ? 0 : 1)
    if (cost > this.state.oil) throw new Fault(t.faults.noOil)
    this.commit({ type: 'move' }, { x, y, dir, oil: this.state.oil - cost })
  }

  private get hasTolls() {
    return this.layout.cells.some((c) => c.toll > 0)
  }

  call(name: string, args: Value[]): Value {
    const s = this.state
    switch (name) {
      case 'say':
        this.commit({ type: 'say', text: args.map((a) => showValue(a)).join('  ') })
        return null
      case 'forward': {
        const { x, y, kind } = this.ahead()
        if (kind === 'void') {
          this.commit({ type: 'fall' }, { x, y, fallen: true })
          throw new Fault(t.faults.fell)
        }
        if (kind === 'floor') this.walk(x, y, s.dir)
        else this.commit({ type: 'bump' })
        return null
      }
      case 'turn': {
        const turn = TURNS[(args[0] as Atom).name]
        if (turn !== 0) this.commit({ type: 'turn' }, { dir: s.dir + turn })
        return null
      }
      case 'wall': {
        const { kind } = this.ahead(TURNS[(args[0] as Atom).name])
        return kind !== 'floor' && kind !== 'void'
      }
      case 'arrived': return this.layout.cells[this.cell].exit
      case 'crystal': return s.crystals[this.cell]
      case 'grab':
        if (s.crystals[this.cell]) {
          this.commit({ type: 'pick' }, { crystals: s.crystals.with(this.cell, false), picked: s.picked + 1 })
        } else this.commit({ type: 'miss' })
        return null
      case 'open': {
        if (this.ahead().kind !== 'door') throw new Fault(t.faults.noDoor)
        const accepted = args[0] === this.layout.variant.door
        this.commit({ type: 'door', accepted }, { doorOpen: accepted })
        if (!accepted) throw new Fault(t.faults.wrongDoor(showValue(args[0]), this.layout.variant.door!))
        return null
      }
      case 'count': return s.stelae.length
      case 'read': {
        const i = this.stela(args[0])
        if (s.readsLeft <= 0) throw new Fault(t.faults.noReads(this.layout.variant.reads!))
        this.commit({ type: 'read', index: i }, { focus: i, revealed: s.revealed.with(i, true), readsLeft: s.readsLeft - 1 })
        return s.stelae[i].value
      }
      case 'swap': {
        const [a, b] = [this.stela(args[0]), this.stela(args[1])]
        this.commit({ type: 'swap', a, b }, {
          focus: a,
          stelae: s.stelae.with(a, s.stelae[b]).with(b, s.stelae[a]),
          revealed: s.revealed.with(a, s.revealed[b]).with(b, s.revealed[a]),
        })
        return null
      }
      case 'choose': {
        const i = this.stela(args[0])
        this.commit({ type: 'choose', index: i }, { chosen: i, focus: i, revealed: s.revealed.with(i, true) })
        return null
      }
      case 'target': return this.layout.variant.target ?? 0
      case 'start': return this.layout.start.y * this.layout.width + this.layout.start.x
      case 'goal': return this.layout.exit!.y * this.layout.width + this.layout.exit!.x
      case 'tiles': return this.layout.cells.length
      case 'width': return this.layout.width
      case 'cost': return this.layout.cells[this.cellIndex(args[0])].toll
      case 'neighbors': return new List(neighbours(this.layout, this.cellIndex(args[0]), s.doorOpen))
      case 'mark': {
        const cell = this.cellIndex(args[0])
        this.commit({ type: 'mark', cell }, { marks: s.marks.includes(cell) ? s.marks : [...s.marks, cell] })
        return null
      }
      case 'go': {
        const cell = this.cellIndex(args[0])
        if (!neighbours(this.layout, this.cell, s.doorOpen).includes(cell)) throw new Fault(t.faults.tooFar(this.cell, cell))
        const [x, y] = [cell % this.layout.width, Math.floor(cell / this.layout.width)]
        const heading = DIRS.findIndex(([dx, dy]) => s.x + dx === x && s.y + dy === y)
        // Le plus petit angle depuis l'orientation actuelle.
        const delta = mod4(heading - s.dir + 1) - 1
        this.walk(x, y, s.dir + delta)
        return null
      }
    }
    throw new Error(`sort inconnu : ${name}`)
  }
}
