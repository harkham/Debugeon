import {
  acceptCompletion, autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, type CompletionContext,
} from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentLess, indentMore } from '@codemirror/commands'
import { bracketMatching, indentService, indentUnit } from '@codemirror/language'
import { setDiagnostics } from '@codemirror/lint'
import { EditorState, Prec, RangeSet, RangeSetBuilder, StateEffect, StateField, type Extension } from '@codemirror/state'
import {
  Decoration, drawSelection, EditorView, gutter, GutterMarker, highlightActiveLine, hoverTooltip, keymap, lineNumbers,
  ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate,
} from '@codemirror/view'
import { docOf, t } from '../i18n'
import type { Compilation, Library } from '../lang'
import { STANDARD } from '../lang/builtins'
import { KEYWORDS, lex } from '../lang/lexer'
import { fragments, type Diagnostic, type Span } from '../lang/source'
import { showType } from '../lang/types'
import { isTouch } from './KeyBar'

/** Ce que l'éditeur doit savoir du jeu. */
export interface EditorBridge {
  library: Required<Library>
  compilation: () => Compilation
  onChange: (source: string) => void
  onRun: () => void
  onBreakpoint: (line: number) => void
}

export interface Execution {
  span: Span
  line: number
  mood: 'run' | 'fault'
  /** Valeurs affichées en bout de ligne. */
  note: string
}

export const setExecution = StateEffect.define<Execution | null>()
export const setHighlight = StateEffect.define<Span | null>()
export const setBreakpoints = StateEffect.define<Set<number>>()
export const setPatched = StateEffect.define<Set<number>>()

class NoteWidget extends WidgetType {
  constructor(private text: string) { super() }
  eq(other: NoteWidget) { return other.text === this.text }
  toDOM() {
    const node = document.createElement('span')
    node.className = 'cm-value-note'
    node.textContent = this.text
    node.setAttribute('aria-hidden', 'true')
    return node
  }
}

const clampSpan = (span: Span, length: number) => ({ from: Math.min(span.start, length), to: Math.min(span.end, length) })

const executionField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    if (tr.docChanged) value = Decoration.none
    for (const effect of tr.effects) {
      if (!effect.is(setExecution)) continue
      if (!effect.value) {
        value = Decoration.none
        continue
      }
      const { span, line, mood, note } = effect.value
      const { doc } = tr.state
      if (line > doc.lines) return Decoration.none
      const at = doc.line(line)
      const { from, to } = clampSpan(span, doc.length)
      const ranges = [Decoration.line({ class: `cm-exec-line cm-exec-${mood}` }).range(at.from)]
      if (to > from) ranges.push(Decoration.mark({ class: `cm-exec-span cm-exec-span-${mood}` }).range(from, to))
      if (note) ranges.push(Decoration.widget({ widget: new NoteWidget(note), side: 1 }).range(at.to))
      value = Decoration.set(ranges, true)
    }
    return value
  },
  provide: (field) => EditorView.decorations.from(field),
})

const highlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    if (tr.docChanged) value = Decoration.none
    for (const effect of tr.effects) {
      if (!effect.is(setHighlight)) continue
      const range = effect.value && clampSpan(effect.value, tr.state.doc.length)
      value = range && range.to > range.from ? Decoration.set([Decoration.mark({ class: 'cm-linked' }).range(range.from, range.to)]) : Decoration.none
    }
    return value
  },
  provide: (field) => EditorView.decorations.from(field),
})

const breakpointField = StateField.define<Set<number>>({
  create: () => new Set(),
  update: (value, tr) => tr.effects.reduce((v, e) => (e.is(setBreakpoints) ? e.value : v), value),
})
const patchedField = StateField.define<Set<number>>({
  create: () => new Set(),
  update: (value, tr) => tr.effects.reduce((v, e) => (e.is(setPatched) ? e.value : v), value),
})

class Dot extends GutterMarker {
  constructor(private className: string) { super() }
  toDOM() {
    const node = document.createElement('span')
    node.className = this.className
    return node
  }
}
const markers = (field: StateField<Set<number>>, marker: GutterMarker) => (view: EditorView) => {
  const lines = [...view.state.field(field)].filter((n) => n <= view.state.doc.lines).sort((a, b) => a - b)
  return RangeSet.of(lines.map((n) => marker.range(view.state.doc.line(n).from)))
}

