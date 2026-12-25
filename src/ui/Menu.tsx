import { programsOf } from '../game/save'
import { actions, useGame, useTexts } from '../game/store'
import { LOCALES, TEXTS } from '../i18n'
import { RoomsButton } from './Rooms'

export function Menu({ onShare }: { onShare: () => void }) {
  const t = useTexts()
  const started = useGame((s) => Object.keys(s.solved).length > 0 || programsOf(s).length > 0)
  return (
    <div className="menu">
      <HomeButton />
      <RoomsButton />
      {started && (
        <button className="slab" onClick={onShare}>
          <span className="when-wide">{t.share.open}</span>
          <span className="when-narrow">{t.share.openShort}</span>
        </button>
      )}
      <LanguageButton />
      <SoundButton />
    </div>
  )
}

export function HomeButton() {
  const { home } = useTexts().app
  return (
    <button className="slab icon" aria-label={home} title={home} onClick={() => actions.go({ kind: 'title' })}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.5L12 4l8.5 7.5M6 10v10h12V10M10 20v-6h4v6" strokeLinejoin="round" /></svg>
    </button>
  )
}

/** Propose l'autre langue, sous le nom que lui donnent ceux qui la parlent. */
export function LanguageButton({ full = false }: { full?: boolean }) {
  const locale = useGame((s) => s.locale)
  const next = LOCALES[(LOCALES.indexOf(locale) + 1) % LOCALES.length]
  const name = TEXTS[next].language
  return (
    <button className={full ? 'slab' : 'slab icon'} lang={next} aria-label={name} title={full ? undefined : name} onClick={() => actions.setLocale(next)}>
      {full ? name : next.toUpperCase()}
    </button>
  )
}

export function SoundButton() {
  const t = useTexts()
  const muted = useGame((s) => s.muted)
  const label = muted ? t.app.unmute : t.app.mute
  return (
    <button className="slab icon" onClick={actions.toggleMute} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {muted ? <path d="M16 9l5 6m0-6l-5 6" /> : <path d="M16 9q2 3 0 6M18.5 6.5q4 5.5 0 11" />}
      </svg>
    </button>
  )
}
