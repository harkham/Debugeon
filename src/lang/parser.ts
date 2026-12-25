import type { BinaryOp, Block, Expr, Param, Program, Stmt } from './ast'
import { FOREIGN_WORDS, type Keyword, type SymbolText, type Token } from './lexer'
import { messages } from './messages'
import { code, join, type Diagnostic, type Note, type Span } from './source'

/** Interrompt l'instruction en cours ; la récupération reprend à la suivante. */
class ParseError extends Error {}

/** Puissances de liaison (algorithme de Pratt). Toutes les opérations sont associatives à gauche. */
const BINDING: Partial<Record<string, number>> = {
  or: 1, and: 2,
  '==': 4, '!=': 4, '<': 5, '<=': 5, '>': 5, '>=': 5,
  '+': 6, '-': 6, '*': 7, '/': 7, '%': 7,
}
const NOT_BINDING = 3
const NEG_BINDING = 8

export function parse(tokens: Token[]): { program: Program; diagnostics: Diagnostic[] } {
  return new Parser(tokens).program()
}

class Parser {
  private pos = 0
  private depth = 0
  private diagnostics: Diagnostic[] = []
  private notes = messages.syntax

  constructor(private tokens: Token[]) {}

  program() {
    const body: Stmt[] = []
    this.skipNewlines()
    while (this.peek.kind !== 'eof') {
      if (this.isSymbol('}')) {
        this.report('E106', this.peek.span, this.notes.strayBrace)
        this.pos++
      } else {
        this.statementInto(body)
      }
      this.skipNewlines()
    }
    const program: Program = { kind: 'program', body, span: { start: 0, end: this.peek.span.end } }
    return { program, diagnostics: this.diagnostics }
  }

  // ── Instructions ────────────────────────────────────────────────────────

  private statementInto(body: Stmt[]) {
    const startPos = this.pos
    try {
      const statement = this.statement()
      this.endOfStatement(statement)
      body.push(statement)
    } catch (error) {
      if (!(error instanceof ParseError)) throw error
      this.synchronize(startPos)
    }
  }

  private endOfStatement(previous: Stmt) {
    const next = this.peek
    if (next.kind === 'newline' || next.kind === 'eof' || this.isSymbol('}')) return
    // Deux instructions collées après un bloc : toléré après }.
    if (this.tokens[this.pos - 1].text === '}' && previous.kind !== 'expr') return
    if (previous.kind === 'expr' && previous.expr.kind === 'name') this.failForeign(previous.expr.name, previous.span)
    if (next.kind === 'ident') this.failForeign(next.text, next.span)
    this.fail('E101', next.span, this.notes.unexpected(describe(next)))
  }

  private statement(): Stmt {
    const token = this.peek
    switch (token.kind === 'keyword' && token.text) {
      case 'let': return this.letStatement()
      case 'if': return this.ifStatement()
      case 'while': return this.whileStatement()
      case 'for': return this.forStatement()
      case 'function': return this.functionStatement()
      case 'return': {
        this.pos++
        const bare = this.peek.kind === 'newline' || this.peek.kind === 'eof' || this.isSymbol('}')
        const value = bare ? null : this.expression()
        return { kind: 'return', value, span: value ? join(token.span, value.span) : token.span }
      }
      case 'break': this.pos++; return { kind: 'break', span: token.span }
      case 'continue': this.pos++; return { kind: 'continue', span: token.span }
      case 'else': this.fail('E105', token.span, this.notes.strayElse)
    }
    const target = this.expression()
    for (const op of ['=', '+=', '-='] as const) {
      if (!this.isSymbol(op)) continue
      if (target.kind !== 'name' && target.kind !== 'index') {
        this.fail('E104', target.span, this.notes.notAssignable)
      }
      this.pos++
      this.skipNewlines()
      const value = this.expression()
      return { kind: 'assign', op, target, value, span: join(target.span, value.span) }
    }
    for (const op of ['++', '--'] as const) {
      if (!this.isSymbol(op)) continue
      if (target.kind !== 'name' && target.kind !== 'index') break
      const { span } = this.advance()
      return { kind: 'assign', op, target, value: { kind: 'number', value: 1, span }, span: join(target.span, span) }
    }
    return { kind: 'expr', expr: target, span: target.span }
  }

  private letStatement(): Stmt {
    const start = this.advance()
    const name = this.expectName(messages.names.variable)
    this.expect('=', this.notes.missingValue(name.text))
    this.skipNewlines()
    const value = this.expression()
    return { kind: 'let', name: name.text, nameSpan: name.span, value, span: join(start.span, value.span) }
  }

