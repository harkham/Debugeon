import { messages } from './messages'
import type { Span } from './source'
import { showValue, type Value } from './values'

/**
 * Jeu d'instructions de la machine à pile.
 * Encodage : 1 octet d'opcode, puis 0 à 2 opérandes u16 gros-boutistes.
 */
export const OPS = {
  CONST: 1, LIST: 1, POP: 0,
  LOAD: 1, STORE: 1, LOADG: 1, STOREG: 1,
  ADD: 0, SUB: 0, MUL: 0, DIV: 0, MOD: 0, NEG: 0, NOT: 0,
  EQ: 0, NE: 0, LT: 0, LE: 0, GT: 0, GE: 0,
  INDEX: 0, SETINDEX: 0, DUP2: 0, LEN: 0, INC: 1,
  JUMP: 1, JUMPF: 1, ANDJ: 1, ORJ: 1, LOOP: 1,
  CALL: 2, HOST: 2, RET: 0, HALT: 0,
} as const
export type OpName = keyof typeof OPS

export const OP_NAMES = Object.keys(OPS) as OpName[]
export const OP = Object.fromEntries(OP_NAMES.map((name, i) => [name, i])) as Record<OpName, number>

/** Portée d'une variable locale, pour que le débogueur retrouve les noms à partir des cases mémoire. */
export interface LocalInfo {
  name: string
  slot: number
  start: number
  end: number
}

export interface FnProto {
  name: string
  arity: number
  /** Nombre de cases locales, paramètres compris. */
  slots: number
  code: Uint8Array
  /** Position de l'instruction → fragment de source qui l'a produite. */
  spans: Map<number, Span>
  /** Positions où commence une instruction du source : les pas du débogueur. */
  stops: Map<number, Span>
  locals: LocalInfo[]
}

export interface Chunk {
  functions: FnProto[]
  constants: Value[]
  globals: string[]
  /** Fonctions fournies par le langage ou par la salle. */
  hosts: string[]
}

export interface Instruction {
  offset: number
  op: OpName
  operands: number[]
  /** Opérande en clair : nom de variable, valeur, cible de saut. */
  note: string
  span: Span
}

export const read16 = (code: Uint8Array, at: number) => (code[at] << 8) | code[at + 1]

export function disassemble(chunk: Chunk, fn: FnProto): Instruction[] {
  const out: Instruction[] = []
  let ip = 0
  while (ip < fn.code.length) {
    const op = OP_NAMES[fn.code[ip]]
    const operands = Array.from({ length: OPS[op] }, (_, i) => read16(fn.code, ip + 1 + i * 2))
    const next = ip + 1 + operands.length * 2
    out.push({ offset: ip, op, operands, note: note(chunk, fn, op, operands, next), span: fn.spans.get(ip)! })
    ip = next
  }
  return out
}

function note(chunk: Chunk, fn: FnProto, op: OpName, [a, b]: number[], next: number): string {
  const words = messages.bytecode
  switch (op) {
    case 'CONST': return showValue(chunk.constants[a], true)
    case 'LOAD': case 'STORE': case 'INC':
      return fn.locals.find((l) => l.slot === a && l.start <= next && next <= l.end)?.name ?? words.temporary(a)
    case 'LOADG': case 'STOREG': return chunk.globals[a]
    case 'JUMP': case 'JUMPF': case 'ANDJ': case 'ORJ': return words.target(next + a)
    case 'LOOP': return words.target(next - a)
    case 'CALL': return words.call(chunk.functions[a].name, b)
    case 'HOST': return words.call(chunk.hosts[a], b)
    case 'LIST': return words.values(a)
    default: return ''
  }
}
