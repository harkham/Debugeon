import { useEffect, useMemo, useRef } from 'react'
import en from '../../docs/elytra.md?raw'
import fr from '../../docs/elytra.fr.md?raw'
import { libraryOf } from '../game/runner'
import { currentRoom, useGame, useTexts } from '../game/store'
import { SPELLS } from '../game/world'
import type { Locale } from '../i18n'
import { Code } from './Code'
import { sections, type Block } from './markdown'
import { Prose } from './Prose'

const PAGES: Record<Locale, string> = { en, fr }

/** La doc du langage, à côté du code : on la lit sans quitter son programme des yeux. */
export function Guide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTexts()
  const locale = useGame((s) => s.locale)
  const room = useGame(currentRoom)
  const dialog = useRef<HTMLDialogElement>(null)
  const [intro, ...chapters] = useMemo(() => sections(PAGES[locale]), [locale])
  // Un sort que la salle n'ouvre pas ne peut pas s'écrire ici.
  const closed = useMemo(() => {
    const available = new Set(libraryOf(room).builtins.map((b) => b.name))
    return new Set(Object.values(SPELLS).filter((b) => !available.has(b.name)).map((b) => `\`${b.usage}\``))
  }, [room])

  useEffect(() => {
    if (!open) return dialog.current!.close()
    // Sur un petit écran, le panneau couvre tout : le reste ne doit plus répondre.
    if (matchMedia('(max-width: 900px), (max-height: 560px)').matches) dialog.current!.showModal()
    else dialog.current!.show()
  }, [open])

  return (
    <dialog ref={dialog} className="guide" aria-labelledby="guide-title" onClose={onClose} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <header>
        <h2 id="guide-title">{intro.title}</h2>
        <button className="slab" onClick={onClose}>{t.guide.close}</button>
      </header>
      <div className="guide-body">
        {/* Le premier bloc de la page mène à l'autre langue, que le jeu change déjà avec un bouton. */}
        {intro.blocks.slice(1).map((block, i) => <Content key={i} block={block} />)}
        {chapters.map(({ title, blocks }, i) => (
          <details key={i}>
            <summary><h3>{title}</h3></summary>
            {blocks.map((block, k) => <Content key={k} block={block} hidden={closed} />)}
          </details>
        ))}
      </div>
    </dialog>
  )
}

/** Une phrase, avec ses mots importants en gras. */
const Rich = ({ children }: { children: string }) =>
  children.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <strong key={i}><Prose>{part}</Prose></strong> : <Prose key={i}>{part}</Prose>))

function Content({ block, hidden }: { block: Block; hidden?: Set<string> }) {
  switch (block.kind) {
    case 'text': return <p><Rich>{block.text}</Rich></p>
    case 'code': return <Code source={block.source} />
    case 'list': return <ul>{block.items.map((item, i) => <li key={i}><Rich>{item}</Rich></li>)}</ul>
    case 'table': return (
      <table>
        <thead><tr>{block.head.map((cell, i) => <th key={i}>{cell}</th>)}</tr></thead>
        <tbody>
          {block.rows.filter(([first]) => !hidden?.has(first)).map((row, i) => (
            <tr key={i}>{row.map((cell, k) => <td key={k}><Rich>{cell}</Rich></td>)}</tr>
          ))}
        </tbody>
      </table>
    )
  }
}