  private ifStatement(): Stmt {
    const start = this.advance()
    const test = this.condition()
    const then = this.block()
    let otherwise: Block | null = null
    // Le else peut suivre sur la ligne d'après.
    const mark = this.pos
    this.skipNewlines()
    if (this.isKeyword('else')) {
      this.pos++
      if (this.isKeyword('if')) {
        const nested = this.ifStatement()
        otherwise = { kind: 'block', body: [nested], span: nested.span }
      } else {
        otherwise = this.block()
      }
    } else {
      this.pos = mark
    }
    return { kind: 'if', test, then, otherwise, span: join(start.span, (otherwise ?? then).span) }
  }

  private whileStatement(): Stmt {
    const start = this.advance()
    const test = this.condition()
    const body = this.block()
    return { kind: 'while', test, body, span: join(start.span, body.span) }
  }

  private forStatement(): Stmt {
    const start = this.advance()
    const name = this.expectName(messages.names.counter)
    if (!this.isKeyword('in')) this.fail('E101', this.peek.span, this.notes.missingIn(describe(this.peek)))
    this.pos++
    const from = this.expression()
    if (this.isSymbol('..')) {
      this.pos++
      const to = this.expression()
      const body = this.block()
      return { kind: 'range', name: name.text, nameSpan: name.span, from, to, body, span: join(start.span, body.span) }
    }
    const body = this.block()
    return { kind: 'each', name: name.text, nameSpan: name.span, list: from, body, span: join(start.span, body.span) }
  }

  private functionStatement(): Stmt {
    const start = this.advance()
    if (this.depth > 0) this.report('E107', start.span, this.notes.nestedFunction)
    const name = this.expectName(messages.names.function)
    this.expect('(', this.notes.missingParams(name.text))
    const params: Param[] = []
    this.skipNewlines()
    while (!this.isSymbol(')')) {
      const param = this.expectName(messages.names.param)
      params.push({ name: param.text, span: param.span })
      this.skipNewlines()
      if (!this.isSymbol(',')) break
      this.pos++
      this.skipNewlines()
    }
    this.expect(')', this.notes.unclosedParams)
    const body = this.block()
    return { kind: 'function', name: name.text, nameSpan: name.span, params, body, span: join(start.span, body.span) }
  }

  private condition(): Expr {
    const test = this.expression()
    if (this.isSymbol('=')) this.fail('E103', this.peek.span, this.notes.singleEqual)
    return test
  }

  private block(): Block {
    const open = this.expect('{', this.notes.missingBlock(describe(this.peek)))
    const body: Stmt[] = []
    this.depth++
    this.skipNewlines()
    while (!this.isSymbol('}')) {
      if (this.peek.kind === 'eof') {
        this.depth--
        this.fail('E102', open.span, this.notes.unclosedBlock)
      }
      this.statementInto(body)
      this.skipNewlines()
    }
    this.depth--
    const close = this.advance()
    return { kind: 'block', body, span: join(open.span, close.span) }
  }

  // ── Expressions ─────────────────────────────────────────────────────────

  private expression(minimum = 0): Expr {
    let left = this.prefix()
    for (;;) {
      const token = this.peek
      const operator = token.kind === 'symbol' || token.kind === 'keyword' ? token.text : ''
      const power = BINDING[operator]
      if (!power || power <= minimum) return left
      this.pos++
      this.skipNewlines()
      const right = this.expression(power)
      const at = join(left.span, right.span)
      left = operator === 'and' || operator === 'or'
        ? { kind: 'logical', op: operator, left, right, span: at }
        : { kind: 'binary', op: operator as BinaryOp, left, right, span: at }
    }
  }

  private prefix(): Expr {
    const token = this.peek
    if (this.isKeyword('not')) {
      this.pos++
      const operand = this.expression(NOT_BINDING)
      return { kind: 'unary', op: 'not', operand, span: join(token.span, operand.span) }
    }
    if (this.isSymbol('-')) {
      this.pos++
      const operand = this.expression(NEG_BINDING)
      return { kind: 'unary', op: '-', operand, span: join(token.span, operand.span) }
    }
    let expr = this.primary()
    while (this.isSymbol('[')) {
      this.pos++
      this.skipNewlines()
      const index = this.expression()
      this.skipNewlines()
      const close = this.expect(']', this.notes.unclosedIndex)
      expr = { kind: 'index', target: expr, index, span: join(expr.span, close.span) }
    }
    return expr
  }

