import { create } from 'zustand'
import * as audio from '../audio'
import { preferred, setTexts, TEXTS, type Locale } from '../i18n'
import type { Compilation } from '../lang'
import type { Span } from '../lang/source'
import { patchBetween, type Patch } from './patch'
import { Player } from './player'
import { FLOOR_COUNT, limitOf, ROOMS, type Room } from './rooms'
import { compileRoom, runAll, type Run } from './runner'
import type { Progress } from './save'

interface Saved extends Progress {
  muted: boolean
  speed: number
  locale: Locale
}

export type Screen =
  | { kind: 'title' }
  | { kind: 'map'; floor: number }
  | { kind: 'room'; index: number }
  /** La sortie du donjon, une fois la reine vaincue. */
  | { kind: 'end' }
  /** Une partie reçue par un lien, pas encore acceptée. */
  | { kind: 'save'; code: string }

/** heavy : toutes les épreuves réussissent, mais avec trop de retouches. */
export type Status = 'editing' | 'playing' | 'paused' | 'failed' | 'passed' | 'heavy' | 'won'

interface State extends Saved {
  screen: Screen
  source: string
  compilation: Compilation
  patch: Patch
  variant: number
  runs: Run[] | null
  step: number
  status: Status
  /** Verdicts déjà vus par le joueur, une entrée par épreuve. */
  seen: (boolean | null)[]
  hints: number
  highlight: Span | null
  breakpoints: Set<number>
  showVictory: boolean
  /** Faux si le navigateur a refusé d'enregistrer la partie. */
  stored: boolean
}

const KEY = 'debugeon'
const load = (): Saved => {
  const empty: Saved = { solved: {}, sources: {}, openAll: false, muted: false, speed: 1, locale: preferred(navigator.languages) }
  try {
    const { captures = {}, ...stored } = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    // Avant la 0.2, chaque salle gardait un insecte capturé : elle reste résolue, quel que soit son nombre de retouches.
    const solved = Object.fromEntries(Object.keys(captures).map((id) => [id, true]))
    return { ...empty, solved, ...stored }
  } catch {
    return empty
  }
}

/** Version de l'écriture d'une partie. Placée à la fin, elle évite aussi qu'un lien finisse par « - » ou « _ », que des messageries coupent. */
const SAVE_FORMAT = '1'

