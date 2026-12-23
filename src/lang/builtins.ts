import { messages } from './messages'
import { BOOL, fresh, listOf, NOTHING, NUMBER, type Signature } from './types'
import { equal, Fault, List, showValue, type Value } from './values'

export interface Builtin {
  name: string
  /** Forme affichée dans l'aide et l'autocomplétion. */
  usage: string
  /** Appelée à chaque utilisation : les variables de type sont neuves, donc polymorphes. */
  signature: () => Signature
  /** Accepte n'importe quel nombre d'arguments de tout type. */
  variadic?: boolean
}

interface Native {
  /** Arguments, tels qu'on les montre dans l'aide. */
  args: string
  signature: () => Signature
  run: (args: Value[]) => Value
}

const MAX_LIST = 2048

export function at(list: List, index: Value): number {
  const i = index as number
  const n = list.items.length
  if (i >= 0 && i < n) return i
  const { emptyList, outOfList } = messages.faults
  throw new Fault(n === 0 ? emptyList(showValue(i)) : outOfList(showValue(i), n))
}

/** Fonctions pures du langage, disponibles dans toutes les salles. */
export const NATIVES = {
  size: {
    args: 'list',
    signature: () => ({ params: [listOf(fresh())], result: NUMBER }),
    run: ([list]) => (list as List).items.length,
  },
  add: {
    args: 'list, value',
    signature: () => {
      const item = fresh()
      return { params: [listOf(item), item], result: NOTHING }
    },
    run: ([list, value]) => {
      const { items } = list as List
      if (items.length >= MAX_LIST) throw new Fault(messages.faults.listOverflow(MAX_LIST))
      items.push(value)
      return null
    },
  },
  remove: {
    args: 'list, index',
    signature: () => {
      const item = fresh()
      return { params: [listOf(item), NUMBER], result: item }
    },
    run: ([list, index]) => (list as List).items.splice(at(list as List, index), 1)[0],
  },
  list: {
    args: 'n, value',
    signature: () => {
      const item = fresh()
      return { params: [NUMBER, item], result: listOf(item) }
    },
    run: ([n, value]) => {
      if ((n as number) < 0 || (n as number) > MAX_LIST) throw new Fault(messages.faults.badListSize(showValue(n)))
      return new List(Array.from({ length: n as number }, () => value))
    },
  },
  contains: {
    args: 'list, value',
    signature: () => {
      const item = fresh()
      return { params: [listOf(item), item], result: BOOL }
    },
    run: ([list, value]) => (list as List).items.some((v) => equal(v, value)),
  },
  min: {
    args: 'a, b',
    signature: () => ({ params: [NUMBER, NUMBER], result: NUMBER }),
    run: ([a, b]) => Math.min(a as number, b as number),
  },
  max: {
    args: 'a, b',
    signature: () => ({ params: [NUMBER, NUMBER], result: NUMBER }),
    run: ([a, b]) => Math.max(a as number, b as number),
  },
} satisfies Record<string, Native>

export const STANDARD: Builtin[] = Object.entries(NATIVES)
  .map(([name, { args, signature }]) => ({ name, usage: `${name}(${args})`, signature }))
