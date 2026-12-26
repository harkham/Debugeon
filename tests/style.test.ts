import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { PALETTES, SURFACE } from '../src/scene/palette'

// Le CSS dessine le ciel en attendant la 3D : deux teintes différentes feraient un saut à l'arrivée de la scène.
it.each([[-1, SURFACE] as const, ...PALETTES.map((palette, floor) => [floor, palette] as const)])('étage %i : le ciel du CSS est celui de la 3D', (floor, palette) => {
  const css = readFileSync('src/ui/style.css', 'utf8')
  const start = css.indexOf(floor === 0 ? ':root {' : `:root[data-floor='${floor}'] {`)
  const block = css.slice(start, css.indexOf('}', start))
  expect(block).toContain(`--sky: ${palette.skyTop};`)
  expect(block).toContain(`--void: ${palette.skyBottom};`)
})
