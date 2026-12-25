import { describe, expect, it } from 'vitest'
import { build } from '../src/lang'
import type { Builtin } from '../src/lang/builtins'
import { disassemble } from '../src/lang/bytecode'
import { fragments } from '../src/lang/source'
import { NOTHING } from '../src/lang/types'
import { showValue } from '../src/lang/values'
import { VM } from '../src/lang/vm'

const say: Builtin = { name: 'say', usage: 'say(…)', variadic: true, signature: () => ({ params: [], result: NOTHING }) }
const library = { builtins: [say] }

function run(source: string) {
  const out: string[] = []
  const compilation = build(source, library)
  if (!compilation.chunk) return { out, compilation, outcome: null, vm: null }
  const vm = new VM(compilation.chunk, {
    call: (_, args) => (out.push(args.map((a) => showValue(a)).join(' ')), null),
    fingerprint: () => '',
  })
  return { out, compilation, outcome: vm.run(), vm }
}
const output = (source: string) => {
  const r = run(source)
  expect(r.compilation.diagnostics.filter((d) => d.severity === 'error')).toEqual([])
  expect(r.outcome).toEqual({ kind: 'done' })
  return r.out
}
const codes = (source: string) => build(source, library).diagnostics.map((d) => d.code)
const firstHelp = (source: string) => build(source, library).diagnostics[0]?.help

describe('expressions', () => {
  it.each([
    ['1 + 2 * 3', '7'],
    ['(1 + 2) * 3', '9'],
    ['10 - 4 - 3', '3'],
    ['-7 / 2', '−4'],
    ['-7 % 3', '2'],
    ['not true or true', 'true'],
    ['true or true and false', 'true'],
    ['not 1 == 2', 'true'],
    ['[1, 2, 3][1]', '2'],
    ['[1, 2] == [1, 2]', 'true'],
    ['size([[1], [2, 3]][1])', '2'],
  ])('%s = %s', (source, expected) => expect(output(`say(${source})`)).toEqual([expected]))

  it('court-circuite and / or', () => {
    expect(output('let l = [1]\nsay(false and l[9] == 1, true or l[9] == 1)')).toEqual(['false true'])
  })
  it('évalue pareil avec et sans pliage de constantes', () => {
    for (const op of ['+', '-', '*', '/', '%', '<', '<=', '>', '>=', '==', '!=']) {
      for (const [a, b] of [[7, 2], [-7, 2], [7, -2], [0, 5], [-4, -4]]) {
        const [folded, live] = output(`let a = ${a}\nlet b = ${b}\nsay(${a} ${op} ${b})\nsay(a ${op} b)`)
        expect(folded).toBe(live)
      }
    }
  })
})

describe('instructions', () => {
  it('boucles, break et continue', () => {
    expect(output(`
      for i in 0..10 {
        if i % 2 == 0 { continue }
        if i > 6 { break }
        say(i)
      }
      for x in [5, 6] { say(x) }
      let n = 3
      while n > 0 { n -= 1
        if n == 1 { continue }
        say(n) }
    `)).toEqual(['1', '3', '5', '5', '6', '2', '0'])
  })
  it('le compteur caché protège la boucle', () => {
    expect(output('for i in 0..3 { say(i)\n i = 0 }')).toEqual(['0', '1', '2'])
  })
  it('++ et -- ajoutent et enlèvent 1', () => {
    expect(output('let x = 5\nx++\nx ++ # note\nsay(x)\nif true { x-- }\nx--\nsay(x)')).toEqual(['7', '5'])
    expect(output('let l = [1, 2]\nl[0]++\nl[size(l) - 1]--\nsay(l)')).toEqual(['[2, 1]'])
    expect(output('function f() { let n = 0\n n++\n return n }\nsay(f())')).toEqual(['1'])
  })
  it('devant une valeur, -- reste deux signes moins', () => {
    expect(output('let x = 5\nsay(5--1, x--1, x - -x, x -- (1), 5---1)')).toEqual(['6 6 10 6 4'])
  })
  it('masque une variable dans un bloc', () => {
    expect(output('let t = 1\nif true { let t = t + 1\n say(t) }\nsay(t)')).toEqual(['2', '1'])
  })
  it('recycle les cases sans fuite entre blocs', () => {
    expect(output('for i in 0..2 { let a = i\n say(a) }\nfor j in 0..2 { let b = j * 10\n say(b) }')).toEqual(['0', '1', '0', '10'])
  })
  it('récursion et récursion mutuelle', () => {
    expect(output(`
      say(fact(5), even(7))
      function fact(n) { if n <= 1 { return 1 }
        return n * fact(n - 1) }
      function even(n) { if n == 0 { return true }
        return odd(n - 1) }
      function odd(n) { if n == 0 { return false }
        return even(n - 1) }
    `)).toEqual(['120 false'])
  })
  it('listes : partage, ajout, retrait, affectation composée', () => {
    expect(output(`
      let a = [1, 2]
      let b = a
      add(b, 3)
      a[0] += 10
      say(a, remove(a, 0), b)
      say(list(2, 7), contains(b, 3))
    `)).toEqual(['[2, 3] 11 [2, 3]', '[7, 7] true'])
  })
})

