import { programsOf } from '../game/save'
import { useGame, useTexts } from '../game/store'

/** Dit où est la partie, ou prévient que le navigateur ne la garde pas. */
export function SavedNote() {
  const t = useTexts()
  const stored = useGame((s) => s.stored)
  const started = useGame((s) => Object.keys(s.solved).length > 0 || programsOf(s).length > 0)
  return started && <p className={`saved-note ${stored ? '' : 'lost'}`} role="status">{stored ? t.share.kept : t.share.notKept}</p>
}
