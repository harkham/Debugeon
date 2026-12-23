import type { Block, Expr, FunctionStmt, Program, Stmt } from './ast'
import type { Builtin } from './builtins'
import { FOREIGN_WORDS } from './lexer'
import { messages } from './messages'
import { closest, code, type Diagnostic, type Note, type Span } from './source'
import {
  BOOL, fresh, listOf, NOTHING, NUMBER, phraseType, prune, TEXT, unify, type Signature, type Type,
} from './types'

export interface Variable {
  name: string
  type: Type
  span: Span
  /** Déclarée au premier niveau : visible depuis les fonctions. */
  global: boolean
}

export interface FunctionInfo {
  name: string
  signature: Signature
  node: FunctionStmt
  params: Variable[]
}

export interface Environment {
  builtins: ReadonlyMap<string, Builtin>
  constants: ReadonlyMap<string, { type: Type }>
}

export interface CheckResult {
  diagnostics: Diagnostic[]
  /** Résolution des noms : nœud (usage ou déclaration) → variable. Consommée par le compilateur. */
  variables: Map<object, Variable>
  functions: Map<string, FunctionInfo>
}

export function check(program: Program, env: Environment): CheckResult {
  return new Checker(env).run(program)
}

type Scope = Map<string, Variable>

class Checker {
  private diagnostics: Diagnostic[] = []
  private variables = new Map<object, Variable>()
  private functions = new Map<string, FunctionInfo>()
  private scopes: Scope[] = [new Map()]
  private current: FunctionInfo | null = null
  private loops = 0
  private notes = messages.checks
  private rules = messages.rules

  constructor(private env: Environment) {}

  run(program: Program): CheckResult {
    this.hoist(program)
    this.statements(program.body)
    return { diagnostics: this.diagnostics, variables: this.variables, functions: this.functions }
  }

  /** Les fonctions sont connues avant tout le reste : récursion mutuelle et appel avant définition. */
  private hoist(program: Program) {
    for (const node of program.body) {
      if (node.kind !== 'function') continue
      if (this.functions.has(node.name) || this.env.builtins.has(node.name)) {
        this.error('E201', node.nameSpan, this.notes.alreadyFunction(node.name))
        continue
      }
      const params = node.params.map((p): Variable => ({ name: p.name, type: fresh(), span: p.span, global: false }))
      // Une fonction sans « return valeur » ne renvoie rien ; sinon le type est inféré.
      const result = returnsValue(node.body.body) ? fresh() : NOTHING
      this.functions.set(node.name, { name: node.name, node, params, signature: { params: params.map((p) => p.type), result } })
    }
  }

  // ── Instructions ────────────────────────────────────────────────────────

  private statements(body: Stmt[]) {
    let ended: Stmt | null = null
    for (const statement of body) {
      if (ended && statement.kind !== 'function') {
        this.warn('A301', statement.span, this.notes.unreachable)
        ended = null
      }
      this.statement(statement)
      if (statement.kind === 'return' || statement.kind === 'break' || statement.kind === 'continue') ended = statement
    }
  }

  private block(block: Block, declare?: () => void) {
    this.scopes.push(new Map())
    declare?.()
    this.statements(block.body)
    this.scopes.pop()
  }

  private loop(block: Block, declare?: () => void) {
    this.loops++
    this.block(block, declare)
    this.loops--
  }

  private declare(node: object, name: string, type: Type, span: Span) {
    const scope = this.scopes[this.scopes.length - 1]
    if (scope.has(name)) {
      this.error('E202', span, this.notes.alreadyDeclared(name))
    } else if (this.env.constants.has(name)) {
      this.error('E202', span, this.notes.reservedHere(name))
    }
    const variable: Variable = { name, type, span, global: this.scopes.length === 1 && !this.current }
    scope.set(name, variable)
    this.variables.set(node, variable)
  }

