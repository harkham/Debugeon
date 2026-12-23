import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

const folder = mkdtempSync(join(tmpdir(), 'commit-msg-'))
afterAll(() => rmSync(folder, { recursive: true }))

/** Comme Git : le message est dans un fichier. */
function accepts(message: string, CI = ''): boolean {
  const file = join(folder, 'COMMIT_EDITMSG')
  writeFileSync(file, message)
  return spawnSync('.githooks/commit-msg', [file], { env: { ...process.env, CI } }).status === 0
}

describe('messages de commit', () => {
  it.each([
    'feat: ajoute une salle',
    'fix(parser): accepte les listes vides',
    'refactor!: renomme les sorts',
    'chore(main): release 0.1.0',
    'fix: corrige la porte\n\nPavé appelait forward() avant turn(left).',
    'feat: change la sauvegarde\n\nBREAKING CHANGE: les anciennes parties sont perdues',
  ])('accepte %j', (message) => expect(accepts(message, 'true')).toBe(true))

  it.each([
    'Ajoute une salle',
    'Feat: ajoute une salle',
    'faet: ajoute une salle',
    'feat ajoute une salle',
    'feat : ajoute une salle',
    'feat:ajoute une salle',
    'feat(): ajoute une salle',
    'feat: ',
    'Revert "feat: ajoute une salle"',
    'fix: change la sauvegarde\n\nBreaking change: les anciennes parties sont perdues',
    'fix: change la sauvegarde\n\nBREAKING CHANGES: les anciennes parties sont perdues',
  ])('refuse %j', (message) => expect(accepts(message)).toBe(false))

  it('laisse passer les commits provisoires en local, pas en CI', () => {
    expect(accepts('fixup! feat: ajoute une salle')).toBe(true)
    expect(accepts('fixup! feat: ajoute une salle', 'true')).toBe(false)
  })
})
