import { describe, expect, it } from 'vitest'
import { qualityOf, type Capture } from '../src/game/captures'
import { parOf, ROOMS } from '../src/game/rooms'
import { decode, encode, merge, programsOf, type Progress } from '../src/game/save'

const NONE: Progress = { captures: {}, sources: {}, openAll: false }
const caught = (index: number, patch: number): Record<string, Capture> => ({
  [ROOMS[index].id]: { patch, cycles: 40, quality: qualityOf(patch, parOf(ROOMS[index])) },
})
const wrote = (index: number, source: string) => ({ [ROOMS[index].id]: source })
const complete: Progress = {
  captures: Object.assign({}, ...ROOMS.map((room, i) => caught(i, parOf(room)))),
  sources: Object.fromEntries(ROOMS.map((room) => [room.id, room.fixed])),
  openAll: false,
}
const trip = async (progress: Progress, limit = 8000) => decode((await encode(progress, limit)).code)

/** Un lien fabriqué à la main. */
async function forge(content: string) {
  const stream = new Blob([content]).stream().pipeThrough(new CompressionStream('deflate'))
  return Buffer.from(await new Response(stream).arrayBuffer()).toString('base64url')
}

describe('écrire et relire une partie', () => {
  it('rend une partie terminée à l’identique', async () => expect(await trip(complete)).toEqual(complete))
  it('tient dans un QR code lisible, programmes compris', async () => {
    const { code, complete: whole } = await encode(complete, 800)
    expect(whole).toBe(true)
    expect(code).toMatch(/^[\w-]+$/)
    expect(code.length).toBeLessThan(600)
  })
  it.each([
    ['vide', ''],
    ['sans fin de ligne', 'forward()'],
    ['réécrit', 'for i in 0..9 {\n  forward()\n}\n\n\n# fin\n'],
    ['accents, emoji et guillemets', '# été 🐞 "x"\\\nforward()\n'],
    ['lignes ajoutées partout', ROOMS[0].broken.split('\n').join('\n# note\n')],
    ['lignes enlevées', ROOMS[0].broken.split('\n').slice(1, 3).join('\n')],
    ['lignes en double', ROOMS[0].broken.repeat(3)],
  ])('programme %s', async (_, source) => {
    expect((await trip({ ...NONE, sources: wrote(0, source) })).sources).toEqual(wrote(0, source))
  })
  it('garde les étages ouverts et laisse de côté les programmes intacts', async () => {
    const progress = { ...NONE, openAll: true, sources: wrote(3, ROOMS[3].broken) }
    expect(await trip(progress)).toEqual({ ...NONE, openAll: true })
  })
  it('garde les bugs quand les programmes sont trop longs', async () => {
    const noise = Array.from({ length: 900 }, (_, i) => `# ${(i * 7919 ** 2) % 1000003}`).join('\n')
    const heavy = { ...complete, sources: wrote(0, noise) }
    const { code, complete: whole } = await encode(heavy, 800)
    expect(whole).toBe(false)
    expect(code.length).toBeLessThan(400)
    expect(await decode(code)).toEqual({ ...complete, sources: {} })
    expect((await encode({ ...heavy, sources: wrote(0, 'x'.repeat(300_000)) }, 8000)).complete).toBe(false)
  })
})

describe('liens abîmés ou piégés', () => {
  it('refuse un lien coupé, où que ce soit', async () => {
    const { code } = await encode(complete, 8000)
    for (let end = 0; end < code.length; end += 7) await expect(decode(code.slice(0, end)), `${end} caractères`).rejects.toThrow()
  })
  it('refuse un lien dont une lettre a changé', async () => {
    const { code } = await encode(complete, 8000)
    for (let i = 0; i < code.length - 1; i += 11) {
      const wrong = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)
      await expect(decode(wrong), `lettre ${i}`).rejects.toThrow()
    }
  })
  it('refuse ce qui n’est pas une partie', async () => {
    for (const content of ['', '42', 'null', '[]', '[1]', '[0,null]', '{"a":1}', 'forward()']) await expect(decode(await forge(content)), content).rejects.toThrow()
    await expect(decode('é%/../')).rejects.toThrow()
  })
  it('refuse un lien minuscule qui se décompresse en mégaoctets', async () => {
    const bomb = await forge(`[0,{"fencepost":[0,[1,["${'a'.repeat(5_000_000)}"]]]}]`)
    expect(bomb.length).toBeLessThan(10_000)
    await expect(decode(bomb)).rejects.toThrow()
  })
  it('ignore les salles inconnues, les nombres absurdes et les programmes d’une autre version', async () => {
    const id = ROOMS[0].id
    for (const room of [[[-1, 5], 0], [[1.5, 5], 0], [['1', 5], 0], [[0, 0], 0], [0, [1, ['x']]], [0, [0, [null]]], 7, null, [], '__proto__']) {
      expect(await decode(await forge(JSON.stringify([0, { [id]: room, salle: [[1, 1], 0] }]))), JSON.stringify(room)).toEqual(NONE)
    }
    expect(await decode(await forge('[0,{"__proto__":{"fencepost":[[1,1],0]}}]'))).toEqual(NONE)
  })
})

describe('réunir deux parties', () => {
  it('ajoute tout à une partie vide', () => {
    expect(merge(NONE, complete)).toEqual({ progress: complete, changed: true, replaced: [] })
  })
  it('n’enlève jamais rien, dans un sens comme dans l’autre', () => {
    const mine: Progress = { captures: caught(0, 1), sources: wrote(1, '# essai\n'), openAll: true }
    const theirs: Progress = { captures: caught(2, 9), sources: wrote(4, '# autre\n'), openAll: false }
    const { progress } = merge(mine, theirs)
    expect(progress).toEqual({ captures: { ...mine.captures, ...theirs.captures }, sources: { ...mine.sources, ...theirs.sources }, openAll: true })
    expect(merge(theirs, mine).progress).toEqual(progress)
    expect(merge(progress, theirs).changed).toBe(false)
  })
  it('garde le meilleur spécimen', () => {
    const [good, bad] = [{ ...NONE, captures: caught(0, 1) }, { ...NONE, captures: caught(0, 30) }]
    expect(merge(good, bad)).toEqual({ progress: good, changed: false, replaced: [] })
    expect(merge(bad, good)).toEqual({ progress: good, changed: true, replaced: [] })
  })
  it('ne remplace un programme que par un meilleur, et le dit', () => {
    const { id, fixed, broken } = ROOMS[0]
    const [works, heavier, fails, other] = [fixed, `${fixed}if true { say(1) }\n`, `${broken}say(1)\n`, '# essai\n']
      .map((source): Progress => ({ ...NONE, sources: { [id]: source } }))
    expect(merge(fails, works)).toEqual({ progress: works, changed: true, replaced: [id] })
    expect(merge(heavier, works)).toEqual({ progress: works, changed: true, replaced: [id] })
    for (const [mine, theirs] of [[works, fails], [works, heavier], [fails, other], [other, fails]]) {
      expect(merge(mine, theirs)).toEqual({ progress: mine, changed: false, replaced: [] })
    }
  })
  it('un programme remis à zéro ne compte pas comme un essai', () => {
    const reset = { ...NONE, sources: wrote(0, ROOMS[0].broken) }
    expect(programsOf(reset)).toEqual([])
    expect(merge(reset, complete)).toMatchObject({ replaced: [], progress: { sources: complete.sources } })
  })
})