const highlighter = ({ library }: EditorBridge) => {
  const spells = new Set([...library.builtins, ...STANDARD].map((b) => b.name))
  const constants = new Set(library.constants.map((c) => c.name))
  const mark = (name: string) => Decoration.mark({ class: `tk-${name}` })
  const marks = Object.fromEntries(['keyword', 'number', 'string', 'comment', 'spell', 'call', 'constant', 'operator'].map((n) => [n, mark(n)]))
  const paint = (view: EditorView): DecorationSet => {
    const { tokens, comments } = lex(view.state.doc.toString())
    const builder = new RangeSetBuilder<Decoration>()
    const all = [...tokens, ...comments].sort((a, b) => a.span.start - b.span.start)
    all.forEach((token, i) => {
      if (token.span.end === token.span.start || token.kind === 'newline') return
      let name: string | null = token.kind
      if (token.kind === 'symbol') name = /[-+*/%<>=!]/.test(token.text) ? 'operator' : null
      if (token.kind === 'ident') {
        const called = all[i + 1]?.text === '('
        name = called ? (spells.has(token.text) ? 'spell' : 'call') : constants.has(token.text) ? 'constant' : null
      }
      if (name) builder.add(token.span.start, token.span.end, marks[name])
    })
    return builder.finish()
  }
  return ViewPlugin.fromClass(class {
    decorations: DecorationSet
    constructor(view: EditorView) { this.decorations = paint(view) }
    update(u: ViewUpdate) { if (u.docChanged) this.decorations = paint(u.view) }
  }, { decorations: (plugin) => plugin.decorations })
}

/** Profondeur d'accolades juste avant une position. */
const depthAt = (text: string) => lex(text).tokens.reduce((d, t) => d + (t.text === '{' ? 1 : t.text === '}' ? -1 : 0), 0)

const indentation: Extension = [
  indentUnit.of('  '),
  indentService.of((context, pos) => {
    const before = context.state.doc.sliceString(0, pos)
    const rest = context.state.doc.lineAt(pos).text.trimStart()
    return Math.max(0, depthAt(before) - (rest.startsWith('}') ? 1 : 0)) * 2
  }),
  EditorView.inputHandler.of((view, from, to, text) => {
    if (text !== '}') return false
    const line = view.state.doc.lineAt(from)
    if (line.text.slice(0, from - line.from).trim() !== '' || line.text.slice(to - line.from).trim() !== '') return false
    const indent = '  '.repeat(Math.max(0, depthAt(view.state.doc.sliceString(0, line.from)) - 1))
    view.dispatch({ changes: { from: line.from, to: line.to, insert: `${indent}}` }, selection: { anchor: line.from + indent.length + 1 }, userEvent: 'input.type' })
    return true
  }),
]

/** Phrase où le code cité, entre accents graves, s'affiche comme du code. */
function prose(text: string, tag = 'p'): HTMLElement {
  const node = document.createElement(tag)
  fragments(text).forEach((part, i) => {
    if (i % 2 === 0) return node.append(part)
    node.append(Object.assign(document.createElement('code'), { textContent: part }))
  })
  return node
}

