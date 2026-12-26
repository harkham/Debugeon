import { ROOMS } from '../src/game/rooms'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const location = { hash: '#/room/1', replace: (hash: string) => void (location.hash = hash) }
const disk = new Map<string, string>()
const localStorage = { getItem: (key: string) => disk.get(key) ?? null, setItem: vi.fn((key: string, value: string) => void disk.set(key, value)) }
vi.stubGlobal('location', location)
vi.stubGlobal('localStorage', localStorage)
let requests = 0
vi.stubGlobal('navigator', { languages: ['en'], storage: { persist: async () => void requests++ } })
const { actions, isOpen, mirror, parseHash, parseLink, player, toHash, useGame } = await import('../src/game/store')
actions.toggleMute()

describe('adresses', () => {
  it.each([
    ['', { kind: 'title' }],
    ['#/floor/3', { kind: 'map', floor: 2 }],
    ['#/floor', { kind: 'map', floor: 0 }],
    ['#/floor/99', { kind: 'map', floor: 4 }],
    ['#/room/15', { kind: 'room', index: 14 }],
    ['#/end', { kind: 'end' }],
    ['#/room/0', { kind: 'title' }],
    ['#/room/16', { kind: 'title' }],
    ['#/room/x', { kind: 'title' }],
    ['#/save/eJyL-_/1', { kind: 'save', code: 'eJyL-_' }],
    ['#/save/eJyL-_', { kind: 'save', code: '' }],
    ['#/save/eJyL-_/2', { kind: 'save', code: '' }],
    ['#/save', { kind: 'save', code: '' }],
  ])('%j', (hash, screen) => expect(parseHash(hash)).toEqual(screen))
  it('relit le lien qu’il écrit', () => {
    const screen = { kind: 'save', code: 'eJyL-_' } as const
    expect(parseHash(toHash(screen))).toEqual(screen)
  })
})

describe('étages ouverts', () => {
  const open = (...ids: string[]) => ROOMS.filter((_, i) => isOpen({ solved: Object.fromEntries(ids.map((id) => [id, true])), openAll: false }, i)).map((r) => r.floor)
  it('deux salles résolues ouvrent l’étage suivant', () => {
    expect(new Set(open('fencepost'))).toEqual(new Set([0]))
    expect(new Set(open('fencepost', 'inverted'))).toEqual(new Set([0, 1]))
  })
  it('la nuit reste ouverte à qui y avait résolu une salle avant l’arrivée de la glacière', () => {
    expect(open('zero', 'overflow', 'abyss').filter((floor) => floor === 4)).toHaveLength(3)
  })
})

describe('sortie du donjon', () => {
  it('ne s’ouvre qu’une fois la reine vaincue', () => {
    location.hash = '#/end'
    actions.sync()
    expect(location.hash).toBe('#/')
    useGame.setState({ solved: { queen: true } })
    location.hash = '#/end'
    actions.sync()
    expect(location.hash).toBe('#/end')
    expect(useGame.getState().screen).toEqual({ kind: 'end' })
    useGame.setState({ solved: {} })
    location.hash = '#/room/1'
  })
})

describe('lien collé', () => {
  const screen = { kind: 'save', code: 'eJyL-_' }
  it.each(['https://harkham.github.io/Debugeon/#/save/eJyL-_/1', '  #/save/eJyL-_/1\n', 'Ma partie : https://x.fr/#/save/eJyL-_/1.'])('%j', (text) => expect(parseLink(text)).toEqual(screen))
  it.each(['', 'bonjour', 'https://harkham.github.io/Debugeon/', '#/save/eJyL-_', '#/save/eJyL-_/2', '#/room/2'])('refuse %j', (text) => expect(parseLink(text)).toBeNull())
})

describe('changer de langue dans une salle', () => {
  beforeEach(() => {
    actions.setLocale('en')
    actions.sync()
  })
  it('garde le programme, la lecture et les indices', () => {
    actions.edit('for i in 0..3 { forward() }\n')
    actions.hint()
    actions.run()
    player.pause()
    player.seek(5)
    const before = useGame.getState()
    actions.setLocale('fr')
    const after = useGame.getState()
    for (const key of ['source', 'step', 'status', 'hints', 'variant', 'patch'] as const) expect(after[key], key).toEqual(before[key])
    expect(after.runs![0].steps).toEqual(before.runs![0].steps)
    expect(before.runs![0].verdict).toMatchObject({ title: 'Cobble isn’t on the glyph.' })
    expect(after.runs![0].verdict).toMatchObject({ title: 'Pavé n’est pas sur le glyphe.' })
  })
  it('traduit le verdict affiché sans relancer le programme', () => {
    actions.edit('for i in 0..3 { forward() }\n')
    actions.run()
    player.seek(useGame.getState().runs![0].steps.length - 1)
    player.tick(1, null!)
    const { step, status } = useGame.getState()
    expect(status).toBe('failed')
    actions.setLocale('fr')
    actions.setLocale('en')
    actions.setLocale('fr')
    expect(useGame.getState()).toMatchObject({ status: 'failed', step })
    expect(useGame.getState().runs![0].verdict).toMatchObject({ detail: 'Il s’est arrêté à 2 cases de la sortie.' })
  })
  it('traduit les erreurs déjà affichées', () => {
    actions.edit('forwrd()\n')
    const help = () => useGame.getState().compilation.diagnostics[0].help
    expect(help()).toBe('Did you mean `forward`?')
    actions.setLocale('fr')
    expect(help()).toBe('Voulais-tu écrire `forward` ?')
  })
})

