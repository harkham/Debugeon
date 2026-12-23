import { correction, generate } from 'lean-qr'
import { toSvgPath } from 'lean-qr/extras/svg'
import { useEffect, useRef, useState } from 'react'
import { encode, programsOf } from '../game/save'
import { toHash, useGame, useTexts } from '../game/store'

/** Longueur maximale d'une partie : dans un lien que les messageries acceptent, puis dans un code qu'un téléphone lit sur un écran. */
const LINK_LIMIT = 8000
const QR_LIMIT = 800

interface Shared {
  link: string
  /** Faux si les programmes n'y tiennent pas. */
  complete: boolean
  qr: { path: string; size: number; complete: boolean }
}

async function share(): Promise<Shared> {
  const progress = useGame.getState()
  const linkOf = (code: string) => new URL(toHash({ kind: 'save', code }), location.href).href
  const [full, short] = await Promise.all([encode(progress, LINK_LIMIT), encode(progress, QR_LIMIT)])
  const bitmap = generate(linkOf(short.code), { minCorrectionLevel: correction.L })
  return {
    link: linkOf(full.code), complete: full.complete,
    qr: { path: toSvgPath(bitmap), size: bitmap.size, complete: short.complete },
  }
}

export function Share({ onClose }: { onClose: () => void }) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const captures = useGame((s) => s.captures)
  const sources = useGame((s) => s.sources)
  const [shared, setShared] = useState<Shared | null>(null)
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle')

  useEffect(() => void share().then(setShared), [])
  useEffect(() => {
    if (!shared) return
    dialog.current!.showModal()
    // Sinon le navigateur choisit le champ du lien, qui vient avant.
    button.current!.focus()
  }, [shared])
  if (!shared) return null

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shared.link)
      setCopy('done')
    } catch {
      field.current?.select()
      setCopy('failed')
    }
  }

  return (
    <dialog ref={dialog} className="sheet share" onClose={onClose} aria-labelledby="share-title">
      <div className="tray">
        <div className="qr-label">
          {/* Quatre modules de marge : la norme les demande pour que le code soit reconnu. */}
          <svg viewBox={`-4 -4 ${shared.qr.size + 8} ${shared.qr.size + 8}`} role="img" aria-label={t.share.qr}>
            <path d={shared.qr.path} />
          </svg>
        </div>
      </div>
      <div className="sheet-copy">
        <h2 id="share-title">{t.share.title}</h2>
        <p>{t.share.about}</p>
        <p className="contents">{t.share.contents(Object.keys(captures).length, programsOf({ sources }).length)}</p>
        {!shared.complete ? <p>{t.share.linkPartial}</p> : !shared.qr.complete && <p>{t.share.qrPartial}</p>}
        <p>{t.share.snapshot}</p>
        <input ref={field} className="link-field" readOnly value={shared.link} aria-label={t.share.link} onFocus={(e) => e.currentTarget.select()} />
        <p className="copy-failed" role="status">{copy === 'failed' && t.share.copyFailed}</p>
        <div className="actions">
          <button ref={button} className="slab primary" onClick={copyLink}>
            <span aria-live="polite">{copy === 'done' ? t.share.copied : t.share.copy}</span>
          </button>
          <button className="slab" onClick={() => dialog.current?.close()}>{t.share.close}</button>
        </div>
      </div>
    </dialog>
  )
}
