import type { Texts } from '../i18n'
import { patchBetween } from './patch'
import type { SpellId, Variant } from './world'

export type Goal = 'exit' | 'sorted' | 'highest' | 'target'
export type RoomId = keyof Texts['rooms']

/** Un lieu où un programme peut tourner. */
export interface Place {
  floor: number
  goal: Goal
  spells: SpellId[]
  variants: Variant[]
}

/** Une salle et son programme. Le titre, la consigne et les indices, qui se traduisent, sont dans i18n. */
export interface Room extends Place {
  id: RoomId
  /** Programme livré au joueur, avec son bug. */
  broken: string
  /** Réparation de référence : son nombre de retouches est le maximum permis. */
  fixed: string
}

export const FLOOR_COUNT = 5

const WALK: SpellId[] = ['forward', 'turn', 'wall', 'arrived']
const PICK: SpellId[] = ['crystal', 'grab']
const GRAPH: SpellId[] = ['start', 'goal', 'tiles', 'neighbors', 'mark', 'go']

/** Applique une série de remplacements exacts : la version réparée reste liée à la version buggée. */
function repair(source: string, ...changes: [string, string][]): string {
  return changes.reduce((text, [from, to]) => {
    if (text.split(from).length !== 2) throw new Error(`réparation ambiguë : ${from}`)
    return text.replace(from, to)
  }, source)
}

const fencepost = `# Stop on the glyph.
for i in 0..4 {
  forward()
}
`

const inverted = `# Dash to the wall, turn, dash again.
function dash() {
  while wall(ahead) {
    forward()
  }
}

dash()
turn(right)
dash()
`

const misplaced = `# A crystal waits at the top of every stair.
for stair in 0..4 {
  forward()
  turn(left)
  forward()
  turn(right)
}
grab()
`

const endless = `# One lap around, then stop.
let turns = 0
while turns < 4 {
  forward()
  if crystal() { grab() }
  if wall(ahead) {
    turn(right)
  }
}
`

const shadowed = `# The door wants to know how many crystals there were.
let total = 0
while not wall(ahead) {
  forward()
  if crystal() {
    grab()
    let total = total + 1
  }
}
open(total)
forward()
forward()
`

const greedy = `# Follow the corridor, which turns both ways.
while not arrived() {
  if wall(ahead) {
    turn(right)
  } else if wall(ahead) and wall(right) {
    turn(left)
  } else {
    forward()
  }
}
`

const zero = `# Find the stone with the largest number.
let best = 0
let index = 0
for i in 0..count() {
  if read(i) > best {
    best = read(i)
    index = i
  }
}
choose(index)
`

const overflow = `# Bubble sort: large numbers rise to the end.
let n = count()
for pass in 0..n {
  for i in 0..n - pass {
    if read(i) > read(i + 1) {
      swap(i, i + 1)
    }
  }
}
`

const bisect = `# The stones are sorted: each read rules out half of them.
let low = 0
let high = count() - 1
while low < high {
  let middle = (low + high) / 2
  if read(middle) < target() {
    low = middle
  } else {
    high = middle
  }
}
choose(low)
`

const swapped = `# Sweep the room row by row, back and forth.
function tile(row, column) {
  return row * width() + column
}

let rows = tiles() / width()
for row in 0..rows {
  for step in 0..width() {
    let column = step
    if row % 2 == 1 {
      column = width() - 1 - step
    }
    # Cobble starts on the first tile.
    if row + step > 0 {
      go(tile(column, row))
    }
    if crystal() { grab() }
  }
}
`

const hasty = `# The tallest stone is the one no other rises above.
function tallest(i) {
  for j in 0..count() {
    if read(j) > read(i) {
      return false
    } else {
      return true
    }
  }
  return true
}

for i in 0..count() {
  if tallest(i) {
    choose(i)
    break
  }
}
`

const shared = `# Look for the exit, backing out of dead ends.
let seen = [start()]
let trail = seen
let here = start()

while here != goal() {
  let next = -1
  for tile in neighbors(here) {
    if not contains(seen, tile) {
      next = tile
    }
  }
  if next == -1 {
    # Dead end: go back one tile.
    remove(trail, size(trail) - 1)
    next = trail[size(trail) - 1]
  } else {
    add(seen, next)
    add(trail, next)
    mark(next)
  }
  go(next)
  here = next
}
`

const abyss = `# Walk to the crystal, then take as many steps back.
function explore() {
  forward()
  explore()
  if crystal() {
    grab()
    turn(back)
    return
  }
  forward()
}

explore()
`

const detour = `# Explore outward, noting where each tile was reached from.
let waiting = [start()]
let origin = list(tiles(), -1)
origin[start()] = start()

while size(waiting) > 0 {
  let tile = remove(waiting, size(waiting) - 1)
  for next in neighbors(tile) {
    if origin[next] == -1 {
      origin[next] = tile
      mark(next)
      add(waiting, next)
    }
  }
}

# Trace the path back from the goal, then follow it.
let path = []
let step = goal()
while step != start() {
  add(path, step)
  step = origin[step]
}
while size(path) > 0 {
  go(remove(path, size(path) - 1))
}
`

