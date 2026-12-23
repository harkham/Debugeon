import { ROOMS } from '../game/rooms'
import { programsOf } from '../game/save'
import { actions, useGame, useTexts } from '../game/store'
import { LOCALES, TEXTS } from '../i18n'

export function Menu({ onShare }: { onShare: () => void }) {
  const t = useTexts()
  const openAll = useGame((s) => s.openAll)
  const count = useGame((s) => Object.keys(s.captures).length)
  const started = useGame((s) => count > 0 || programsOf(s).length > 0)
  return (
    <div className="menu">
      <button className="slab" onClick={() => actions.go({ kind: 'collection' })}>
        <span className="when-wide">{t.map.collection}</span>
        <svg className="when-narrow bug-icon" viewBox="0 0 24 24" role="img" aria-label={t.map.collection}>
          <path d="M12 8c3.4 0 5 2.6 5 6s-2 6.5-5 6.5S7 17.4 7 14s1.6-6 5-6zM9.3 7a2.7 2.7 0 0 1 5.4 0z" fill="currentColor" />
          <path d="M7.5 11L4 8.5M7 14.5H3M8 18l-3.5 2.5M16.5 11L20 8.5M17 14.5h4M16 18l3.5 2.5" />
        </svg>
        {' '}<b>{count}/{ROOMS.length}</b>
      </button>
      <button className="slab" aria-pressed={openAll} onClick={actions.openAll}>
        <span className="when-wide">{openAll ? t.map.closeAll : t.map.openAll}</span>
        <span className="when-narrow">{openAll ? t.map.closeShort : t.map.openShort}</span>
      </button>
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
