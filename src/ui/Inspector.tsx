import { useEffect, useMemo, useRef, useState } from 'react'
import { libraryOf } from '../game/runner'
import { actions, currentRoom, useGame, useTexts } from '../game/store'
import { docOf } from '../i18n'
import { toTree, type TreeNode } from '../lang/ast'
import { STANDARD, type Builtin } from '../lang/builtins'
import { disassemble } from '../lang/bytecode'
import { lex } from '../lang/lexer'
import type { Span } from '../lang/source'
import { Prose } from './Prose'

const TABS = ['variables', 'spells', 'compiler'] as const
const STAGES = ['tokens', 'tree', 'bytecode'] as const

/** Survoler un élément du compilateur éclaire le fragment de source dont il vient. */
const linked = (span: Span) => ({
  onMouseEnter: () => actions.highlight(span),
  onMouseLeave: () => actions.highlight(null),
})

export function Inspector({ onExpand }: { onExpand: (wide: boolean) => void }) {
  const t = useTexts()
  const [tab, setTab] = useState<(typeof TABS)[number]>('variables')
  useEffect(() => void onExpand(tab === 'compiler'), [tab, onExpand])
  return (
    <section className="inspector" aria-label={t.inspector.label}>
      <div className="tabs" role="tablist">
        {TABS.map((id) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{t.inspector[id]}</button>
        ))}
      </div>
      <div className="tab-body" role="tabpanel">
        {tab === 'variables' && <Variables />}
        {tab === 'spells' && <Spells />}
        {tab === 'compiler' && <Compiler />}
      </div>
    </section>
  )
}

function Variables() {
  const t = useTexts()
  const run = useGame((s) => s.runs?.[s.variant] ?? null)
  const step = useGame((s) => s.step)
  const status = useGame((s) => s.status)
  const said = useMemo(() => {
    if (!run) return []
    return run.steps.slice(0, step + 1).flatMap((s) => (s.event?.type === 'say' ? [s.event.text] : []))
  }, [run, step])
  const log = useRef<HTMLOListElement>(null)
  useEffect(() => void log.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }), [said.length])

  if (!run || status === 'editing') {
    return <p className="empty">{t.inspector.idle}</p>
  }
  const frames = run.steps[step].frames
  const previous = run.steps[Math.max(0, step - 1)].frames
  return (
    <div className="variables">
      <ol className="frames">
        {frames.map((frame, i) => ({ frame, i })).reverse().map(({ frame, i }) => (
          <li key={i} className={i === frames.length - 1 ? 'current' : ''}>
            <span className="frame-name">{i === 0 ? t.inspector.program : `${frame.name}()`}{i > 0 && <small>{t.inspector.call(i)}</small>}</span>
            {frame.variables.length === 0 && <span className="no-variable">{t.inspector.noVariable}</span>}
            {frame.variables.map((v, k) => {
              const before = previous[i]?.variables.find((p, j) => p.name === v.name && j === k)?.value
              return (
                <span key={`${v.name}${k}`} className={`variable ${before !== v.value ? 'changed' : ''}`}>
                  <b>{v.name}</b> {v.value}
                </span>
              )
            })}
          </li>
        ))}
      </ol>
      {said.length > 0 && (
        <div className="log">
          <h3>{t.inspector.said}</h3>
          <ol ref={log}>{said.slice(-200).map((text, i) => <li key={i}>{text}</li>)}</ol>
        </div>
      )}
    </div>
  )
}

function Spells() {
  const t = useTexts()
  const room = useGame(currentRoom)
  const usesLists = useMemo(() => lex(room.broken).tokens.some(({ text }) => text === '[' || STANDARD.some((b) => b.name === text)), [room])
  const list = (items: Builtin[]) => (
    <dl>
      {items.map((b) => (
        <div key={b.name}>
          <dt>{b.usage}</dt>
          <dd><Prose>{docOf(b.name)}</Prose></dd>
        </div>
      ))}
    </dl>
  )
  return (
    <div className="spells">
      {list(libraryOf(room).builtins)}
      {usesLists && <><h3>{t.inspector.standard}</h3>{list(STANDARD)}</>}
      <h3>{t.inspector.memoTitle}</h3>
      <pre>{t.inspector.memo}</pre>
    </div>
  )
}