  private statement(s: Stmt) {
    switch (s.kind) {
      case 'let': {
        // La valeur est vérifiée avant la déclaration : « let x = x + 1 » lit le x extérieur.
        const type = this.value(s.value)
        this.declare(s, s.name, type, s.nameSpan)
        return
      }
      case 'assign': {
        const target = this.expr(s.target)
        if (s.op !== '=') this.expectType(target, NUMBER, s.target.span, this.rules.compound(s.op))
        const value = this.value(s.value)
        if (!unify(target, value)) {
          const place = s.target.kind === 'name' ? code(s.target.name) : messages.places.cell
          this.error('E203', s.value.span, this.notes.assign(place, phraseType(target), phraseType(value)))
        }
        return
      }
      case 'if':
        this.condition(s.test)
        this.block(s.then)
        if (s.otherwise) this.block(s.otherwise)
        return
      case 'while':
        this.condition(s.test)
        this.loop(s.body)
        return
      case 'range':
        this.expectType(this.expr(s.from), NUMBER, s.from.span, this.rules.from)
        this.expectType(this.expr(s.to), NUMBER, s.to.span, this.rules.to)
        this.loop(s.body, () => this.declare(s, s.name, NUMBER, s.nameSpan))
        return
      case 'each': {
        const item = fresh()
        this.expectType(this.expr(s.list), listOf(item), s.list.span, this.rules.each, this.rules.eachTip)
        this.loop(s.body, () => this.declare(s, s.name, item, s.nameSpan))
        return
      }
      case 'function':
        this.functionBody(s)
        return
      case 'return': {
        if (!this.current) {
          this.error('E204', s.span, this.notes.returnOutside)
          if (s.value) this.expr(s.value)
          return
        }
        const expected = this.current.signature.result
        if (s.value) {
          const actual = this.value(s.value)
          if (!unify(expected, actual)) {
            this.error('E203', s.value.span, this.notes.returns(this.current.name, phraseType(expected), phraseType(actual)))
          }
        } else if (prune(expected) !== NOTHING) {
          this.error('E205', s.span, this.notes.missingReturn(this.current.name))
        }
        return
      }
      case 'break':
      case 'continue':
        if (this.loops === 0) this.error('E206', s.span, this.notes.outsideLoop(s.kind))
        return
      case 'expr':
        this.expr(s.expr)
        if (s.expr.kind !== 'call') {
          this.warn('A302', s.span, this.notes.forgotten(s.expr.kind === 'binary' && s.expr.op === '=='))
        }
    }
  }

  private functionBody(node: FunctionStmt) {
    const info = this.functions.get(node.name)
    if (!info || info.node !== node) return
    const [scopes, loops] = [this.scopes, this.loops]
    // Une fonction voit les variables globales déclarées au-dessus d'elle, jamais les locales.
    this.scopes = [scopes[0]]
    this.loops = 0
    this.current = info
    this.block(node.body, () => {
      node.params.forEach((param, i) => this.declare(param, param.name, info.params[i].type, param.span))
    })
    const result = prune(info.signature.result)
    if (result !== NOTHING && !alwaysReturns(node.body.body)) {
      this.error('E205', node.nameSpan, this.notes.incompleteReturn(node.name))
    }
    this.current = null
    this.scopes = scopes
    this.loops = loops
  }

  // ── Expressions ─────────────────────────────────────────────────────────

  /** Une expression dont on garde le résultat : elle ne peut pas être « rien ». */
  private value(e: Expr): Type {
    const type = this.expr(e)
    if (prune(type) === NOTHING) {
      this.error('E207', e.span, this.notes.noValue(e.kind === 'call' ? code(`${e.callee}(…)`) : messages.places.expression))
      return fresh()
    }
    return type
  }

  private condition(e: Expr) {
    this.expectType(this.expr(e), BOOL, e.span, this.rules.condition)
  }

