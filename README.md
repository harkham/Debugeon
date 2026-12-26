<img src="assets/icon.svg" width="72" height="72" alt="">

# Debugeon

**[Play in your browser](https://harkham.github.io/Debugeon/)** · [Lire en français](README.fr.md)

A puzzle game where every room is a buggy program. Cobble, a small golem, runs the program before your eyes. Spot where it goes wrong, and repair it with as few edits as possible.

The programs are written in **Elytra**, a language made for the game, with its own compiler and its own virtual machine. The [language guide](docs/elytra.md) covers all of it.

```
let turns = 0
while turns < 4 {
  forward()
  if crystal() { grab() }
  if wall(ahead) {
    turn(right)       # something is missing here
  }
}
```

The game speaks English and French. It picks your browser's language, and a button switches it at any time. The code stays in English.

## Running the game

```sh
pnpm install
pnpm dev        # development server
pnpm test       # language, rooms, player and translations
pnpm build      # static build in dist/
```

You need a recent browser with WebGL 2. Your progress is kept in the browser. To move it to another device, “Save my game” on the map gives a link and a QR code: no account, no server. Open it there, or paste it under “I already have a game” on the title screen.

## The game

Fifteen rooms on five floors, one family of bugs per room: off-by-one, inverted condition, infinite loop, variable shadowing, a binary search that stops shrinking, swapped arguments, a stack mistaken for a queue… The last one hides three.

- **Several trials per room.** The same program has to work in different rooms, so hard-coding the answer won't do.
- **Few edits, or it doesn't count.** The game counts the tokens you change, and each room sets a maximum. Past it the program still runs, so you can investigate, but the room isn't solved.
- **Two solved rooms unlock the next floor**, so you never get stuck on one room.

Shortcuts: `Cmd/Ctrl + Enter` runs, `Space` pauses, `←` and `→` go step by step. Clicking a line number sets a breakpoint.

## Under the hood

```
source ─ lexer ─ parser ─ types ─ bytecode ─ VM ─ trace ─ player ─ 3D scene
```

| Folder | Role |
| --- | --- |
| `src/lang` | Elytra. No dependencies, knows nothing about the game. |
| `src/game` | World, rooms, execution, edit limit, progress. |
| `src/scene` | Three.js rendering, fully procedural: no imported models or textures. |
| `src/ui` | React and CodeMirror: editor, debugger, map. |
| `src/i18n` | Every text of the game, one file per language. |

A few parts worth a look:

- **Parser** (`parser.ts`): Pratt parsing, error recovery, and messages that recognize habits from other languages (`elif`, `&&`, `=` in a condition).
- **Types** (`checker.ts`): inference by unification. You never write a type, yet `add([1], true)` is rejected before the program runs.
- **Proven infinite loops** (`vm.ts`): the VM and the room are deterministic. If the complete state comes back identical at the same place, the loop can't end. The game reports it as a proof, with the period. Loops that diverge without repeating are stopped by an instruction limit.
- **Time travel** (`runner.ts`, `player.ts`): a run is computed in one go and recorded. The scene derives from two numbers, the step and how far along it is, so you can scrub both ways.
- **Edits** (`patch.ts`): edit distance between two token sequences. Spaces and comments don't count, and `x = x + 1` weighs the same as `x += 1` or `x++`.
- **A game in a link** (`save.ts`): only the lines you changed are stored, then compressed. A finished game, programs included, fits in about 640 characters. It sits after the `#`, so it never reaches the server. A link can come from anyone: it is checked, size-limited, and nothing is added without your consent.
- **Inspector**: the Compiler tab shows the tokens, the tree and the bytecode. Hovering an element lights up the code it comes from.

## Adding a room or a language

A room is an object in `src/game/rooms.ts`: maps as text, a buggy program and its repair, which sets the maximum number of edits. Its title, brief, hints and lesson go in each file of `src/i18n`. The tests check that the program as shipped fails, that the repair passes every trial, that the compiler doesn't give the bug away, and that the texts only quote code that exists.

A language is one file in `src/i18n` for the game and one in `src/lang/messages` for the compiler. TypeScript reports any missing text.

[CONTRIBUTING.md](CONTRIBUTING.md) (in French) covers commit messages and releases.
