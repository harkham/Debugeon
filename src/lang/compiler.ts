import type { Block, Expr, FunctionStmt, Program, Stmt } from './ast'
import { OP, type Chunk, type FnProto, type LocalInfo, type OpName } from './bytecode'
import type { CheckResult, Variable } from './checker'
import type { Span } from './source'
import type { Value } from './values'

const BINARY_OPS: Record<string, OpName> = {
  '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV', '%': 'MOD',
  '==': 'EQ', '!=': 'NE', '<': 'LT', '<=': 'LE', '>': 'GT', '>=': 'GE',
}

type Constants = ReadonlyMap<string, { value: Value }>

/** Traduit un programme vérifié (donc sans erreur) en bytecode. */
export function compile(program: Program, checked: CheckResult, constants: Constants): Chunk {
  const functions = [...checked.functions.keys()]
  const shared: Shared = {
    chunk: { functions: [], constants: [], globals: [], hosts: [] },
    globals: new Map(),
    functionIndex: new Map(functions.map((name, i) => [name, i + 1])),
    variables: checked.variables,
    constants,
  }
  const main = new FunctionCompiler(shared, 'main', [])
  main.statements(program.body)
  shared.chunk.functions[0] = main.finish('HALT', program.span)
  for (const info of checked.functions.values()) {
    const compiler = new FunctionCompiler(shared, info.name, info.node.params)
    compiler.statements(info.node.body.body)
    const end = info.node.body.span.end
    shared.chunk.functions[shared.functionIndex.get(info.name)!] = compiler.finish('RET', { start: end - 1, end })
  }
  return shared.chunk
}

interface Shared {
  chunk: Chunk
  globals: Map<Variable, number>
  functionIndex: Map<string, number>
  variables: Map<object, Variable>
  constants: Constants
}

interface Loop {
  breaks: number[]
  continues: number[]
}

class FunctionCompiler {
  private code: number[] = []
  private spans = new Map<number, Span>()
  private stops = new Map<number, Span>()
  private slots = new Map<Variable, number>()
  private locals: LocalInfo[] = []
  private nextSlot = 0
  private maxSlots = 0
  private loops: Loop[] = []

  constructor(private shared: Shared, private name: string, private params: FunctionStmt['params']) {
    for (const param of params) this.allocate(shared.variables.get(param)!)
  }

  finish(last: 'HALT' | 'RET', span: Span): FnProto {
    if (last === 'RET') {
      this.stop(span)
      this.constant(null, span)
    }
    this.emit(last, span)
    for (const local of this.locals) if (local.end === -1) local.end = this.code.length
    return {
      name: this.name, arity: this.params.length, slots: this.maxSlots, code: Uint8Array.from(this.code),
      spans: this.spans, stops: this.stops, locals: this.locals,
    }
  }

  statements(body: Stmt[]) {
    for (const s of body) this.statement(s)
  }

  // ── Émission ────────────────────────────────────────────────────────────

  private emit(op: OpName, span: Span, ...operands: number[]): number {
    const at = this.code.length
    this.spans.set(at, span)
    this.code.push(OP[op])
    for (const value of operands) this.code.push(value >> 8, value & 0xff)
    return at
  }

  /** Émet un saut en avant dont la cible sera connue plus tard. */
  private jump(op: 'JUMP' | 'JUMPF' | 'ANDJ' | 'ORJ', span: Span): number {
    return this.emit(op, span, 0)
  }

  private patch(at: number) {
    const distance = this.code.length - (at + 3)
    this.code[at + 1] = distance >> 8
    this.code[at + 2] = distance & 0xff
  }

  private loopTo(start: number, span: Span) {
    this.emit('LOOP', span, this.code.length + 3 - start)
  }

  private constant(value: Value, span: Span) {
    const pool = this.shared.chunk.constants
    let index = pool.indexOf(value)
    if (index === -1) index = pool.push(value) - 1
    this.emit('CONST', span, index)
  }

  private stop(span: Span) {
    this.stops.set(this.code.length, span)
  }

  // ── Variables ───────────────────────────────────────────────────────────

  private temporary(): number {
    const slot = this.nextSlot++
    this.maxSlots = Math.max(this.maxSlots, this.nextSlot)
    return slot
  }

  private allocate(variable: Variable): number {
    const slot = this.temporary()
    this.slots.set(variable, slot)
    this.locals.push({ name: variable.name, slot, start: this.code.length, end: -1 })
    return slot
  }