  private expr(e: Expr): Type {
    switch (e.kind) {
      case 'number': return NUMBER
      case 'bool': return BOOL
      case 'text': return TEXT
      case 'name': return this.name(e)
      case 'list': {
        const item = fresh()
        for (const element of e.items) {
          const type = this.value(element)
          if (!unify(item, type)) {
            this.error('E203', element.span, this.notes.mixedList(phraseType(item), phraseType(type)))
          }
        }
        return listOf(item)
      }
      case 'unary': {
        const expected = e.op === '-' ? NUMBER : BOOL
        this.expectType(this.expr(e.operand), expected, e.operand.span, this.rules.unary(e.op, phraseType(expected)))
        return expected
      }
      case 'logical':
        for (const side of [e.left, e.right]) {
          this.expectType(this.expr(side), BOOL, side.span, this.rules.logical(e.op))
        }
        return BOOL
      case 'binary': {
        if (e.op === '==' || e.op === '!=') {
          const left = this.value(e.left)
          const right = this.value(e.right)
          if (!unify(left, right)) {
            this.error('E203', e.span, this.notes.incomparable(phraseType(left), phraseType(right)))
          }
          return BOOL
        }
        for (const side of [e.left, e.right]) {
          this.expectType(this.expr(side), NUMBER, side.span, this.rules.arithmetic(e.op))
        }
        return '+-*/%'.includes(e.op) ? NUMBER : BOOL
      }
      case 'index': {
        const item = fresh()
        this.expectType(this.expr(e.target), listOf(item), e.target.span, this.rules.brackets)
        this.expectType(this.expr(e.index), NUMBER, e.index.span, this.rules.index)
        return item
      }
      case 'call': return this.call(e)
    }
  }

  private name(e: Extract<Expr, { kind: 'name' }>): Type {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const variable = this.scopes[i].get(e.name)
      if (variable) {
        this.variables.set(e, variable)
        return variable.type
      }
    }
    const constant = this.env.constants.get(e.name)
    if (constant) return constant.type
    if (this.functions.has(e.name) || this.env.builtins.has(e.name)) {
      this.error('E208', e.span, this.notes.isFunction(e.name))
    } else {
      const visible = [...this.scopes.flatMap((s) => [...s.keys()]), ...this.env.constants.keys()]
      this.error('E209', e.span, this.notes.unknownName(e.name, this.suggest(e.name, visible)))
    }
    return fresh()
  }

  private call(e: Extract<Expr, { kind: 'call' }>): Type {
    const builtin = this.env.builtins.get(e.callee)
    const signature = this.functions.get(e.callee)?.signature ?? builtin?.signature()
    if (!signature) {
      e.args.forEach((arg) => this.expr(arg))
      const known = [...this.functions.keys(), ...this.env.builtins.keys()]
      this.error('E209', e.calleeSpan, this.notes.unknownFunction(e.callee, this.suggest(e.callee, known)))
      return fresh()
    }
    if (builtin?.variadic) {
      e.args.forEach((arg) => this.value(arg))
      return signature.result
    }
    const expected = signature.params.length
    if (e.args.length !== expected) {
      this.error('E210', e.span, this.notes.arguments(e.callee, expected, e.args.length, builtin?.usage))
    }
    e.args.forEach((arg, i) => {
      const type = this.value(arg)
      if (i < expected) this.expectType(type, signature.params[i], arg.span, this.rules.argument(e.callee, phraseType(signature.params[i])))
    })
    return signature.result
  }

  private expectType(actual: Type, expected: Type, at: Span, rule: string, tip?: string) {
    const found = phraseType(actual)
    if (!unify(expected, actual)) this.error('E203', at, this.notes.mismatch(rule, found, tip))
  }

  private suggest(name: string, candidates: string[]): string | undefined {
    const native = FOREIGN_WORDS.get(name)
    if (native) return this.notes.foreign(native)
    const match = closest(name, candidates)
    return match && this.notes.didYouMean(match)
  }

  private error(id: string, span: Span, [message, help]: Note) {
    this.diagnostics.push({ severity: 'error', code: id, message, span, help })
  }

  private warn(id: string, span: Span, [message, help]: Note) {
    this.diagnostics.push({ severity: 'warning', code: id, message, span, help })
  }
}

function returnsValue(body: Stmt[]): boolean {
  return body.some((s) => {
    switch (s.kind) {
      case 'return': return s.value !== null
      case 'if': return returnsValue(s.then.body) || (s.otherwise !== null && returnsValue(s.otherwise.body))
      case 'while': case 'range': case 'each': return returnsValue(s.body.body)
      default: return false
    }
  })
}

function alwaysReturns(body: Stmt[]): boolean {
  return body.some((s) =>
    s.kind === 'return' ||
    (s.kind === 'if' && s.otherwise !== null && alwaysReturns(s.then.body) && alwaysReturns(s.otherwise.body)))
}
