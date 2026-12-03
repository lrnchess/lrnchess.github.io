// Fails the build when the startup JavaScript (entry chunk plus its static imports) exceeds the budget.
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const BUDGET_KB = 95
const manifestHtml = readFileSync('dist/index.html', 'utf8')
const scripts = [...manifestHtml.matchAll(/(?:src|href)="[^"]*?\/(assets\/[^"]+\.js)"/g)].map((match) => match[1])
const total = scripts.reduce((sum, file) => sum + gzipSync(readFileSync('dist/' + file)).length, 0) / 1024
console.log('Startup JS: ' + total.toFixed(1) + ' kB gzip across ' + scripts.length + ' files (budget ' + BUDGET_KB + ' kB)')
if (!scripts.length || total > BUDGET_KB) { console.error(scripts.length ? 'Startup JS budget exceeded.' : 'No startup script found in dist/index.html.'); process.exit(1) }
