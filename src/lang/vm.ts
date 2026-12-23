import { at, NATIVES } from './builtins'
import { OP_NAMES, OPS, read16, type Chunk, type FnProto } from './bytecode'
import { arithmetic } from './compiler'
import { messages } from './messages'
import type { Note, Span } from './source'
import { Atom, equal, Fault, List, showValue, type Value } from './values'

/** Ce que la salle fournit au langage. Le compilateur et la VM ne connaissent rien du jeu. */
export interface Host {
  call(name: string, args: Value[]): Value
  /** Empreinte de l'état du monde, pour reconnaître une boucle infinie. */
  fingerprint(): string
}

export interface FrameView {
  name: string
  span: Span
  variables: { name: string; value: string; global?: boolean }[]
}

export type Outcome =
  | { kind: 'done' }
  | { kind: 'fault'; message: string; help?: string; span: Span }
  | { kind: 'infinite'; message: string; help?: string; span: Span; period: number }

interface Frame {
  fn: FnProto
  index: number
  ip: number
  slots: (Value | undefined)[]
}

export interface Limits {
  frames: number
  cycles: number
}
export const DEFAULT_LIMITS: Limits = { frames: 48, cycles: 60_000 }

const ARITHMETIC: Partial<Record<string, string>> = {
  ADD: '+', SUB: '-', MUL: '*', DIV: '/', MOD: '%', LT: '<', LE: '<=', GT: '>', GE: '>=',
}

const infinite = (period: number, span: Span, [message, help]: Note): Outcome => ({ kind: 'infinite', period, span, message, help })

/**
 * Machine à pile. Elle s'exécute entièrement d'un trait et signale chaque pas à `onStop`,
 * ce qui permet au débogueur de rejouer l'exécution dans les deux sens.
 */
export class VM {
  readonly stack: Value[] = []
  readonly frames: Frame[] = []
  readonly globals: (Value | undefined)[]
  cycles = 0
  private seen = new Map<string, number>()

  constructor(
    private chunk: Chunk,
    private host: Host,
    private onStop: (vm: VM, span: Span) => void = () => {},
    private limits: Limits = DEFAULT_LIMITS,
  ) {
    this.globals = new Array(chunk.globals.length)
    this.push(0, [])
  }

  run(): Outcome {
    for (;;) {
      const frame = this.frame
      const stop = frame.fn.stops.get(frame.ip)
      if (stop) this.onStop(this, stop)
      const at = frame.ip
      const span = () => frame.fn.spans.get(at)!
      try {
        const outcome = this.step(frame, span)
        if (outcome) return outcome
      } catch (error) {
        if (!(error instanceof Fault)) throw error
        return { kind: 'fault', message: error.message, help: error.help, span: span() }
      }
      if (++this.cycles > this.limits.cycles) {
        return infinite(0, span(), messages.faults.tooLong)
      }
    }
  }

  get frame(): Frame {
    return this.frames[this.frames.length - 1]
  }

  /** Photographie lisible de la pile d'appels, du programme vers la fonction en cours. */
  view(): FrameView[] {
    return this.frames.map(({ fn, ip, slots }, depth) => {
      const variables: FrameView['variables'] = []
      if (depth === 0) {
        this.globals.forEach((value, i) => {
          if (value !== undefined) variables.push({ name: this.chunk.globals[i], value: showValue(value), global: true })
        })
      }
      for (const local of fn.locals) {
        if (local.start < ip && ip < local.end && slots[local.slot] !== undefined) {
          variables.push({ name: local.name, value: showValue(slots[local.slot]) })
        } else if (local.start === 0 && ip === 0) {
          variables.push({ name: local.name, value: showValue(slots[local.slot]) })
        }
      }
      return { name: fn.name, span: fn.spans.get(ip)!, variables }
    })
  }

  private push(index: number, args: Value[]) {
    const fn = this.chunk.functions[index]
    const slots: (Value | undefined)[] = new Array(fn.slots)
    args.forEach((arg, i) => (slots[i] = arg))
    this.frames.push({ fn, index, ip: 0, slots })
  }

