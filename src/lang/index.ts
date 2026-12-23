import type { Program } from './ast'
import { STANDARD, type Builtin } from './builtins'
import type { Chunk } from './bytecode'
import { check, type CheckResult } from './checker'
import { compile } from './compiler'
import { lex, type LexResult } from './lexer'
import { parse } from './parser'
import type { Diagnostic } from './source'
import type { Type } from './types'
import type { Value } from './values'

export interface Library {
  builtins: Builtin[]
  constants?: { name: string; type: Type; value: Value }[]
}

export interface Compilation {
  source: string
  lexed: LexResult
  program: Program
  checked: CheckResult | null
  diagnostics: Diagnostic[]
  /** Absent dès qu'il y a une erreur. */
  chunk: Chunk | null
}

/** Chaîne complète : source → jetons → arbre → types → bytecode. */
export function build(source: string, library: Library): Compilation {
  const lexed = lex(source)
  const { program, diagnostics: syntax } = parse(lexed.tokens)
  const diagnostics = [...lexed.diagnostics, ...syntax]
  if (diagnostics.length > 0) return { source, lexed, program, checked: null, diagnostics: sorted(diagnostics), chunk: null }

  const names = {
    builtins: new Map([...STANDARD, ...library.builtins].map((b) => [b.name, b])),
    constants: new Map((library.constants ?? []).map((c) => [c.name, c])),
  }
  const checked = check(program, names)
  const failed = checked.diagnostics.some((d) => d.severity === 'error')
  const chunk = failed ? null : compile(program, checked, names.constants)
  return { source, lexed, program, checked, diagnostics: sorted(checked.diagnostics), chunk }
}

const sorted = (diagnostics: Diagnostic[]) => diagnostics.sort((a, b) => a.span.start - b.span.start)