  /** Les cases d'un bloc sont recyclées à sa sortie. */
  private scoped(run: () => void) {
    const firstLocal = this.locals.length
    const firstSlot = this.nextSlot
    run()
    this.nextSlot = firstSlot
    for (let i = firstLocal; i < this.locals.length; i++) {
      if (this.locals[i].end === -1) this.locals[i].end = this.code.length
    }
  }

  private globalIndex(variable: Variable): number {
    let index = this.shared.globals.get(variable)
    if (index === undefined) {
      index = this.shared.chunk.globals.push(variable.name) - 1
      this.shared.globals.set(variable, index)
    }
    return index
  }

  private load(variable: Variable, span: Span) {
    if (variable.global) this.emit('LOADG', span, this.globalIndex(variable))
    else this.emit('LOAD', span, this.slots.get(variable)!)
  }

  private store(variable: Variable, span: Span) {
    if (variable.global) this.emit('STOREG', span, this.globalIndex(variable))
    else this.emit('STORE', span, this.slots.get(variable)!)
  }

  // ── Instructions ────────────────────────────────────────────────────────

  private block(block: Block) {
    this.scoped(() => this.statements(block.body))
  }

  private statement(s: Stmt) {
    switch (s.kind) {
      case 'function': return
      case 'let': {
        this.stop(s.span)
        this.expr(s.value)
        const variable = this.shared.variables.get(s)!
        if (!variable.global) this.allocate(variable)
        this.store(variable, s.span)
        return
      }
      case 'assign': {
        this.stop(s.span)
        const op = s.op === '=' ? null : s.op[0] === '+' ? 'ADD' : 'SUB'
        if (s.target.kind === 'name') {
          const variable = this.shared.variables.get(s.target)!
          if (op) this.load(variable, s.target.span)
          this.expr(s.value)
          if (op) this.emit(op, s.span)
          this.store(variable, s.span)
        } else {
          this.expr(s.target.target)
          this.expr(s.target.index)
          if (op) {
            this.emit('DUP2', s.target.span)
            this.emit('INDEX', s.target.span)
          }
          this.expr(s.value)
          if (op) this.emit(op, s.span)
          this.emit('SETINDEX', s.target.span)
        }
        return
      }
      case 'if': {
        this.stop(s.test.span)
        this.expr(s.test)
        const skip = this.jump('JUMPF', s.test.span)
        this.block(s.then)
        if (!s.otherwise) return this.patch(skip)
        const end = this.jump('JUMP', s.test.span)
        this.patch(skip)
        this.block(s.otherwise)
        this.patch(end)
        return
      }
      case 'while': {
        const start = this.code.length
        this.stop(s.test.span)
        this.expr(s.test)
        const exit = this.jump('JUMPF', s.test.span)
        this.loopBody(s.body, (loop) => loop.continues.forEach((at) => this.patch(at)))
        this.loopTo(start, s.test.span)
        this.patch(exit)
        this.endLoop()
        return
      }
      case 'range':
        return this.scoped(() => {
          const header = { start: s.nameSpan.start, end: s.to.span.end }
          // Compteur caché : modifier i dans le corps ne dérègle pas la boucle.
          const cursor = this.temporary()
          const limit = this.temporary()
          this.stop(header)
          this.expr(s.from)
          this.emit('STORE', header, cursor)
          this.expr(s.to)
          this.emit('STORE', header, limit)
          this.counted(s, header, cursor, () => this.emit('LOAD', header, limit), () => this.emit('LOAD', header, cursor))
        })
      case 'each':
        return this.scoped(() => {
          const header = { start: s.nameSpan.start, end: s.list.span.end }
          const list = this.temporary()
          const cursor = this.temporary()
          this.stop(header)
          this.expr(s.list)
          this.emit('STORE', header, list)
          this.constant(0, header)
          this.emit('STORE', header, cursor)
          this.counted(s, header, cursor, () => {
            this.emit('LOAD', header, list)
            this.emit('LEN', header)
          }, () => {
            this.emit('LOAD', header, list)
            this.emit('LOAD', header, cursor)
            this.emit('INDEX', header)
          })
        })
      case 'return':
        this.stop(s.span)
        if (s.value) this.expr(s.value)
        else this.constant(null, s.span)
        this.emit('RET', s.span)
        return
      case 'break':
        this.stop(s.span)
        this.loops.at(-1)!.breaks.push(this.jump('JUMP', s.span))
        return
      case 'continue':
        this.stop(s.span)
        this.loops.at(-1)!.continues.push(this.jump('JUMP', s.span))
        return
      case 'expr':
        this.stop(s.span)
        this.expr(s.expr)
        this.emit('POP', s.span)
    }
  }

