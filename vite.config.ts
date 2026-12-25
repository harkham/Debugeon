import { execFileSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import pkg from './package.json' with { type: 'json' }

/** Commit du build, vide hors d'un dépôt. La mise en ligne peut partir d'un tag plus récent que le push qui l'a lancée : Git passe avant GITHUB_SHA. */
function commit(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).slice(0, 7)
  } catch {
    return (process.env.GITHUB_SHA ?? '').slice(0, 7)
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