describe('recevoir une partie', () => {
  const saved = () => JSON.parse(disk.get('debugeon')!)

  it('l’enregistre et mène à l’étage de la prochaine salle', () => {
    location.hash = '#/save/x/1'
    actions.sync()
    actions.leaveSave({ solved: { fencepost: true, inverted: true, misplaced: true }, sources: {}, openAll: false })
    expect(location.hash).toBe('#/floor/2')
    expect(Object.keys(saved().solved)).toEqual(['fencepost', 'inverted', 'misplaced'])
  })
  it('refusée, elle ne change rien', () => {
    const before = disk.get('debugeon')
    actions.leaveSave()
    expect(location.hash).toBe('#/')
    expect(disk.get('debugeon')).toBe(before)
  })
  it('demande au navigateur de la protéger, une seule fois', () => {
    actions.leaveSave({ solved: { fencepost: true, inverted: true, misplaced: true }, sources: {}, openAll: false })
    expect(requests).toBe(1)
  })
  it('prévient quand le navigateur refuse de l’enregistrer, jusqu’à ce qu’il y arrive', () => {
    localStorage.setItem.mockImplementationOnce(() => {
      throw new Error('plein')
    })
    actions.setSpeed(4)
    expect(useGame.getState().stored).toBe(false)
    actions.setSpeed(1)
    expect(useGame.getState().stored).toBe(true)
  })
  it('suit un autre onglet sans lui répondre, et n’efface pas son avance', () => {
    const { muted } = useGame.getState()
    disk.set('debugeon', JSON.stringify({ ...saved(), solved: { ...saved().solved, endless: true }, muted: !muted, speed: 4 }))
    localStorage.setItem.mockClear()
    mirror()
    expect(localStorage.setItem).not.toHaveBeenCalled()
    expect(useGame.getState()).toMatchObject({ solved: { endless: true }, muted })
    actions.setSpeed(2)
    expect(saved()).toMatchObject({ solved: { endless: true, fencepost: true }, speed: 2, muted })
  })
})

describe('nombre de retouches imposé', () => {
  const finish = (source: string) => {
    actions.edit(source)
    actions.run()
    player.seek(useGame.getState().runs![0].steps.length - 1)
    player.tick(1, null!)
  }
  beforeEach(() => {
    vi.useFakeTimers()
    location.hash = '#/room/1'
    actions.sync()
    actions.reset()
    useGame.setState({ solved: {} })
  })
  afterEach(() => void vi.useRealTimers())

  it('un programme qui marche avec trop de retouches ne résout pas la salle', () => {
    finish('forward()\nforward()\nforward()\nforward()\nforward()\n')
    vi.runAllTimers()
    expect(useGame.getState()).toMatchObject({ status: 'heavy', solved: {}, showVictory: false })
    expect(useGame.getState().solved).toEqual({})
  })
  it('au maximum permis, elle est résolue', () => {
    finish('for i in 0..5 { forward() }\n')
    expect(useGame.getState()).toMatchObject({ status: 'won', solved: { fencepost: true }, showVictory: false })
    vi.runAllTimers()
    expect(useGame.getState().showVictory).toBe(true)
  })
  it('une salle résolue le reste quand on y revient avec un programme trop lourd', () => {
    finish('for i in 0..5 { forward() }\n')
    finish('forward()\nforward()\nforward()\nforward()\nforward()\n')
    expect(useGame.getState()).toMatchObject({ status: 'heavy', solved: { fencepost: true } })
  })
  it('garde les salles d’une partie enregistrée du temps des insectes', () => {
    disk.set('debugeon', JSON.stringify({ captures: { zero: { patch: 30, cycles: 9, quality: 'damaged' } }, sources: {}, openAll: false }))
    mirror()
    expect(useGame.getState().solved).toEqual({ zero: true })
  })
})
