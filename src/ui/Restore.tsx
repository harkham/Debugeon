import { useEffect, useMemo, useRef, useState } from 'react'
import { decode, merge, programsOf, type Progress } from '../game/save'
import { actions, useGame, useTexts } from '../game/store'

/** Une partie arrive par un lien. Rien n'est ajouté sans accord : le lien peut venir de quelqu'un d'autre. */
export function Restore({ code }: { code: string }) {
  const t = useTexts()
  const dialog = useRef<HTMLDialogElement>(null)
  const solved = useGame((s) => s.solved)
  const sources = useGame((s) => s.sources)
  const openAll = useGame((s) => s.openAll)
  /** `null` : le lien est illisible. */
  const [received, setReceived] = useState<Progress | null>()
  const merged = useMemo(() => received && merge({ solved, sources, openAll }, received), [received, solved, sources, openAll])

  useEffect(() => {
    let cancelled = false
    decode(code).catch(() => null).then((progress) => !cancelled && setReceived(progress))
    return () => {
      cancelled = true
    }
  }, [code])
  useEffect(() => {
    if (received !== undefined) dialog.current?.showModal()
  }, [received])

  if (received === undefined) return null
  const leave = () => actions.leaveSave()
  if (!received || !merged) {
    return (
      <dialog ref={dialog} className="sheet small-sheet" onClose={leave} aria-labelledby="restore-title">
        <div className="sheet-copy">
          <h2 id="restore-title">{t.restore.unreadable}</h2>
          <p>{t.restore.retry}</p>
          <div className="actions"><button className="slab primary" autoFocus onClick={leave}>{t.restore.close}</button></div>
        </div>
      </dialog>
    )
  }
  const empty = !Object.keys(solved).length && !programsOf({ sources }).length
  const [rooms, programs] = [Object.keys(received.solved).length, programsOf(received).length]
  return (
    <dialog ref={dialog} className="sheet small-sheet" onClose={leave} aria-labelledby="restore-title">
      <div className="sheet-copy">
        <h2 id="restore-title">{merged.changed ? t.restore.title : t.restore.nothingNew}</h2>
        {rooms + programs > 0 && <p className="contents">{t.share.contents(rooms, programs)}</p>}
        {!merged.changed ? <p>{t.restore.already}</p> : !empty && <p>{t.restore.joins}</p>}
        {merged.replaced.length > 0 && <p>{t.restore.replaces(merged.replaced.map((id) => t.rooms[id].title).join(', '))}</p>}
        <div className="actions">
          {merged.changed ? (
            <>
              <button className="slab primary" autoFocus onClick={() => actions.leaveSave(merged.progress)}>{empty ? t.restore.accept : t.restore.add}</button>
              <button className="slab" onClick={leave}>{t.restore.refuse}</button>
            </>
          ) : <button className="slab primary" autoFocus onClick={leave}>{t.restore.close}</button>}
        </div>
      </div>
    </dialog>
  )
}
