import { messages } from './messages'
import type { Span } from './source'

export type BinaryOp = '+' | '-' | '*' | '/' | '%' | '==' | '!=' | '<' | '<=' | '>' | '>='

export type Expr =
  | { kind: 'number'; value: number; span: Span }
  | { kind: 'bool'; value: boolean; span: Span }
  | { kind: 'text'; value: string; span: Span }
  | { kind: 'name'; name: string; span: Span }
  | { kind: 'list'; items: Expr[]; span: Span }
  | { kind: 'unary'; op: '-' | 'not'; operand: Expr; span: Span }
  | { kind: 'binary'; op: BinaryOp; left: Expr; right: Expr; span: Span }
  | { kind: 'logical'; op: 'and' | 'or'; left: Expr; right: Expr; span: Span }
  | { kind: 'call'; callee: string; calleeSpan: Span; args: Expr[]; span: Span }
  | { kind: 'index'; target: Expr; index: Expr; span: Span }

export type NameExpr = Extract<Expr, { kind: 'name' }>
export type IndexExpr = Extract<Expr, { kind: 'index' }>
export type CallExpr = Extract<Expr, { kind: 'call' }>

export interface Block {
  kind: 'block'
  body: Stmt[]
  span: Span
}

export interface Param {
  name: string
  span: Span
}

export type Stmt =
  | { kind: 'let'; name: string; nameSpan: Span; value: Expr; span: Span }
  /** `x++` porte la valeur 1, comme `x += 1`. */
  | { kind: 'assign'; op: '=' | '+=' | '-=' | '++' | '--'; target: NameExpr | IndexExpr; value: Expr; span: Span }
  | { kind: 'if'; test: Expr; then: Block; otherwise: Block | null; span: Span }
  | { kind: 'while'; test: Expr; body: Block; span: Span }
  | { kind: 'range'; name: string; nameSpan: Span; from: Expr; to: Expr; body: Block; span: Span }
  | { kind: 'each'; name: string; nameSpan: Span; list: Expr; body: Block; span: Span }
  | { kind: 'function'; name: string; nameSpan: Span; params: Param[]; body: Block; span: Span }
  | { kind: 'return'; value: Expr | null; span: Span }
  | { kind: 'break'; span: Span }
  | { kind: 'continue'; span: Span }
  | { kind: 'expr'; expr: Expr; span: Span }

export type FunctionStmt = Extract<Stmt, { kind: 'function' }>

export interface Program {
  kind: 'program'
  body: Stmt[]
  span: Span
}

export type Node = Program | Block | Stmt | Expr

/** Vue uniforme de l'arbre, pour l'inspecteur : un libellé et des enfants. */
export interface TreeNode {
  label: string
  detail?: string
  span: Span
  children: TreeNode[]
}

export function toTree(node: Node): TreeNode {
  // Une instruction-expression n'apporte rien à la lecture de l'arbre.
  if (node.kind === 'expr') return toTree(node.expr)
  const make = (children: Node[], detail?: string): TreeNode => ({
    label: messages.nodes[node.kind], detail, span: node.span, children: children.map(toTree),
  })
  switch (node.kind) {
    case 'program': case 'block': return make(node.body)
    case 'let': return make([node.value], node.name)
    case 'assign': return make([node.target, node.value], node.op)
    case 'if': return make(node.otherwise ? [node.test, node.then, node.otherwise] : [node.test, node.then])
    case 'while': return make([node.test, node.body])
    case 'range': return make([node.from, node.to, node.body], node.name)
    case 'each': return make([node.list, node.body], node.name)
    case 'function': return make([node.body], `${node.name}(${node.params.map((p) => p.name).join(', ')})`)
    case 'return': return make(node.value ? [node.value] : [])
    case 'break': case 'continue': return make([])
    case 'number': case 'bool': return make([], String(node.value))
    case 'text': return make([], `"${node.value}"`)
    case 'name': return make([], node.name)
    case 'list': return make(node.items)
    case 'unary': return make([node.operand], node.op)
    case 'binary': case 'logical': return make([node.left, node.right], node.op)
    case 'call': return make(node.args, node.callee)
    case 'index': return make([node.target, node.index])
  }
}
