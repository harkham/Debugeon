import { describe, expect, it } from 'vitest'
import { patchBetween } from '../src/game/patch'
import { parOf, ROOMS } from '../src/game/rooms'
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
    console.log(room.id, 'par', parOf(room), runs.map((r) => (r.verdict.ok ? 'ok' : `${r.verdict.title} ${r.verdict.detail ?? ''}`) + ` (${r.steps.length} pas)`))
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
    expect(parOf(ROOMS.find((r) => r.id === 'misplaced')!)).toBe(2)
  })
})