const queen = `# Cross while burning as little oil as possible.
# The only moves are right and down.
let w = width()
let n = tiles()
let debt = list(n, 0)
let origin = list(n, 0)

# The debt of tile t is the least oil it takes to reach it.
for t in 1..n {
  let best = 999
  if t > w {
    best = debt[t - w]
    origin[t] = t - w
  }
  if t % w != 0 and debt[t - 1] > best {
    best = debt[t - 1]
    origin[t] = t - 1
  }
  debt[t] = best + cost(t)
}

# Trace the path back from the end, then follow it.
let path = []
let step = n - 1
while step != 0 {
  add(path, step)
  step = origin[step]
}
while size(path) > 0 {
  go(remove(path, 0))
}
`

/** Une corniche large de n stèles et deux cases ; les stèles montent du vide, devant elle. */
function gallery(count: number): string[] {
  const width = count + 2
  const back = Array.from({ length: width }, (_, x) => (x === 0 || x === width - 1 ? '#' : x === 2 || x === width - 3 ? 'o' : '.'))
  return [back.join(''), 'v'.padStart(Math.ceil(width / 2), '.').padEnd(width, '.'), ' '.repeat(width)]
}

export const ROOMS: Room[] = [
  {
    id: 'fencepost', floor: 0, goal: 'exit', spells: WALK,
    variants: [{ map: ['o#.  # ', '>....E.', '.# ..o#', '   #.  '] }],
    broken: fencepost,
    fixed: repair(fencepost, ['0..4', '0..5']),
  },
  {
    id: 'inverted', floor: 0, goal: 'exit', spells: WALK,
    variants: [
      { map: ['>...#', '.#o.#', ' #...', '  .E.'] },
      { map: ['#o####', '>....#', '..  .o', '#   ..', '    E '] },
      { map: ['>..#o', '.#.##', '.#...', ' o.# ', '  .  ', ' #E  '] },
    ],
    broken: inverted,
    fixed: repair(inverted, ['while wall', 'while not wall']),
  },
  {
    id: 'misplaced', floor: 0, goal: 'exit', spells: [...WALK, ...PICK],
    variants: [{ map: ['# o  X', '#   *.', 'o  *. ', '  *.  ', ' >.  o'] }],
    broken: misplaced,
    fixed: `# A crystal waits at the top of every stair.
for stair in 0..4 {
  forward()
  turn(left)
  forward()
  turn(right)
  grab()
}
`,
  },
  {
    id: 'endless', floor: 1, goal: 'exit', spells: [...WALK, ...PICK],
    variants: [
      { map: ['@.*..', '.###.', '*#  *', '.*...'] },
      { map: ['@..*', '*##.', '.# *', '.##.', '..*.'] },
    ],
    broken: endless,
    fixed: repair(endless, ['turn(right)', 'turn(right)\n    turns += 1']),
  },
  {
    id: 'shadowed', floor: 1, goal: 'exit', spells: [...WALK, ...PICK, 'open'],
    variants: [
      { door: 2, map: ['  .o#', '#.# ##o', '>*.*.DE', '.. o#.#', ' .   . '] },
      { door: 4, map: ['   o.', '#o## ##o', '>**.**DE', ' .#. #.#'] },
    ],
    broken: shadowed,
    fixed: repair(shadowed, ['let total = total', 'total = total']),
  },
  {
    id: 'greedy', floor: 1, goal: 'exit', spells: WALK,
    variants: [
      { map: ['>...#o#', '#o#.###', ' ##....', '  ##o#.', 'E......'] },
      { map: ['>..# o#', '##.####', 'o#...##', ' ###.#o', '  o#..E', '    o##'] },
    ],
    broken: greedy,
    fixed: repair(greedy, ['if wall(ahead) {', 'if wall(ahead) and not wall(right) {']),
  },
  {
    id: 'zero', floor: 2, goal: 'highest', spells: ['count', 'read', 'choose'],
    variants: [
      { map: gallery(7), stelae: [3, -2, 5, 8, 1, 6, -1] },
      { map: gallery(7), stelae: [-5, -3, -8, -1, -6, -4, -7] },
      { map: gallery(7), stelae: [-9, -7, -8, -7, -2, -9, -6] },
    ],
    broken: zero,
    fixed: repair(zero, ['best = 0', 'best = read(0)']),
  },
  {
    id: 'overflow', floor: 2, goal: 'sorted', spells: ['count', 'read', 'swap'],
    variants: [
      { map: gallery(7), stelae: [5, 2, 7, 1, 4, 6, 3] },
      { map: gallery(6), stelae: [8, 6, 4, 2, 0, -2] },
      { map: gallery(8), stelae: [1, 3, 3, -4, 7, 0, 2, 5] },
    ],
    broken: overflow,
    fixed: repair(overflow, ['n - pass {', 'n - pass - 1 {']),
  },
  {
    id: 'bisect', floor: 2, goal: 'target', spells: ['count', 'read', 'target', 'choose'],
    variants: [
      { map: gallery(11), stelae: [-6, -4, -3, -1, 0, 2, 3, 5, 6, 8, 9], reads: 4, target: 6 },
      { map: gallery(11), stelae: [-8, -5, -2, 0, 1, 2, 4, 5, 7, 8, 9], reads: 4, target: -8 },
      { map: gallery(11), stelae: [-9, -7, -6, -5, -3, -1, 0, 1, 3, 4, 7], reads: 4, target: 7 },
    ],
    broken: bisect,
    fixed: repair(bisect, ['low = middle\n', 'low = middle + 1\n']),
  },
  {
    id: 'swapped', floor: 3, goal: 'exit', spells: ['tiles', 'width', 'go', ...PICK],
    variants: [
      { map: ['>.*', '*..', '.*X'] },
      { map: ['>..*.', '.*..*', '*...X'] },
      { map: ['>.*', '*..', '..*', '.*.', '*.X'] },
    ],
    broken: swapped,
    fixed: repair(swapped, ['tile(column, row)', 'tile(row, column)']),
  },
  {
    id: 'hasty', floor: 3, goal: 'highest', spells: ['count', 'read', 'choose'],
    variants: [
      { map: gallery(5), stelae: [8, 3, 1, 6, 4] },
      { map: gallery(6), stelae: [2, 5, -1, 7, 9, 4] },
      { map: gallery(6), stelae: [-6, -8, -3, -5, -1, -4] },
    ],
    broken: hasty,
    fixed: repair(hasty, [` else {
      return true
    }`, '']),
  },
  {
    id: 'shared', floor: 3, goal: 'exit', spells: GRAPH,
    variants: [
      { map: ['>.#o ', '#..# ', 'o#..E'] },
      { map: ['>..#.', '#.#o.', '...#o', '.#...', 'o.#.E'] },
      { map: ['#..o..', '>.#...', '#..#.#', '..#o..', '#....E'] },
    ],
    broken: shared,
    fixed: repair(shared, ['trail = seen', 'trail = [start()]']),
  },
  {
    id: 'abyss', floor: 4, goal: 'exit', spells: [...WALK, ...PICK],
    variants: [
      { map: ['#o# ##o#', '>E.....*', '.. #.. .', '#   o   '] },
      { map: ['#o###', '>E..*', '. #.o', '   . '] },
      { map: ['o##', '>E*', '#..'] },
    ],
    broken: abyss,
    fixed: `# Walk to the crystal, then take as many steps back.
function explore() {
  forward()
  if crystal() {
    grab()
    turn(back)
    return
  }
  explore()
  forward()
}

explore()
`,
  },
  {
    id: 'detour', floor: 4, goal: 'exit', spells: GRAPH,
    variants: [
      { oil: 7, map: ['..o...', '.#..#.', '>..#..', '.#....', '...o.E'] },
      { oil: 8, map: ['..#...', '>...#.', '.#.o..', '.....#', '#.#..E'] },
    ],
    broken: detour,
    fixed: repair(detour, ['let tile = remove(waiting, size(waiting) - 1)', 'let tile = remove(waiting, 0)']),
  },
  {
    id: 'queen', floor: 4, goal: 'exit', spells: ['tiles', 'width', 'cost', 'go'],
    variants: [
      { oil: 10, map: ['>7892', '18951', '21276', '9813E'] },
      { oil: 8, map: ['>1392', '92185', '88129', '9931E'] },
    ],
    broken: queen,
    fixed: repair(queen, ['if t > w', 'if t >= w'], ['debt[t - 1] > best', 'debt[t - 1] < best'], ['remove(path, 0)', 'remove(path, size(path) - 1)']),
  },
]

/** La sortie du donjon, montrée une fois la reine vaincue. Au-dessus du premier étage, sans rien à réparer. */
export const EPILOGUE: Place & { program: string } = {
  floor: -1, goal: 'exit', spells: [...WALK, ...PICK],
  variants: [{ map: ['  o....o#', '#.......o', '>..*..*E.', '#........', '  ..o... '] }],
  program: `# No bugs left. Off we go.
while not arrived() {
  forward()
  if crystal() { grab() }
}
say("Daylight!")
`,
}

/** Tout ce que la scène doit construire : les salles, puis la sortie. */
export const PLACES: Place[] = [...ROOMS, EPILOGUE]

const limits = new Map<RoomId, number>()
/** Nombre de retouches à ne pas dépasser pour résoudre la salle : celui de la réparation de référence. */
export function limitOf(room: Room): number {
  let limit = limits.get(room.id)
  if (limit === undefined) limits.set(room.id, (limit = patchBetween(room.broken, room.fixed).size))
  return limit
}