function Compiler() {
  const t = useTexts()
  const [stage, setStage] = useState<(typeof STAGES)[number]>('bytecode')
  useEffect(() => () => actions.highlight(null), [stage])
  return (
    <div className="compiler">
      <div className="stages" role="tablist" aria-label={t.inspector.stages}>
        {STAGES.map((id) => (
          <button key={id} role="tab" aria-selected={stage === id} onClick={() => setStage(id)}>{t.inspector[id]}</button>
        ))}
      </div>
      {stage === 'tokens' && <Tokens />}
      {stage === 'tree' && <Tree />}
      {stage === 'bytecode' && <Bytecode />}
    </div>
  )
}

function Tokens() {
  const { lexed } = useGame((s) => s.compilation)
  const lines = useMemo(() => {
    const out: (typeof lexed.tokens)[] = [[]]
    for (const token of lexed.tokens) {
      if (token.kind === 'newline') out.push([])
      else if (token.kind !== 'eof') out.at(-1)!.push(token)
    }
    return out.filter((line) => line.length > 0)
  }, [lexed])
  return (
    <div className="tokens">
      {lines.map((line, i) => (
        <div key={i}>{line.map((t) => <span key={t.span.start} className={`token token-${t.kind}`} {...linked(t.span)}>{t.text}</span>)}</div>
      ))}
    </div>
  )
}

function Tree() {
  const { program } = useGame((s) => s.compilation)
  const root = useMemo(() => toTree(program), [program])
  return <ul className="tree"><Branch node={root} /></ul>
}

function Branch({ node }: { node: TreeNode }) {
  const label = <span {...linked(node.span)}>{node.label}{node.detail && <b>{node.detail}</b>}</span>
  if (node.children.length === 0) return <li className="leaf">{label}</li>
  return (
    <li>
      <details open>
        <summary>{label}</summary>
        <ul>{node.children.map((child, i) => <Branch key={i} node={child} />)}</ul>
      </details>
    </li>
  )
}

function Bytecode() {
  const t = useTexts()
  const { chunk } = useGame((s) => s.compilation)
  const current = useGame((s) => (s.status === 'editing' ? null : s.runs?.[s.variant].steps[s.step] ?? null))
  const listing = useMemo(() => chunk?.functions.map((fn) => ({ fn, code: disassemble(chunk, fn) })) ?? [], [chunk])
  const active = useRef<HTMLTableRowElement>(null)
  useEffect(() => void active.current?.scrollIntoView({ block: 'nearest' }), [current])
  if (!chunk) return <p className="empty">{t.inspector.noBytecode}</p>
  return (
    <div className="bytecode">
      <p className="machine">
        <span>{t.inspector.stack}</span>
        <code>{current && current.stack.length > 0 ? current.stack.join('  ') : t.inspector.empty}</code>
        <span>{current ? t.inspector.cycles(current.cycles) : t.inspector.bytes(listing.reduce((n, l) => n + l.fn.code.length, 0))}</span>
      </p>
      {listing.map(({ fn, code }, index) => (
        <table key={index}>
          <caption>{index === 0 ? t.inspector.program : fn.name}</caption>
          <tbody>
            {code.map((instruction) => {
              const isActive = current?.fn === index && current.ip === instruction.offset
              return (
                <tr key={instruction.offset} ref={isActive ? active : undefined} className={isActive ? 'active' : ''} title={t.messages.ops[instruction.op]} {...linked(instruction.span)}>
                  <td>{instruction.offset}</td>
                  <td>{instruction.op}</td>
                  <td>{instruction.note}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ))}
    </div>
  )
}
