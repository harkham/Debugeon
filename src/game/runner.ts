import { t } from '../i18n'
import { build, type Compilation, type Library } from '../lang'
import { lineAt, type Note, type Span } from '../lang/source'
import { showValue } from '../lang/values'
import { VM, type FrameView, type Outcome } from '../lang/vm'
import type { Place } from './rooms'
import { DIRECTIONS, distance, parseLayout, SPELLS, World, type Layout, type WorldEvent, type WorldState } from './world'

/** Un pas du débogueur. Tout est figé : avancer ou reculer revient à changer d'indice. */
export interface Step {
  span: Span
  line: number
  frames: FrameView[]
  stack: string[]
  /** Fonction et position dans le bytecode. */
  fn: number
  ip: number
  cycles: number
  state: WorldState
  event: WorldEvent | null
}

export type Verdict =
  | { ok: true }
  | { ok: false; title: string; detail?: string; span?: Span }

export interface Run {
  layout: Layout
  steps: Step[]
  verdict: Verdict
  outcome: Outcome
  cycles: number
}

const MAX_STEPS = 4000

/** Ce que la salle ajoute au langage. */
export const libraryOf = (room: Place): Required<Library> => ({
  builtins: [...room.spells, 'say' as const].map((id) => SPELLS[id]),
  constants: room.spells.some((id) => id === 'turn' || id === 'wall') ? DIRECTIONS : [],
})

export const compileRoom = (room: Place, source: string): Compilation => build(source, libraryOf(room))

export function runVariant(room: Place, compilation: Compilation, index: number): Run {
  const { source } = compilation
  const chunk = compilation.chunk!
  const layout = parseLayout(room.variants[index])
  const steps: Step[] = []
  let vm: VM

  const record = (span: Span, event: WorldEvent | null) => {
    if (steps.length >= MAX_STEPS) return
    const { frame } = vm
    steps.push({
      span, line: lineAt(source, span.start), frames: vm.view(), stack: vm.stack.map((v) => showValue(v, true)),
      fn: frame.index, ip: frame.ip, cycles: vm.cycles, state: world.state, event,
    })
  }
  const world = new World(layout, (event) => record(steps.at(-1)!.span, event))
  vm = new VM(chunk, world, (_, span) => record(span, null))
  const outcome = vm.run()
  // Un programme vide n'exécute rien, mais le lecteur a toujours un pas à montrer.
  if (!steps.length) record({ start: 0, end: 0 }, null)
  if (outcome.kind !== 'done') steps.push({ ...steps.at(-1)!, span: outcome.span, line: lineAt(source, outcome.span.start), event: null })

  return { layout, steps, outcome, cycles: vm.cycles, verdict: judge(room, layout, world.state, outcome) }
}

export function runAll(room: Place, compilation: Compilation): Run[] {
  return room.variants.map((_, i) => runVariant(room, compilation, i))
}

function judge(room: Place, layout: Layout, state: WorldState, outcome: Outcome): Verdict {
  if (outcome.kind !== 'done') return { ok: false, title: outcome.message, detail: outcome.help, span: outcome.span }
  const problem = missing(room, layout, state)
  return problem ? { ok: false, title: problem[0], detail: problem[1] } : { ok: true }
}

/** Ce qui manque une fois le programme terminé, ou rien si la salle est réussie. */
function missing(room: Place, layout: Layout, state: WorldState): Note | null {
  const { stelae, chosen } = state
  if (room.goal === 'sorted') {
    const i = stelae.findIndex((s, k) => k > 0 && stelae[k - 1].value > s.value)
    return i === -1 ? null : t.verdicts.unsorted(showValue(stelae[i - 1].value), showValue(stelae[i].value))
  }
  if (room.goal === 'highest' || room.goal === 'target') {
    if (chosen === null) return t.verdicts.noChoice
    const wanted = room.goal === 'target' ? layout.variant.target! : Math.max(...stelae.map((s) => s.value))
    const found = stelae[chosen].value
    return found === wanted ? null : t.verdicts.wrongStone(chosen, showValue(found), showValue(wanted))
  }
  const at = (p: { x: number; y: number }) => p.y * layout.width + p.x
  const steps = distance(layout, at(state), at(layout.exit!))
  if (steps !== 0) return t.verdicts.notThere(steps)
  const left = state.crystals.filter(Boolean).length
  return left > 0 ? t.verdicts.crystalsLeft(left) : null
}
