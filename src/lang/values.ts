import { messages } from './messages'
import type { Note } from './source'

/** Valeurs manipulées par la VM. Les listes sont partagées par référence, comme en Python. */
export class List {
  constructor(public items: Value[]) {}
}

/** Constante symbolique (left, right…). L'égalité est l'identité. */
export class Atom {
  constructor(readonly name: string) {}
}

export type Value = number | boolean | string | null | List | Atom

export function showValue(value: Value | undefined, nested = false): string {
  if (value === undefined) return '…'
  if (value === null) return messages.types.nothing.name
  if (typeof value === 'boolean') return String(value)
  if (typeof value === 'number') return String(value).replace('-', '−')
  if (typeof value === 'string') return nested ? `"${value}"` : value
  if (value instanceof Atom) return value.name
  return `[${value.items.map((v) => showValue(v, true)).join(', ')}]`
}

export function equal(a: Value, b: Value): boolean {
  if (a instanceof List && b instanceof List) {
    return a === b || (a.items.length === b.items.length && a.items.every((v, i) => equal(v, b.items[i])))
  }
  return a === b
}

/** Erreur d'exécution, destinée au joueur. */
export class Fault extends Error {
  readonly help?: string
  constructor([message, help]: Note) {
    super(message)
    this.help = help
  }
}
