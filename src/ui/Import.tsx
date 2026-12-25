import { useEffect, useRef, useState, type FormEvent } from 'react'
import { actions, parseLink, useTexts } from '../game/store'

/** Colle le lien d'une partie. La suite est la même que si on l'avait ouvert : rien n'est ajouté sans accord. */
export function Import({ onClose }: { onClose: () => void }) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const [wrong, setWrong] = useState(false)

  useEffect(() => {
    dialog.current!.showModal()
    field.current!.focus()
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const screen = parseLink(field.current!.value)
    if (!screen) {
      setWrong(true)
      field.current!.focus()
      return
    }
    dialog.current!.close()
    actions.go(screen)
  }

  return (
    <dialog ref={dialog} className="sheet small-sheet" onClose={onClose} aria-labelledby="import-title">
      <form className="sheet-copy" onSubmit={submit}>
        <h2 id="import-title">{t.import.title}</h2>
        <p id="import-about">{t.import.about}</p>
        <input
          ref={field} className="link-field" type="text" inputMode="url" autoComplete="off" spellCheck={false} aria-label={t.share.link}
          aria-describedby="import-about import-wrong" aria-invalid={wrong} onChange={() => setWrong(false)}
        />
        <p className="copy-failed" id="import-wrong" role="status">{wrong && t.import.wrong}</p>
        <div className="actions">
          <button className="slab primary" type="submit">{t.import.accept}</button>
          <button className="slab" type="button" onClick={() => dialog.current?.close()}>{t.share.close}</button>
        </div>
      </form>
    </dialog>
  )
}
