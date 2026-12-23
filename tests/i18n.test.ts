import { afterEach, describe, expect, it } from 'vitest'
import { ROOMS } from '../src/game/rooms'
import { compileRoom, libraryOf, runAll } from '../src/game/runner'
import { DIRECTIONS, SPELLS } from '../src/game/world'
import { docOf, LOCALES, preferred, setTexts, TEXTS, type Locale } from '../src/i18n'
import { NATIVES } from '../src/lang/builtins'
import { KEYWORDS, lex } from '../src/lang/lexer'
import { fragments } from '../src/lang/source'

afterEach(() => setTexts('en'))

/** Toutes les phrases d'un catalogue. Les fonctions reçoivent « 1 », puis « 7 », pour le singulier et le pluriel. */
function sentences(value: unknown, path = ''): [path: string, text: string][] {
  if (typeof value === 'string') return [[path, value]]
  if (typeof value === 'function') {
    return ['1', '7'].flatMap((n) => sentences(value(...Array(value.length).fill(n)), `${path}(${n})`))
  }
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) => sentences(child, path ? `${path}.${key}` : key))
}
const quoted = (text: string) => fragments(text).filter((_, i) => i % 2)

describe.each(LOCALES)('textes en %s', (locale) => {
  const all = sentences(TEXTS[locale])

  it('n’a ni phrase vide, ni accent grave orphelin, ni valeur manquante', () => {
    expect(all.length).toBeGreaterThan(400)
    for (const [path, text] of all) {
      expect(text.trim(), path).not.toBe('')
      expect(fragments(text).filter((_, i) => i % 2 === 0).join(''), path).not.toContain('`')
      expect(text, path).not.toMatch(/undefined|NaN|\[object/)
    }
  })
  it('ne cite que du code qui existe dans la salle', () => {
    for (const room of ROOMS) {
      const known = new Set([
        ...KEYWORDS, ...Object.keys(NATIVES), 'a', 'b',
        ...[...libraryOf(room).builtins, ...libraryOf(room).constants].map((x) => x.name),
        ...lex(room.broken).tokens.map((token) => token.text),
      ])
      const { brief, hints } = TEXTS[locale].rooms[room.id]
      for (const code of [brief, ...hints].flatMap(quoted)) {
        for (const { kind, text } of lex(code).tokens) if (kind === 'ident') expect(known, `${room.id} : ${code}`).toContain(text)
      }
    }
  })
  it('explique chaque fonction', () => {
    setTexts(locale)
    for (const name of [...Object.keys(NATIVES), ...Object.keys(SPELLS)]) expect(docOf(name), name).not.toBe('')
    const names = new Set([...KEYWORDS, ...DIRECTIONS.map((d) => d.name), 'n'])
    for (const code of [...Object.values(TEXTS[locale].spells), ...Object.values(TEXTS[locale].messages.builtins)].flatMap(quoted)) expect(names).toContain(code)
  })
})

it('l’anglais ne garde pas de français, ni l’inverse', () => {
  const english = sentences(TEXTS.en).filter(([path]) => path !== 'language')
  for (const [path, text] of english) expect(text, path).not.toMatch(/[àâçéèêëîïôùûœ«»]|\b(le|la|les|une|des|pas|est|Pavé)\b/)
  for (const [path, text] of sentences(TEXTS.fr)) expect(text, path).not.toMatch(/\b(the|is|are|you|of|Cobble)\b/)
})

describe('changer de langue', () => {
  const observe = (locale: Locale) => {
    setTexts(locale)
    return ROOMS.map((room) => {
      const compilation = compileRoom(room, room.broken)
      return { bytecode: compilation.chunk, runs: runAll(room, compilation) }
    })
  }
  it('ne change que les messages, ni le bytecode ni l’exécution', () => {
    const [english, french] = [observe('en'), observe('fr')]
    english.forEach(({ bytecode, runs }, i) => {
      expect(french[i].bytecode).toEqual(bytecode)
      runs.forEach(({ steps, cycles, verdict }, k) => {
        const other = french[i].runs[k]
        expect(other.steps).toEqual(steps)
        expect(other.cycles).toBe(cycles)
        expect(other.verdict.ok).toBe(verdict.ok)
        if (!verdict.ok) expect(other.verdict).not.toEqual(verdict)
      })
    })
  })
  it('traduit les erreurs de compilation et d’exécution', () => {
    const messages = (source: string) => LOCALES.map((locale) => {
      setTexts(locale)
      const [{ message, help }] = compileRoom(ROOMS[0], source).diagnostics
      return `${message} ${help}`
    })
    expect(messages('forward(1)')).toEqual(['`forward` takes no arguments, not 1. You write: `forward()`', '`forward` attend aucun argument, pas 1. On écrit : `forward()`'])
    expect(messages('while { }')).toEqual(['I was expecting a value, not `{`. undefined', 'J’attendais une valeur, pas `{`. undefined'])
    expect(messages('turn(3)')[1]).toBe('`turn` attend ici une direction, pas un nombre. undefined')
  })
})

it('choisit la langue du navigateur, l’anglais à défaut', () => {
  expect(preferred(['fr-CA', 'en'])).toBe('fr')
  expect(preferred(['de-DE', 'fr'])).toBe('fr')
  expect(preferred(['en-GB', 'fr'])).toBe('en')
  expect(preferred(['ja'])).toBe('en')
  expect(preferred([])).toBe('en')
})
