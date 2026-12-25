# Elytra

[Lire en français](elytra.fr.md)

Elytra is the language of Debugeon’s programs. It is small: whole numbers, lists, conditions, loops and functions. This page covers all of it.

In the examples, `say(x)` makes Cobble say a value, and `# →` shows what it says.

## Writing a program

- One statement per line, no semicolons.
- A comment starts with `#` and runs to the end of the line.
- Blocks go between braces. Indentation is up to you.
- Conditions need no parentheses: `if x > 3 { … }`.

## Variables

`let` creates a variable, always with a starting value. After that, you change it without `let`.

```elytra
let x = 3
x = x + 1
x += 10
x -= 2
x++
say(x)  # → 13
```

`x++` adds 1 and `x--` takes away 1. They stand alone on their line: they aren’t values, so `say(x++)` is rejected. When counting edits, `x++`, `x += 1` and `x = x + 1` weigh the same.

A variable lives from its `let` to the end of its block. A `let` in an inner block creates **another** variable, even if the name is taken: the outer one doesn’t change.

```elytra
let x = 1
if true {
  let x = 5
  say(x)  # → 5
}
say(x)  # → 1
```

Two `let` with the same name in the same block are an error.

## Values and types

| Type | Examples | Good to know |
| --- | --- | --- |
| number | `0`, `-7`, `1_000` | Whole numbers only |
| boolean | `true`, `false` | |
| text | `"here"` | Can be compared and said, but not joined with `+` |
| list | `[1, 2, 3]`, `[]` | All items have the same type |
| direction | `ahead`, `right`, `back`, `left` | For `turn` and `wall` |

You never write types: the compiler works them out. A variable keeps the same type all its life, and type errors are reported before the program runs.

## Operators

From tightest to loosest:

| Operators | Role |
| --- | --- |
| `-x` | Negation |
| `*` `/` `%` | Multiplication, whole division, remainder |
| `+` `-` | Addition, subtraction |
| `<` `<=` `>` `>=` | Number comparison |
| `==` `!=` | Equal, different |
| `not` | Opposite |
| `and` | Both |
| `or` | At least one |

- Division rounds down, even for negative numbers. The remainder has the sign of the divisor.
- `not a == b` reads as `not (a == b)`.
- `and` and `or` only compute their right side if it can change the result.
- A single `=` changes a variable. To compare, use two.

```elytra
say(7 / 2)   # → 3
say(-7 / 2)  # → -4
say(-7 % 3)  # → 2
say([1, 2] == [1, 2])  # → true
```

## Conditions

```elytra
let x = 5
if x > 9 {
  say("large")
} else if x > 3 {
  say("medium")  # → medium
} else {
  say("small")
}
```

The condition must be a boolean: `if 1 { … }` is rejected. Only the first true branch runs.

## Loops

`while` repeats as long as its condition is true.

```elytra
let n = 3
while n > 0 {
  say(n)  # → 3, 2, 1
  n -= 1
}
```

`for … in a..b` counts from `a` to `b`, **without reaching `b`**. If `b` isn’t larger than `a`, the loop doesn’t run at all.

```elytra
for i in 0..4 {
  say(i)  # → 0, 1, 2, 3
}
```

Both bounds are computed once, at the start. Changing `i` inside the loop doesn’t change the number of rounds.

`for … in list` goes through the items. The size is read again on every round, so an item added along the way is visited too.

```elytra
for v in [4, 8] {
  say(v)  # → 4, 8
}
```

`break` leaves the loop, `continue` moves on to the next round.

```elytra
for i in 0..9 {
  if i == 1 { continue }
  if i == 4 { break }
  say(i)  # → 0, 2, 3
}
```

## Functions

```elytra
function double(n) {
  return n * 2
}
say(double(21))  # → 42
```

- A function is defined outside any block, and can be called before its definition.
- If it returns a value, it must return one on every path. A bare `return` leaves it without returning anything.
- It sees its parameters and the program’s variables declared above it.
- It can call itself.

```elytra
function factorial(n) {
  if n <= 1 { return 1 }
  return n * factorial(n - 1)
}
say(factorial(5))  # → 120
```

## Lists

The first item has index 0, the last has index `size(l) - 1`. A negative or too large index stops the program.

```elytra
let l = [5, 6, 7]
l[0] = 1
l[1] += 10
add(l, 9)
say(l)             # → [1, 16, 7, 9]
say(remove(l, 0))  # → 1
say(size(l))       # → 3
```

A list isn’t copied when you assign it or pass it to a function: both names refer to the same one.

```elytra
let a = [1]
let b = a
add(b, 2)
say(a)  # → [1, 2]
```

These functions exist in every room:

| Call | Effect |
| --- | --- |
| `size(list)` | Number of items in the list. |
| `add(list, value)` | Adds the value to the end of the list. |
| `remove(list, index)` | Takes out the item at this index and returns it. Index 0 is the start of the list. |
| `list(n, value)` | Makes a list of `n` copies of the same value. |
| `contains(list, value)` | `true` if the value is in the list. |
| `min(a, b)` | The smaller of the two numbers. |
| `max(a, b)` | The larger of the two numbers. |

## Spells

Spells act on the room. Each room only opens a few, listed in the “Spells” tab. `say` is available everywhere and takes several values.

| Call | Effect |
| --- | --- |
| `forward()` | Cobble takes one step. Against a wall, it bumps and stays put. |
| `turn(left)` | Cobble pivots on the spot: `left`, `right` or `back`. |
| `wall(ahead)` | `true` if a wall or a closed door blocks that side: `ahead`, `left`, `right` or `back`. |
| `arrived()` | `true` if Cobble is standing on the exit glyph. |
| `crystal()` | `true` if there is a crystal under Cobble’s feet. |
| `grab()` | Picks up the crystal on this tile. |
| `open(number)` | Opens the door right ahead if the number is the one carved on it. |
| `count()` | Number of stones in the room. |
| `read(index)` | Reads the number carved on the stone. The first one has index 0. |
| `swap(a, b)` | Swaps two stones. |
| `choose(index)` | Points out the stone at this index. That’s the final answer. |
| `target()` | The number you’re looking for. |
| `start()` | Number of the tile where Cobble starts. |
| `goal()` | Number of the exit tile. |
| `tiles()` | Total number of tiles. They are numbered row by row. |
| `width()` | Number of tiles in a row. |
| `cost(tile)` | Oil burned to step onto this tile. |
| `neighbors(tile)` | List of the tiles within one step. |
| `mark(tile)` | Lights a glow on the tile, to follow the exploration. |
| `go(tile)` | Cobble walks to a neighboring tile. |
| `say(value)` | Cobble says the value out loud. Handy when investigating. |

## What stops a program

- An index outside a list, or a division by zero.
- An infinite loop. If everything comes back exactly as before, the game proves it. Otherwise, it stops after 60,000 instructions.
- Too many nested calls: 48 levels, including the program itself.
- A list of more than 2,048 items.
- A mistake in the room, such as falling into the void.

## Reserved words

`let` `if` `else` `while` `for` `in` `function` `return` `break` `continue` `true` `false` `and` `or` `not`

## Coming from another language

| Elsewhere | In Elytra |
| --- | --- |
| `var`, `const` | `let` |
| `elif`, `elsif` | `else if` |
| `def`, `fn`, `func` | `function` |
| `foreach` | `for` |
| `&&`, `\|\|`, `!` | `and`, `or`, `not` |
| `True`, `False` | `true`, `false` |
| `;` | a line break |
