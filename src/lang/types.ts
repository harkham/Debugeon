import { messages } from './messages'

/** Types d'Elytra et unification (Hindley-Milner, sans généralisation des fonctions utilisateur). */
export type Type =
  | { kind: 'atom'; name: 'number' | 'boolean' | 'text' | 'nothing' | 'direction' }
  | { kind: 'list'; of: Type }
  | TypeVar

export interface TypeVar {
  kind: 'var'
  id: number
  /** Type auquel la variable a été liée par l'unification. */
  bound: Type | null
}

export interface Signature {
  params: Type[]
  result: Type
}

export const NUMBER: Type = { kind: 'atom', name: 'number' }
export const BOOL: Type = { kind: 'atom', name: 'boolean' }
export const TEXT: Type = { kind: 'atom', name: 'text' }
export const NOTHING: Type = { kind: 'atom', name: 'nothing' }
export const DIRECTION: Type = { kind: 'atom', name: 'direction' }
export const listOf = (of: Type): Type => ({ kind: 'list', of })

let counter = 0
export const fresh = (): TypeVar => ({ kind: 'var', id: counter++, bound: null })

/** Suit les liaisons jusqu'au représentant, en compressant le chemin. */
export function prune(type: Type): Type {
  if (type.kind === 'var' && type.bound) {
    type.bound = prune(type.bound)
    return type.bound
  }
  return type
}

function occurs(variable: TypeVar, type: Type): boolean {
  const t = prune(type)
  if (t === variable) return true
  return t.kind === 'list' && occurs(variable, t.of)
}

/** Rend deux types égaux en liant leurs variables. Renvoie faux s'ils sont incompatibles. */
export function unify(a: Type, b: Type): boolean {
  const x = prune(a)
  const y = prune(b)
  if (x === y) return true
  if (x.kind === 'var') {
    if (occurs(x, y)) return false
    x.bound = y
    return true
  }
  if (y.kind === 'var') return unify(y, x)
  if (x.kind === 'list' && y.kind === 'list') return unify(x.of, y.of)
  return x.kind === 'atom' && y.kind === 'atom' && x.name === y.name
}

function describe(type: Type, form: 'name' | 'phrase'): string {
  const { types, of } = messages
  const t = prune(type)
  if (t.kind === 'var') return types.unknown[form]
  if (t.kind === 'atom') return types[t.name][form]
  const item = prune(t.of)
  return types.list[form] + (item.kind === 'var' ? '' : ` ${of} ${types[item.kind === 'list' ? 'list' : item.name].plural}`)
}

/** Nom du type : « nombre », « liste de nombres ». */
export const showType = (type: Type) => describe(type, 'name')
/** Le même avec son article, pour les phrases : « un nombre », « une liste de nombres ». */
export const phraseType = (type: Type) => describe(type, 'phrase')