  /** Squelette commun aux deux formes de for : curseur < limite, lire l'élément, corps, curseur + 1. */
  private counted(s: Extract<Stmt, { kind: 'range' | 'each' }>, header: Span, cursor: number, limit: () => void, item: () => void) {
    const start = this.code.length
    this.emit('LOAD', header, cursor)
    limit()
    this.emit('LT', header)
    const exit = this.jump('JUMPF', header)
    this.scoped(() => {
      item()
      const variable = this.shared.variables.get(s)!
      this.allocate(variable)
      this.store(variable, s.nameSpan)
      this.loopBody(s.body, (loop) => {
        loop.continues.forEach((at) => this.patch(at))
        this.stop(header)
        this.emit('INC', header, cursor)
      })
    })
    this.loopTo(start, header)
    this.patch(exit)
    this.endLoop()
  }

  private loopBody(body: Block, beforeRepeat: (loop: Loop) => void) {
    const loop: Loop = { breaks: [], continues: [] }
    this.loops.push(loop)
    this.block(body)
    beforeRepeat(loop)
  }

  private endLoop() {
    this.loops.pop()!.breaks.forEach((at) => this.patch(at))
  }

  // ── Expressions ─────────────────────────────────────────────────────────

  private expr(e: Expr): void {
    const known = fold(e)
    if (known !== undefined) return this.constant(known, e.span)
    switch (e.kind) {
      case 'name': {
        const variable = this.shared.variables.get(e)
        if (variable) this.load(variable, e.span)
        else this.constant(this.shared.constants.get(e.name)!.value, e.span)
        return
      }
      case 'list':
        e.items.forEach((item) => this.expr(item))
        this.emit('LIST', e.span, e.items.length)
        return
      case 'unary':
        this.expr(e.operand)
        this.emit(e.op === '-' ? 'NEG' : 'NOT', e.span)
        return
      case 'binary':
        this.expr(e.left)
        this.expr(e.right)
        this.emit(BINARY_OPS[e.op], e.span)
        return
      case 'logical': {
        this.expr(e.left)
        const shortcut = this.jump(e.op === 'and' ? 'ANDJ' : 'ORJ', e.span)
        this.expr(e.right)
        this.patch(shortcut)
        return
      }
      case 'index':
        this.expr(e.target)
        this.expr(e.index)
        this.emit('INDEX', e.span)
        return
      case 'call': {
        e.args.forEach((arg) => this.expr(arg))
        const user = this.shared.functionIndex.get(e.callee)
        if (user !== undefined) {
          this.emit('CALL', e.span, user, e.args.length)
        } else {
          const { hosts } = this.shared.chunk
          let index = hosts.indexOf(e.callee)
          if (index === -1) index = hosts.push(e.callee) - 1
          this.emit('HOST', e.span, index, e.args.length)
        }
        return
      }
    }
    throw new Error(`expression non compilée : ${e.kind}`)
  }
}

/** Pliage de constantes : ce qui est calculable à la compilation ne coûte rien à l'exécution. */
export function fold(e: Expr): number | boolean | string | undefined {
  switch (e.kind) {
    case 'number': case 'bool': case 'text': return e.value
    case 'unary': {
      const v = fold(e.operand)
      if (v === undefined) return undefined
      return e.op === '-' ? -(v as number) || 0 : !v
    }
    case 'binary': {
      const a = fold(e.left)
      const b = a === undefined ? undefined : fold(e.right)
      if (a === undefined || b === undefined) return undefined
      if (e.op === '==') return a === b
      if (e.op === '!=') return a !== b
      return arithmetic(e.op, a as number, b as number)
    }
    default: return undefined
  }
}

/** Sémantique des nombres, partagée avec la VM. Renvoie undefined pour une division par zéro. */
export function arithmetic(op: string, a: number, b: number): number | boolean | undefined {
  switch (op) {
    case '+': return a + b
    case '-': return a - b
    case '*': return a * b || 0
    case '/': return b === 0 ? undefined : Math.floor(a / b)
    case '%': return b === 0 ? undefined : (((a % b) + b) % b) || 0
    case '<': return a < b
    case '<=': return a <= b
    case '>': return a > b
    case '>=': return a >= b
  }
}
