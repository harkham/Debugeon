import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { SPELLS } from '../src/game/world'
import { docOf, LOCALES, setTexts } from '../src/i18n'
import { build } from '../src/lang'
import { STANDARD } from '../src/lang/builtins'
import { KEYWORDS } from '../src/lang/lexer'
import { showValue } from '../src/lang/values'
import { VM } from '../src/lang/vm'
import { sections } from '../src/ui/markdown'

afterEach(() => setTexts('en'))

describe.each(LOCALES)('doc du langage en %s', (locale) => {
  const doc = readFileSync(new URL(`../docs/elytra${locale === 'en' ? '' : `.${locale}`}.md`, import.meta.url), 'utf8')

  it('chaque exemple dit ce qu’il annonce', () => {
    const examples = [...doc.matchAll(/```elytra\n(.*?)```/gs)].map((m) => m[1])
    expect(examples.length).toBeGreaterThan(10)
    for (const source of examples) {
      const { chunk, diagnostics } = build(source, { builtins: [SPELLS.say] })
      expect(diagnostics, source).toEqual([])
      const said: string[] = []
      const vm = new VM(chunk!, {
        call: (_, args) => (said.push(args.map((a) => showValue(a)).join('  ').replaceAll('−', '-')), null),
        fingerprint: () => '',
      })
      expect(vm.run(), source).toEqual({ kind: 'done' })
      const announced = [...source.matchAll(/# → (.*)/g)].map((m) => m[1])
      expect(said.join(', '), source).toBe(announced.join(', '))
    }
  })
  it('le panneau du jeu lit toute la page', () => {
    const page = sections(doc)
    expect(page.map((s) => s.title)).toEqual([...doc.matchAll(/^##? (.*)/gm)].map((m) => m[1]))
    const blocks = page.flatMap((s) => s.blocks)
    expect(blocks.filter((b) => b.kind === 'code')).toHaveLength(doc.match(/^```elytra$/gm)!.length)
    for (const b of blocks) {
      if (b.kind === 'table') for (const row of b.rows) expect(row, row.join()).toHaveLength(b.head.length)
      // Une syntaxe que le panneau ne connaît pas s'y afficherait telle quelle.
      if (b.kind === 'text') expect(b.text).not.toMatch(/^(#|>|\d+\.|\* |```)/)
    }
    expect(page.slice(1).flatMap((s) => s.blocks).filter((b) => b.kind === 'text' && /\]\(/.test(b.text))).toEqual([])
  })
  it('décrit chaque fonction et chaque sort comme le jeu, et cite chaque mot réservé', () => {
    setTexts(locale)
    for (const { name, usage } of [...STANDARD, ...Object.values(SPELLS)]) expect(doc).toContain(`| \`${usage}\` | ${docOf(name)} |`)
    expect(doc).toContain(KEYWORDS.map((word) => `\`${word}\``).join(' '))
  })
})
