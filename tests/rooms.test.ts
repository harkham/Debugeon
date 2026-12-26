import { describe, expect, it } from 'vitest'
import { patchBetween } from '../src/game/patch'
import { EPILOGUE, limitOf, ROOMS } from '../src/game/rooms'
import { compileRoom, runAll } from '../src/game/runner'
import { distance, parseLayout } from '../src/game/world'

describe.each(ROOMS.map((room) => [room.id, room] as const))('salle %s', (_, room) => {
  const broken = compileRoom(room, room.broken)
  const fixed = compileRoom(room, room.fixed)

  it('le bug passe la compilation, sans avertissement qui le trahirait', () => {
    expect(broken.diagnostics).toEqual([])
    expect(fixed.diagnostics).toEqual([])
  })
  it('le programme livré échoue à au moins une épreuve', () => {
    const runs = runAll(room, broken)
    expect(runs.some((r) => !r.verdict.ok)).toBe(true)
    console.log(room.id, 'limite', limitOf(room), runs.map((r) => (r.verdict.ok ? 'ok' : `${r.verdict.title} ${r.verdict.detail ?? ''}`) + ` (${r.steps.length} pas)`))
  })
  it('la réparation de référence réussit toutes les épreuves', () => {
    for (const run of runAll(room, fixed)) expect(run.verdict).toEqual({ ok: true })
  })
})

describe('huile', () => {
  it('le détour : l’huile vaut exactement le plus court chemin', () => {
    for (const variant of ROOMS.find((r) => r.id === 'detour')!.variants) {
      const layout = parseLayout(variant)
      const at = (p: { x: number; y: number }) => p.y * layout.width + p.x
      expect(distance(layout, at(layout.start), at(layout.exit!))).toBe(variant.oil)
    }
  })
  it('la reine : l’huile vaut exactement le meilleur chemin', () => {
    for (const variant of ROOMS.find((r) => r.id === 'queen')!.variants) {
      const { cells, width } = parseLayout(variant)
      const best = [0]
      for (let c = 1; c < cells.length; c++) {
        best[c] = cells[c].toll + Math.min(best[c - width] ?? Infinity, c % width ? best[c - 1] : Infinity)
      }
      expect(best.at(-1)).toBe(variant.oil)
    }
  })
  it('la reine : chaque bug, seul, suffit à échouer', () => {
    const room = ROOMS.find((r) => r.id === 'queen')!
    const partial = [
      room.fixed.replace('if t >= w', 'if t > w'),
      room.fixed.replace('debt[t - 1] < best', 'debt[t - 1] > best'),
      room.fixed.replace('remove(path, size(path) - 1)', 'remove(path, 0)'),
    ]
    for (const source of partial) {
      expect(source).not.toBe(room.fixed)
      expect(runAll(room, compileRoom(room, source)).every((r) => r.verdict.ok)).toBe(false)
    }
  })
})

it('la sortie : le dernier programme de Pavé n’a pas de bug', () => {
  const compilation = compileRoom(EPILOGUE, EPILOGUE.program)
  expect(compilation.diagnostics).toEqual([])
  for (const run of runAll(EPILOGUE, compilation)) expect(run.verdict).toEqual({ ok: true })
})

describe('retouches', () => {
  it('ignore espaces et commentaires', () => {
    expect(patchBetween('let a = 1', '# note\n  let   a =\n 1').size).toBe(0)
  })
  it('compte les jetons et situe les lignes', () => {
    const patch = patchBetween('a = 1\nb = 2\n', 'a = 1\nb = 2 + 1\n')
    expect(patch.size).toBe(2)
    expect([...patch.lines]).toEqual([2])
  })
  it('déplacer une accolade coûte deux retouches', () => {
    expect(limitOf(ROOMS.find((r) => r.id === 'misplaced')!)).toBe(2)
  })
  it('`x = x + 1` pèse autant que `x += 1`', () => {
    expect(patchBetween('turns = turns + 1', 'turns += 1').size).toBe(0)
    expect(patchBetween('turns = turns + 1', 'turns++').size).toBe(0)
    expect(patchBetween('turns -= 1', 'turns--').size).toBe(0)
    expect(patchBetween('go()', 'go()\nturns++').size).toBe(patchBetween('go()', 'go()\nturns += 1').size)
    expect(patchBetween('low = middle', 'low = middle + 1').size).toBe(2)
    expect(patchBetween('a = b + 1', 'a += 1').size).toBeGreaterThan(0)
  })
})

/** Des réparations aussi propres que celle de référence, écrites autrement : la limite ne doit pas les refuser. */
describe('autres bonnes réparations', () => {
  it.each<[string, string, string]>([
    ['endless', 'turn(right)', 'turn(right)\n    turns = turns + 1'],
    ['endless', 'turn(right)', 'turns += 1\n    turn(right)'],
    ['shadowed', 'let total = total + 1', 'total += 1'],
    ['greedy', 'if wall(ahead) {', 'if wall(ahead) and wall(left) {'],
    ['greedy', 'if wall(ahead) {', 'if not wall(right) and wall(ahead) {'],
    ['zero', 'best = 0', 'best = -99'],
    ['overflow', 'n - pass {', 'n - 1 - pass {'],
    ['overflow', 'pass in 0..n', 'pass in 1..n'],
    ['swapped', 'function tile(row, column)', 'function tile(column, row)'],
    ['swapped', 'row * width() + column', 'column * width() + row'],
    ['hasty', '      return true\n', ''],
    ['shared', 'trail = seen', 'trail = [seen[0]]'],
    ['bisect', 'low = middle\n', 'low = 1 + middle\n'],
  ])('%s : %j → %j', (id, from, to) => {
    const room = ROOMS.find((r) => r.id === id)!
    const source = room.broken.replace(from, to)
    expect(source).not.toBe(room.broken)
    for (const run of runAll(room, compileRoom(room, source))) expect(run.verdict).toEqual({ ok: true })
    expect(patchBetween(room.broken, source).size).toBeLessThanOrEqual(limitOf(room))
  })
})
