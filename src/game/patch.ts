import { lex, type Token } from '../lang/lexer'

export interface Patch {
  /** Nombre de jetons ajoutés, enlevés ou remplacés. */
  size: number
  /** Lignes (à partir de 1) du nouveau texte qui portent une retouche. */
  lines: Set<number>
}

/** Les jetons qui comptent. `x = x + 1` et `x++` se lisent comme `x += 1` : la même idée ne doit pas coûter plus cher dans une écriture que dans l'autre. */
function significant(source: string): Token[] {
  const tokens = lex(source).tokens.filter((t) => t.kind !== 'newline' && t.kind !== 'eof')
  const out: Token[] = []
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].text === '++' || tokens[i].text === '--') {
      out.push({ ...tokens[i], text: `${tokens[i].text[0]}=` }, { ...tokens[i], kind: 'number', text: '1' })
      continue
    }
    out.push(tokens[i])
    const [name, equals, again, operator] = tokens.slice(i, i + 4)
    if (name.kind !== 'ident' || equals?.text !== '=' || again?.kind !== 'ident' || again.text !== name.text) continue
    if (operator?.kind !== 'symbol' || (operator.text !== '+' && operator.text !== '-')) continue
    out.push({ ...equals, text: `${operator.text}=` })
    i += 3
  }
  return out
}
const same = (a: Token, b: Token) => a.kind === b.kind && a.text === b.text

/**
 * Distance d'édition entre deux programmes, mesurée en jetons :
 * les espaces, commentaires et retours à la ligne ne comptent pas.
 */
export function patchBetween(before: string, after: string): Patch {
  const a = significant(before)
  const b = significant(after)
  const width = b.length + 1
  const cost = new Uint16Array((a.length + 1) * width)
  for (let j = 0; j <= b.length; j++) cost[j] = j
  for (let i = 1; i <= a.length; i++) {
    cost[i * width] = i
    for (let j = 1; j <= b.length; j++) {
      cost[i * width + j] = Math.min(
        cost[(i - 1) * width + j] + 1,
        cost[i * width + j - 1] + 1,
        cost[(i - 1) * width + j - 1] + (same(a[i - 1], b[j - 1]) ? 0 : 1),
      )
    }
  }
  const lines = new Set<number>()
  const lineOf = (token: Token | undefined) => (token ? after.slice(0, token.span.start).split('\n').length : 1)
  let [i, j] = [a.length, b.length]
  while (i > 0 || j > 0) {
    const here = cost[i * width + j]
    if (i > 0 && j > 0 && same(a[i - 1], b[j - 1]) && here === cost[(i - 1) * width + j - 1]) {
      i--
      j--
    } else if (j > 0 && here === cost[i * width + j - 1] + 1) {
      lines.add(lineOf(b[--j]))
    } else if (i > 0 && j > 0 && here === cost[(i - 1) * width + j - 1] + 1) {
      i--
      lines.add(lineOf(b[--j]))
    } else {
      i--
      lines.add(lineOf(b[Math.min(j, b.length - 1)]))
    }
  }
  return { size: cost[a.length * width + b.length], lines }
}
