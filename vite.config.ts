import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import pkg from './package.json' with { type: 'json' }

// Version shown in feedback reports: package version plus the commit it was built from.
const commit = globalThis.process.env.GITHUB_SHA?.slice(0, 7) ?? (() => { try { return execSync('git rev-parse --short HEAD').toString().trim() } catch { return 'local' } })()

export default defineConfig({
  // GitHub Pages serves a project site from /<repo>/; the deploy workflow sets LRNCHESS_BASE to that path.
  base: globalThis.process.env.LRNCHESS_BASE ?? '/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version + '+' + commit) },
  plugins: [react()],
  build: { target: 'es2022', reportCompressedSize: true },
  worker: { format: 'es' },
})
