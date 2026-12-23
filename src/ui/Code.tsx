import { Fragment } from 'react'
import { DIRECTIONS, SPELLS } from '../game/world'
import { STANDARD } from '../lang/builtins'
import { lex } from '../lang/lexer'

const SPELL_NAMES = new Set([...Object.keys(SPELLS), ...STANDARD.map((b) => b.name)])
const CONSTANTS = new Set(DIRECTIONS.map((d) => d.name))

/** Extrait de programme coloré, en lecture seule. */
export function Code({ source, line }: { source: string; line?: number }) {
  const { tokens, comments } = lex(source)
  const all = [...tokens, ...comments].filter((t) => t.kind !== 'newline' && t.kind !== 'eof').sort((a, b) => a.span.start - b.span.start)
  let offset = 0
  return (
    <pre className="code">
      {source.trimEnd().split('\n').map((text, i) => {
        const start = offset
        offset += text.length + 1
        const inside = all.filter((t) => t.span.start >= start && t.span.end <= start + text.length)
        let cursor = start
        return (
          <div key={i} className={line === i + 1 ? 'on' : ''}>
            {inside.map((t, k) => {
              const gap = source.slice(cursor, t.span.start)
              cursor = t.span.end
              const called = all[all.indexOf(t) + 1]?.text === '('
              const kind = t.kind === 'ident' ? (called ? (SPELL_NAMES.has(t.text) ? 'spell' : 'call') : CONSTANTS.has(t.text) ? 'constant' : 'plain') : t.kind
              return <Fragment key={k}>{gap}<span className={`tk-${kind}`}>{source.slice(t.span.start, t.span.end)}</span></Fragment>
            })}
            {inside.length === 0 && ' '}
          </div>
        )
      })}
    </pre>
  )
}