describe('diagnostics', () => {
  it.each([
    ['let x = ', 'E101'],
    ['if true { say(1)', 'E102'],
    ['let x = 1\nif x = 2 { }', 'E103'],
    ['f() = 2', 'E104'],
    ['else { }', 'E105'],
    ['}', 'E106'],
    ['if true { function f() { } }', 'E107'],
    ['var x = 1', 'E108'],
    ['let x = 1\nsay(x++)', 'E109'],
    ['let x = 1\nsay(x--)', 'E109'],
    ['let x = 1\nlet y = x++', 'E109'],
    ['let x = 1\nwhile x-- { }', 'E109'],
    ['let x = 1\nif x++ > 2 { }', 'E109'],
    ['let x = 1\n++x', 'E109'],
    ['5++', 'E109'],
    ['let x = true\nx++', 'E203'],
    ['if true { } elif false { }', 'E108'],
    ['say(1 & 2)', 'E001'],
    ['say("oops)', 'E002'],
    ['say(99999999999999999)', 'E003'],
    ['function say() { }', 'E201'],
    ['let x = 1\nlet x = 2', 'E202'],
    ['say(1 + true)', 'E203'],
    ['while 1 { }', 'E203'],
    ['let l = [1]\nadd(l, true)', 'E203'],
    ['return', 'E204'],
    ['function f(a) { if a { return 1 } }', 'E205'],
    ['break', 'E206'],
    ['function f() { }\nlet x = f()', 'E207'],
    ['say(size)', 'E208'],
    ['size([1], 2)', 'E210'],
  ])('%s → %s', (source, code) => expect(codes(source)).toContain(code))

  it('propose le bon mot', () => {
    expect(firstHelp('let counter = 0\nsay(conter)')).toBe('Did you mean `counter`?')
    expect(firstHelp('sey(1)')).toBe('Did you mean `say`?')
    expect(firstHelp('if true && false { }')).toBe('Here, you write `and`.')
    expect(firstHelp('def f() { }')).toBe('Here, you write `function`.')
    expect(firstHelp('say(1);')).toBe('Here, you write a line break.')
    expect(firstHelp('say(True)')).toBe('In Elytra, you write `true`.')
  })
  it('se rétablit et signale plusieurs erreurs', () => {
    expect(codes('let = 1\nlet y = 2\nlet z = )\nsay(y)')).toEqual(['E101', 'E101'])
  })
  it('refuse les types infinis', () => expect(codes('let l = []\nadd(l, l)')).toContain('E203'))
  it('signale le code inatteignable', () => expect(codes('function f() { return\n say(1) }')).toEqual(['A301']))
  it('ne plante sur aucun préfixe d’un vrai programme', () => {
    const source = 'function f(a, b) {\n  if a[0] >= b and not false { return a[b] } else if true { return -1 }\n  return "é"\n}\nfor i in 0..f([1], 2) { say(i) }'
    for (let i = 0; i <= source.length; i++) {
      expect(() => build(source.slice(0, i), library)).not.toThrow()
      expect(() => build(source.slice(i), library)).not.toThrow()
    }
  })
  it('sépare la prose du code cité, même un accent grave seul', () => {
    expect(fragments('Write `a + b`, not `a`.')).toEqual(['Write ', 'a + b', ', not ', 'a', '.'])
    expect(fragments(build('`', library).diagnostics[0].message)).toEqual(['', '`', ' doesn’t exist in Elytra.'])
  })
})

describe('exécution', () => {
  it('prouve une boucle infinie par répétition d’état', () => {
    const { outcome, vm } = run('let x = 0\nwhile x < 3 { say(x)\n x = 1 - x }')
    expect(outcome).toMatchObject({ kind: 'infinite' })
    expect((outcome as { period: number }).period).toBeGreaterThan(0)
    expect(vm!.cycles).toBeLessThan(100)
  })
  it('arrête une boucle qui diverge sans se répéter', () => {
    expect(run('let x = 0\nwhile x >= 0 { x += 1 }').outcome).toMatchObject({ kind: 'infinite', period: 0 })
  })
  it('ne confond pas liste partagée et copie dans les empreintes', () => {
    expect(output('let a = [0]\nlet n = 0\nwhile a[0] < 3 { a[0] += 1\n n += 1 }\nsay(n)')).toEqual(['3'])
  })
  it('signale les fautes avec leur position', () => {
    const source = 'let l = [1]\nsay(l[4])'
    const { outcome } = run(source)
    expect(outcome).toMatchObject({ kind: 'fault', message: 'Index 4 is outside the list.', help: 'It holds a single item, at index 0.' })
    const { span } = outcome as { span: { start: number; end: number } }
    expect(source.slice(span.start, span.end)).toBe('l[4]')
    expect(run('let z = 0\nsay(1 / z)').outcome).toMatchObject({ kind: 'fault', message: 'Division by zero.' })
    expect(run('function f() { f() }\nf()').outcome).toMatchObject({ kind: 'fault', message: 'The call stack is overflowing.' })
  })
  it('laisse la pile vide en fin de programme', () => {
    const { vm } = run('function f(x) { return x > 1 and x < 4 }\nfor i in 0..5 { if f(i) or i == 0 { say(i) } }')
    expect(vm!.stack).toEqual([])
  })
  it('désassemble avec les noms du source', () => {
    const { compilation } = run('function f(n) { return n + 1 * 2 }\nsay(f(3))')
    const chunk = compilation.chunk!
    expect(disassemble(chunk, chunk.functions[1]).slice(0, 4).map((i) => `${i.op} ${i.note}`.trim())).toEqual(['LOAD n', 'CONST 2', 'ADD', 'RET'])
  })
})
