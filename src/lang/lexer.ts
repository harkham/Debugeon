import { messages } from './messages'
import { code, type Diagnostic, type Note, type Span } from './source'

export const KEYWORDS = [
  'let', 'if', 'else', 'while', 'for', 'in', 'function', 'return', 'break', 'continue', 'true', 'false', 'and', 'or', 'not',
] as const
export type Keyword = (typeof KEYWORDS)[number]
const reserved = new Set<string>(KEYWORDS)

export const SYMBOLS = [
  '==', '!=', '<=', '>=', '+=', '-=', '++', '--', '..',
  '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '{', '}', '[', ']', ',',
] as const
export type SymbolText = (typeof SYMBOLS)[number]

export type TokenKind = 'number' | 'string' | 'ident' | 'keyword' | 'symbol' | 'newline' | 'comment' | 'eof'

export interface Token {
  kind: TokenKind
  /** Texte significatif : le lexème, ou le contenu pour une chaîne. */
  text: string
  span: Span
}

export interface LexResult {
  /** Sans commentaires : ce que lit le parseur. */
  tokens: Token[]
  comments: Token[]
  diagnostics: Diagnostic[]
}

/** Réflexes d'autres langages, traduits en conseils plutôt qu'en erreurs obscures. */
const FOREIGN_SYMBOLS: Record<string, Keyword | null> = { '&&': 'and', '||': 'or', '!': 'not', ';': null }
export const FOREIGN_WORDS = new Map(Object.entries({
  var: 'let', const: 'let', elif: 'else if', elsif: 'else if', def: 'function', fn: 'function', func: 'function', foreach: 'for',
  True: 'true', False: 'false',
}))
const ident = /[\p{L}_][\p{L}\p{M}\p{N}_]*/uy
const number = /[0-9][0-9_]*/y
const space = /[ \t\r\u00a0]+/y
/** Devant une valeur, `--` reste deux signes moins : `5--1` vaut 6. */
const twoMinuses = /--(?=[ \t\r\u00a0]*[\p{L}_0-9"([-])/uy

export function lex(source: string): LexResult {
  const { syntax } = messages
  const tokens: Token[] = []
  const comments: Token[] = []
  const diagnostics: Diagnostic[] = []
  let pos = 0

  const match = (re: RegExp): string | null => {
    re.lastIndex = pos
    return re.exec(source)?.[0] ?? null
  }
  const push = (kind: TokenKind, text: string, length: number) => {
    tokens.push({ kind, text, span: { start: pos, end: pos + length } })
    pos += length
  }
  const error = (id: string, end: number, [message, help]: Note) => {
    diagnostics.push({ severity: 'error', code: id, message, help, span: { start: pos, end } })
  }

  while (pos < source.length) {
    const c = source[pos]
    const blank = match(space)
    if (blank) {
      pos += blank.length
      continue
    }
    if (c === '\n') {
      push('newline', '\n', 1)
      continue
    }
    if (c === '#') {
      const eol = source.indexOf('\n', pos)
      const end = eol === -1 ? source.length : eol
      comments.push({ kind: 'comment', text: source.slice(pos, end), span: { start: pos, end } })
      pos = end
      continue
    }
    const word = match(ident)
    if (word) {
      const normalized = word.normalize('NFC')
      push(reserved.has(normalized) ? 'keyword' : 'ident', normalized, word.length)
      continue
    }
    const digits = match(number)
    if (digits) {
      const value = digits.replaceAll('_', '')
      if (!Number.isSafeInteger(Number(value))) error('E003', pos + digits.length, syntax.numberTooBig)
      push('number', value, digits.length)
      continue
    }
    if (c === '"') {
      let end = pos + 1
      while (end < source.length && source[end] !== '"' && source[end] !== '\n') end++
      const closed = source[end] === '"'
      if (!closed) error('E002', end, syntax.unclosedText)
      push('string', source.slice(pos + 1, end), end - pos + (closed ? 1 : 0))
      continue
    }
    const symbol = SYMBOLS.find((s) => source.startsWith(s, pos) && !(s === '--' && match(twoMinuses)))
    if (symbol) {
      push('symbol', symbol, symbol.length)
      continue
    }
    const foreign = Object.keys(FOREIGN_SYMBOLS).find((s) => source.startsWith(s, pos))
    const length = foreign?.length ?? String.fromCodePoint(source.codePointAt(pos)!).length
    const native = foreign && FOREIGN_SYMBOLS[foreign]
    error('E001', pos + length, syntax.unknownSymbol(source.slice(pos, pos + length), native ? code(native) : foreign && messages.tokens.lineBreak))
    pos += length
  }
  tokens.push({ kind: 'eof', text: '', span: { start: source.length, end: source.length } })
  return { tokens, comments, diagnostics }
}