  private primary(): Expr {
    const token = this.peek
    if (token.kind === 'number') {
      this.pos++
      return { kind: 'number', value: Number(token.text), span: token.span }
    }
    if (token.kind === 'string') {
      this.pos++
      return { kind: 'text', value: token.text, span: token.span }
    }
    if (this.isKeyword('true') || this.isKeyword('false')) {
      this.pos++
      return { kind: 'bool', value: token.text === 'true', span: token.span }
    }
    if (token.kind === 'ident') {
      this.pos++
      if (!this.isSymbol('(')) return { kind: 'name', name: token.text, span: token.span }
      const { items, end } = this.sequence(')', this.notes.unclosedCall(token.text))
      return { kind: 'call', callee: token.text, calleeSpan: token.span, args: items, span: join(token.span, end) }
    }
    if (this.isSymbol('[')) {
      const { items, end } = this.sequence(']', this.notes.unclosedList)
      return { kind: 'list', items, span: join(token.span, end) }
    }
    if (this.isSymbol('(')) {
      this.pos++
      this.skipNewlines()
      const inner = this.expression()
      this.skipNewlines()
      const close = this.expect(')', this.notes.unclosedParen)
      return { ...inner, span: join(token.span, close.span) }
    }
    const previous = this.tokens[this.pos - 1]
    if (previous?.kind === 'ident') this.failForeign(previous.text, previous.span)
    return this.fail('E101', token.span, this.notes.missingExpression(describe(token)))
  }

  private sequence(close: ')' | ']', unclosed: Note): { items: Expr[]; end: Span } {
    this.pos++
    this.skipNewlines()
    const items: Expr[] = []
    while (!this.isSymbol(close)) {
      items.push(this.expression())
      this.skipNewlines()
      if (!this.isSymbol(',')) break
      this.pos++
      this.skipNewlines()
    }
    return { items, end: this.expect(close, unclosed).span }
  }

  // ── Outils ──────────────────────────────────────────────────────────────

  private get peek(): Token {
    return this.tokens[this.pos]
  }
  private advance(): Token {
    return this.tokens[this.pos++]
  }
  private isSymbol(text: SymbolText) {
    return this.peek.kind === 'symbol' && this.peek.text === text
  }
  private isKeyword(keyword: Keyword) {
    return this.peek.kind === 'keyword' && this.peek.text === keyword
  }
  private skipNewlines() {
    while (this.peek.kind === 'newline') this.pos++
  }

  private expect(text: SymbolText, missing: Note): Token {
    if (this.isSymbol(text)) return this.advance()
    const previous = this.tokens[this.pos - 1]
    if (previous?.kind === 'ident') this.failForeign(previous.text, previous.span)
    return this.fail('E101', this.peek.kind === 'newline' && previous ? previous.span : this.peek.span, missing)
  }

  private expectName(what: string): Token {
    if (this.peek.kind === 'ident') return this.advance()
    const reserved = this.peek.kind === 'keyword' ? this.peek.text : undefined
    return this.fail('E101', this.peek.span, this.notes.missingName(what, describe(this.peek), reserved))
  }

  private failForeign(word: string, at: Span) {
    const native = FOREIGN_WORDS.get(word)
    if (native) this.fail('E108', at, this.notes.foreignWord(word, native))
  }

  private report(id: string, at: Span, [message, help]: Note) {
    // Une erreur de syntaxe en entraîne souvent d'autres au même endroit : on garde la première.
    if (this.diagnostics.some((d) => d.span.start === at.start)) return
    this.diagnostics.push({ severity: 'error', code: id, message, span: at, help })
  }

  private fail(id: string, at: Span, problem: Note): never {
    // Un ++ en trop se présente partout où l'on attendait autre chose : c'est lui qu'il faut expliquer.
    if (this.isSymbol('++') || this.isSymbol('--')) this.report('E109', this.peek.span, this.notes.misplacedStep(this.peek.text))
    else this.report(id, at, problem)
    throw new ParseError(id)
  }

  /** Mode panique : on saute à la prochaine frontière d'instruction, en équilibrant les accolades. */
  private synchronize(startPos: number) {
    if (this.pos === startPos) this.pos++
    let nesting = 0
    while (this.peek.kind !== 'eof') {
      if (this.isSymbol('{')) nesting++
      else if (this.isSymbol('}')) {
        if (nesting === 0) return
        nesting--
      } else if (this.peek.kind === 'newline' && nesting === 0) return
      this.pos++
    }
  }
}

function describe(token: Token): string {
  const { end, line, text } = messages.tokens
  switch (token.kind) {
    case 'eof': return end
    case 'newline': return line
    case 'string': return text
    default: return code(token.text)
  }
}
