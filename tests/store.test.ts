import { beforeEach, describe, expect, it, vi } from 'vitest'

const location = { hash: '#/room/1', replace: (hash: string) => void (location.hash = hash) }
const disk = new Map<string, string>()
const localStorage = { getItem: (key: string) => disk.get(key) ?? null, setItem: vi.fn((key: string, value: string) => void disk.set(key, value)) }
vi.stubGlobal('location', location)
vi.stubGlobal('localStorage', localStorage)
const { actions, mirror, parseHash, player, toHash, useGame } = await import('../src/game/store')
actions.toggleMute()

describe('adresses', () => {
  it.each([
    ['', { kind: 'title' }],
    ['#/floor/3', { kind: 'map', floor: 2 }],
    ['#/floor', { kind: 'map', floor: 0 }],
    ['#/floor/99', { kind: 'map', floor: 3 }],
    ['#/room/12', { kind: 'room', index: 11 }],
    ['#/room/0', { kind: 'title' }],
    ['#/room/13', { kind: 'title' }],
    ['#/room/x', { kind: 'title' }],
    ['#/collection', { kind: 'collection' }],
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
  const capture = { patch: 1, cycles: 9, quality: 'intact' } as const
  const saved = () => JSON.parse(disk.get('debugeon')!)

  it('l’enregistre et mène à l’étage de la prochaine salle', () => {
    location.hash = '#/save/x/1'
    actions.sync()
    actions.leaveSave({ captures: { fencepost: capture, inverted: capture, misplaced: capture }, sources: {}, openAll: false })
    expect(location.hash).toBe('#/floor/2')
    expect(Object.keys(saved().captures)).toEqual(['fencepost', 'inverted', 'misplaced'])
  })
  it('refusée, elle ne change rien', () => {
    const before = disk.get('debugeon')
    actions.leaveSave()
    expect(location.hash).toBe('#/')
    expect(disk.get('debugeon')).toBe(before)
  })
  it('suit un autre onglet sans lui répondre, et n’efface pas son avance', () => {
    const { muted } = useGame.getState()
    disk.set('debugeon', JSON.stringify({ ...saved(), captures: { ...saved().captures, endless: capture }, muted: !muted, speed: 4 }))
    localStorage.setItem.mockClear()
    mirror()
    expect(localStorage.setItem).not.toHaveBeenCalled()
    expect(useGame.getState()).toMatchObject({ captures: { endless: capture }, muted })
    actions.setSpeed(2)
    expect(saved()).toMatchObject({ captures: { endless: capture, fencepost: capture }, speed: 2, muted })
  })
})