const completions = (bridge: EditorBridge) => (context: CompletionContext) => {
  const word = context.matchBefore(/[\p{L}_][\p{L}\p{N}_]*/u)
  if (!word || (word.from === word.to && !context.explicit)) return null
  if (/#[^\n]*$/.test(context.state.doc.lineAt(context.pos).text.slice(0, context.pos - context.state.doc.lineAt(context.pos).from))) return null
  const { lexed } = bridge.compilation()
  const names = new Set(lexed.tokens.filter((t) => t.kind === 'ident' && t.span.end !== context.pos).map((t) => t.text))
  const builtins = [...bridge.library.builtins, ...STANDARD]
  const { constants } = bridge.library
  for (const known of [...builtins, ...constants]) names.delete(known.name)
  return {
    from: word.from,
    validFor: /^[\p{L}\p{N}_]*$/u,
    options: [
      ...builtins.map((b) => {
        const empty = b.usage.endsWith('()')
        return {
          label: b.name, type: 'function', detail: b.usage.slice(b.name.length), info: () => prose(docOf(b.name)), boost: 2,
          apply: (view: EditorView, _: unknown, from: number, to: number) => view.dispatch({
            changes: { from, to, insert: `${b.name}()` }, selection: { anchor: from + b.name.length + (empty ? 2 : 1) },
          }),
        }
      }),
      ...KEYWORDS.map((label) => ({ label, type: 'keyword' })),
      ...constants.map((c) => ({ label: c.name, type: 'constant' })),
      ...[...names].map((label) => ({ label, type: 'variable' })),
    ],
  }
}

const hover = (bridge: EditorBridge) => hoverTooltip((_, pos) => {
  const compilation = bridge.compilation()
  const token = compilation.lexed.tokens.find((t) => t.kind === 'ident' && t.span.start <= pos && pos <= t.span.end)
  if (!token) return null
  let title = ''
  let doc = ''
  const builtin = [...bridge.library.builtins, ...STANDARD].find((b) => b.name === token.text)
  const fn = compilation.checked?.functions.get(token.text)
  if (builtin) {
    title = builtin.usage
    doc = docOf(builtin.name)
  } else if (fn) {
    title = `${fn.name}(${fn.params.map((p) => t.editor.typed(p.name, showType(p.type))).join(', ')})`
    doc = t.editor.returns(showType(fn.signature.result))
  } else {
    for (const [node, variable] of compilation.checked?.variables ?? []) {
      const { nameSpan, span } = node as { nameSpan?: Span; span: Span }
      const at = nameSpan ?? span
      if (at.start === token.span.start && variable.name === token.text) {
        title = t.editor.typed(variable.name, showType(variable.type))
        doc = variable.global ? t.editor.global : t.editor.local
      }
    }
  }
  if (!title) return null
  return {
    pos: token.span.start, end: token.span.end, above: true,
    create: () => {
      const dom = document.createElement('div')
      dom.className = 'cm-doc'
      const code = document.createElement('code')
      code.textContent = title
      dom.append(code, prose(doc))
      return { dom }
    },
  }
}, { hoverTime: 250 })

export function showDiagnostics(view: EditorView, diagnostics: Diagnostic[]) {
  const { length } = view.state.doc
  view.dispatch(setDiagnostics(view.state, diagnostics.map((d) => {
    const { from, to } = clampSpan(d.span, length)
    return { from: from === to ? Math.max(0, from - 1) : from, to, severity: d.severity, message: d.message, renderMessage: () => {
      const node = prose(d.message, 'div')
      if (d.help) node.append(prose(d.help))
      return node
    } }
  })))
}

export function editorExtensions(bridge: EditorBridge): Extension[] {
  return [
    history(), drawSelection(), highlightActiveLine(), bracketMatching(), closeBrackets(), indentation,
    lineNumbers({ domEventHandlers: { mousedown: (view, block) => (bridge.onBreakpoint(view.state.doc.lineAt(block.from).number), true) } }),
    breakpointField, patchedField, executionField, highlightField,
    gutter({ class: 'cm-breaks', markers: markers(breakpointField, new Dot('break-dot')), lineMarkerChange: (u) => u.startState.field(breakpointField) !== u.state.field(breakpointField),
      domEventHandlers: { mousedown: (view, block) => (bridge.onBreakpoint(view.state.doc.lineAt(block.from).number), true) } }),
    gutter({ class: 'cm-patched', markers: markers(patchedField, new Dot('patch-bar')), lineMarkerChange: (u) => u.startState.field(patchedField) !== u.state.field(patchedField) }),
    highlighter(bridge),
    autocompletion({ override: [completions(bridge)], icons: false }),
    hover(bridge),
    Prec.highest(keymap.of([
      { key: 'Mod-Enter', run: () => (bridge.onRun(), true) },
      { key: 'Tab', run: acceptCompletion },
    ])),
    keymap.of([
      ...closeBracketsKeymap, ...completionKeymap, ...historyKeymap, ...defaultKeymap,
      // Échap puis Tab quitte l'éditeur au clavier ; sinon Tab indente.
      { key: 'Tab', run: indentMore, shift: indentLess },
    ]),
    EditorState.tabSize.of(2),
    EditorView.lineWrapping,
    // La rangée de signes ne doit pas cacher la ligne que l'on écrit.
    EditorView.scrollMargins.of((view) => (view.hasFocus && isTouch() ? { bottom: 64 } : null)),
    // Une fonction : l'étiquette suit la langue, relue à chaque mise à jour.
    EditorView.contentAttributes.of(() => ({ 'aria-label': t.editor.label, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' })),
    EditorView.updateListener.of((u) => { if (u.docChanged) bridge.onChange(u.state.doc.toString()) }),
  ]
}