  private step(frame: Frame, span: () => Span): Outcome | null {
    const { stack } = this
    const { code } = frame.fn
    const op = OP_NAMES[code[frame.ip]]
    const a = OPS[op] > 0 ? read16(code, frame.ip + 1) : 0
    const b = OPS[op] > 1 ? read16(code, frame.ip + 3) : 0
    const next = frame.ip + 1 + OPS[op] * 2
    frame.ip = next

    switch (op) {
      case 'CONST': stack.push(this.chunk.constants[a]); return null
      case 'LIST': stack.push(new List(stack.splice(stack.length - a, a))); return null
      case 'POP': stack.pop(); return null
      case 'LOAD': stack.push(frame.slots[a]!); return null
      case 'STORE': frame.slots[a] = stack.pop()!; return null
      case 'LOADG': {
        const value = this.globals[a]
        if (value === undefined) {
          throw new Fault(messages.faults.unset(this.chunk.globals[a]))
        }
        stack.push(value)
        return null
      }
      case 'STOREG': this.globals[a] = stack.pop()!; return null
      case 'ADD': case 'SUB': case 'MUL': case 'DIV': case 'MOD':
      case 'LT': case 'LE': case 'GT': case 'GE': {
        const right = stack.pop() as number
        const left = stack.pop() as number
        const result = arithmetic(ARITHMETIC[op]!, left, right)
        if (result === undefined) throw new Fault(messages.faults.divisionByZero)
        if (typeof result === 'number' && !Number.isSafeInteger(result)) throw new Fault(messages.faults.numberOverflow)
        stack.push(result)
        return null
      }
      case 'NEG': stack.push(-(stack.pop() as number) || 0); return null
      case 'NOT': stack.push(!stack.pop()); return null
      case 'EQ': case 'NE': {
        const right = stack.pop()!
        const same = equal(stack.pop()!, right)
        stack.push(op === 'EQ' ? same : !same)
        return null
      }
      case 'INDEX': {
        const index = stack.pop()!
        const list = stack.pop() as List
        stack.push(list.items[at(list, index)])
        return null
      }
      case 'SETINDEX': {
        const value = stack.pop()!
        const index = stack.pop()!
        const list = stack.pop() as List
        list.items[at(list, index)] = value
        return null
      }
      case 'DUP2': stack.push(stack[stack.length - 2], stack[stack.length - 1]); return null
      case 'LEN': stack.push((stack.pop() as List).items.length); return null
      case 'INC': frame.slots[a] = (frame.slots[a] as number) + 1; return null
      case 'JUMP': frame.ip = next + a; return null
      case 'JUMPF': if (!stack.pop()) frame.ip = next + a; return null
      case 'ANDJ': if (stack[stack.length - 1]) stack.pop(); else frame.ip = next + a; return null
      case 'ORJ': if (stack[stack.length - 1]) frame.ip = next + a; else stack.pop(); return null
      case 'LOOP': frame.ip = next - a; return this.detectCycle(span())
      case 'CALL': {
        if (this.frames.length >= this.limits.frames) {
          throw new Fault(messages.faults.stackOverflow(this.chunk.functions[a].name))
        }
        this.push(a, stack.splice(stack.length - b, b))
        return null
      }
      case 'HOST': {
        const args = stack.splice(stack.length - b, b)
        const name = this.chunk.hosts[a]
        stack.push(name in NATIVES ? NATIVES[name as keyof typeof NATIVES].run(args) : this.host.call(name, args))
        return null
      }
      case 'RET': this.frames.pop(); return null
      case 'HALT': frame.ip = next - 1; return { kind: 'done' }
    }
  }

  /**
   * La VM et la salle sont déterministes : si un état complet (pile, variables, monde) se répète
   * à l'identique au même endroit, il se répétera toujours. C'est une preuve, pas un délai dépassé.
   */
  private detectCycle(span: Span): Outcome | null {
    const key = this.fingerprint()
    const previous = this.seen.get(key)
    if (previous !== undefined) {
      const period = this.cycles - previous
      return infinite(period, span, messages.faults.infinite(period))
    }
    this.seen.set(key, this.cycles)
    return null
  }

  private fingerprint(): string {
    // Deux variables qui partagent une liste ne sont pas dans le même état que deux copies égales.
    const ids = new Map<List, number>()
    const encode = (value: Value | undefined): string => {
      if (value instanceof List) {
        const known = ids.get(value)
        if (known !== undefined) return `@${known}`
        ids.set(value, ids.size)
        return `[${value.items.map(encode).join()}]`
      }
      if (value instanceof Atom) return `:${value.name}`
      return value === undefined ? '_' : JSON.stringify(value)
    }
    const frames = this.frames.map((f) => `${f.index}@${f.ip}(${f.slots.length ? Array.from(f.slots, encode).join() : ''})`)
    return `${frames.join('/')}|${this.stack.map(encode).join()}|${Array.from(this.globals, encode).join()}|${this.host.fingerprint()}`
  }
}
