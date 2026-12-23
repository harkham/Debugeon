import { execFileSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import pkg from './package.json' with { type: 'json' }

/** Commit court, suivi de « + » si des fichiers suivis par Git ont changé depuis. Vide hors d'un dépôt. */
function commit(): string {
  try {
    const args = ['describe', '--always', '--exclude=*', '--abbrev=7', '--dirty=+']
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

export default defineConfig({
  base: './',
  plugins: [react()],
  define: { __VERSION__: JSON.stringify(pkg.version), __COMMIT__: JSON.stringify(commit()) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules.*(three|n8ao|postprocessing)/ },
            { name: 'editor', test: /node_modules.*(codemirror|lezer)/ },
          ],
        },
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
})