/** Étages et salles sont numérotés à partir de 1 dans l'URL : le nom d'une salle trahirait son bug. */
export function parseHash(hash: string): Screen {
  const [, page, arg, format] = hash.replace(/^#/, '').split('/')
  const index = Math.trunc(Number(arg)) - 1
  if (page === 'floor') return { kind: 'map', floor: Math.min(FLOOR_COUNT - 1, Math.max(0, index || 0)) }
  if (page === 'room' && ROOMS[index]) return { kind: 'room', index }
  if (page === 'end') return { kind: 'end' }
  if (page === 'save') return { kind: 'save', code: format === SAVE_FORMAT ? arg : '' }
  return { kind: 'title' }
}

/** Retrouve le lien d'une partie dans un texte collé, même entouré d'autres mots. */
export function parseLink(text: string): Screen | null {
  const screen = parseHash(text.match(/#\/save\/[\w-]+\/\w+/)?.[0] ?? '')
  return screen.kind === 'save' && screen.code ? screen : null
}

export const toHash = (screen: Screen): string => {
  switch (screen.kind) {
    case 'title': return '#/'
    case 'map': return `#/floor/${screen.floor + 1}`
    case 'room': return `#/room/${screen.index + 1}`
    case 'end': return '#/end'
    case 'save': return `#/save/${screen.code}/${SAVE_FORMAT}`
  }
}

const saved = load()
audio.setMuted(saved.muted)
setTexts(saved.locale)

const session = (room: Room, source: string) => {
  const compilation = compileRoom(room, source)
  return {
    source, compilation, patch: patchBetween(room.broken, source), variant: 0, runs: null, step: 0, status: 'editing' as Status,
    seen: room.variants.map(() => null), hints: 0, highlight: null, breakpoints: new Set<number>(), showVictory: false,
  }
}

export const useGame = create<State>(() => ({ ...saved, stored: true, screen: { kind: 'title' }, ...session(ROOMS[0], ROOMS[0].broken) }))
const { getState: get, setState: set } = useGame

/** Textes de la langue choisie. Le composant est redessiné quand elle change. */
export const useTexts = () => TEXTS[useGame((s) => s.locale)]

const toSave = ({ solved, sources, openAll, muted, speed, locale }: Saved): Saved => ({ solved, sources, openAll, muted, speed, locale })
/** Vrai le temps de recopier un autre onglet : le réécrire ferait un aller-retour sans fin entre les deux. */
let mirroring = false
useGame.subscribe((state, previous) => {
  const now = toSave(state)
  if (mirroring || Object.entries(now).every(([key, value]) => previous[key as keyof Saved] === value)) return
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
    if (!state.stored) set({ stored: true })
  } catch {
    // Stockage indisponible (navigation privée) : la partie continue sans sauvegarde, et le joueur en est prévenu.
    if (state.stored) set({ stored: false })
  }
})

/** Suit la partie quand un autre onglet l'enregistre. Sans cela, le plus ancien des deux effacerait l'avance de l'autre. */
export function mirror() {
  const { solved, sources, openAll } = load()
  mirroring = true
  set({ solved, sources, openAll })
  mirroring = false
}

let protectionAsked = false
/** Demande au navigateur de ne pas effacer la partie pour faire de la place. Il peut refuser : le lien reste la vraie sécurité. */
function protect() {
  if (protectionAsked) return
  protectionAsked = true
  void navigator.storage?.persist?.().catch(() => {})
}

export const currentRoom = (state: State): Room => ROOMS[state.screen.kind === 'room' ? state.screen.index : 0]

/**
 * Deux salles résolues dans un étage ouvrent le suivant : on peut laisser une salle de côté.
 * Un étage où l'on a déjà résolu une salle reste ouvert, même si une mise à jour en ajoute un au-dessus.
 */
export function isOpen(state: Pick<Saved, 'solved' | 'openAll'>, index: number): boolean {
  const { floor } = ROOMS[index]
  if (state.openAll || floor === 0) return true
  const solvedOn = (f: number) => ROOMS.filter((r) => r.floor === f && state.solved[r.id]).length
  return solvedOn(floor) > 0 || solvedOn(floor - 1) >= 2
}

/** La reine vaincue, la sortie est libre. */
export const canLeave = ({ solved }: Pick<Saved, 'solved'>): boolean => solved.queen === true

/** Première salle ouverte à résoudre, -1 s'il n'en reste pas. */
export const nextRoom = (state: Pick<Saved, 'solved' | 'openAll'>): number =>
  ROOMS.findIndex((room, i) => !state.solved[room.id] && isOpen(state, i))

export const player = new Player({
  onStep(index, step, live) {
    set({ step: index })
    // À très grande vitesse, un son par pas ne serait que du bruit.
    if (!live || !step.event || (player.speed > 4 && step.event.type !== 'pick' && step.event.type !== 'door')) return
    const { event, state } = step
    const at = event.type === 'read' ? event.index : event.type === 'swap' ? event.a : 0
    audio.playEvent(event, state.stelae[at]?.value ?? 0)
  },
  onEnd() {
    const state = get()
    const run = state.runs![state.variant]
    const seen = state.seen.with(state.variant, run.verdict.ok)
    if (!run.verdict.ok) {
      audio.playFail()
      set({ status: 'failed', seen })
      return
    }
    if (!state.runs!.every((r) => r.verdict.ok)) {
      set({ status: 'passed', seen: state.runs!.map((r, i) => (r.verdict.ok && i <= state.variant ? true : seen[i])) })
      return
    }
    win()
  },
  onPause: () => set({ status: 'paused' }),
})
player.speed = saved.speed

/** Le temps de voir Pavé fêter sa réussite avant que la fenêtre ne le cache. */
const CHEER = 1200

function win() {
  const state = get()
  const room = currentRoom(state)
  const seen = state.seen.map(() => true)
  if (state.patch.size > limitOf(room)) {
    audio.playFail()
    set({ status: 'heavy', seen })
    return
  }
  audio.playWin()
  set({ status: 'won', seen, solved: { ...state.solved, [room.id]: true } })
  protect()
  const { runs } = get()
  setTimeout(() => {
    const now = get()
    if (now.status === 'won' && now.runs === runs) set({ showVictory: true })
  }, CHEER)
}

export const actions = {
  /** Applique l'écran décrit par l'URL. L'URL est la seule source de navigation. */
  sync() {
    const screen = parseHash(location.hash)
    const state = get()
    if (screen.kind === 'room') {
      if (!isOpen(state, screen.index)) return actions.go({ kind: 'map', floor: ROOMS[screen.index].floor })
      const room = ROOMS[screen.index]
      player.load(null)
      player.breakpoints = new Set()
      audio.setScale(room.floor)
      set({ screen, ...session(room, state.sources[room.id] ?? room.broken) })
      return
    }
    if (screen.kind === 'end' && !canLeave(state)) return actions.go({ kind: 'title' })
    player.load(null)
    set({ screen, showVictory: false, status: 'editing', runs: null })
  },

  go(screen: Screen) {
    const hash = toHash(screen)
    if (location.hash === hash) actions.sync()
    else location.hash = hash
  },

  /** Quitte le lien d'une partie, acceptée ou non. Il sort de l'historique : « Précédent » ne le rouvre pas. */
  leaveSave(progress?: Progress) {
    if (progress) {
      set(progress)
      protect()
    }
    const next = nextRoom(get())
    location.replace(toHash(!progress ? { kind: 'title' } : { kind: 'map', floor: next === -1 ? 0 : ROOMS[next].floor }))
  },

  edit(source: string) {
    const state = get()
    if (source === state.source) return
    const room = currentRoom(state)
    player.load(null)
    set({
      source, compilation: compileRoom(room, source), patch: patchBetween(room.broken, source),
      sources: { ...state.sources, [room.id]: source }, runs: null, step: 0, status: 'editing',
      seen: room.variants.map(() => null), highlight: null,
    })
  },

  reset() {
    actions.edit(currentRoom(get()).broken)
  },

  run() {
    const state = get()
    if (!state.compilation.chunk) return
    const runs = state.runs ?? runAll(currentRoom(state), state.compilation)
    set({ runs, status: 'playing', showVictory: false })
    player.load(runs[state.variant])
    player.play()
  },

  toggle() {
    const { status } = get()
    if (status === 'playing') {
      player.pause()
      set({ status: 'paused' })
    } else if (status === 'paused') {
      player.play()
      set({ status: 'playing' })
    } else actions.run()
  },

  selectVariant(variant: number, play = false) {
    const { runs } = get()
    player.load(runs?.[variant] ?? null)
    set({ variant, step: 0, status: 'editing', showVictory: false })
    if (play) actions.run()
  },

  /** Défilement ou pas à pas : prépare l'exécution au besoin, puis met en pause. */
  scrub(move: (p: Player) => void) {
    const state = get()
    if (!state.compilation.chunk) return
    if (!state.runs) {
      const runs = runAll(currentRoom(state), state.compilation)
      set({ runs })
      player.load(runs[state.variant])
    }
    player.pause()
    set({ status: 'paused', showVictory: false })
    move(player)
  },

  /** Change la langue sans interrompre la lecture : le code reste le même, seuls les messages sont à refaire. */
  setLocale(locale: Locale) {
    setTexts(locale)
    const state = get()
    if (state.screen.kind !== 'room') return set({ locale })
    const room = currentRoom(state)
    const compilation = compileRoom(room, state.source)
    set({ locale, compilation, runs: state.runs && runAll(room, compilation) })
  },

  setSpeed(speed: number) {
    player.speed = speed
    set({ speed })
  },

  toggleBreakpoint(line: number) {
    const breakpoints = new Set(get().breakpoints)
    if (!breakpoints.delete(line)) breakpoints.add(line)
    player.breakpoints = breakpoints
    set({ breakpoints })
  },

  setBreakpoints(lines: Set<number>) {
    player.breakpoints = lines
    set({ breakpoints: lines })
  },

  hint: () => set({ hints: Math.min(3, get().hints + 1) }),
  highlight: (highlight: Span | null) => set({ highlight }),
  closeVictory: () => set({ showVictory: false }),
  openAll: () => set({ openAll: !get().openAll }),
  toggleMute() {
    const muted = !get().muted
    audio.setMuted(muted)
    set({ muted })
    if (!muted) audio.playTap()
  },
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', actions.sync)
  window.addEventListener('storage', (e) => e.key === KEY && mirror())
  actions.sync()
}
