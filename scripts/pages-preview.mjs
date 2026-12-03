// Serves dist/ the way GitHub Pages does for a project site: under /lrnchess/, unknown paths answered by 404.html.
// Build first with LRNCHESS_BASE=/lrnchess/ (see docs/DEPLOY.md). Usage: node scripts/pages-preview.mjs [port]
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const base = '/lrnchess/', root = 'dist', port = Number(process.argv[2] ?? 4179)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.wav': 'audio/wav', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.png': 'image/png' }
createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
  const file = path.startsWith(base) && normalize(join(root, path.slice(base.length) || 'index.html'))
  try {
    if (!file || !file.startsWith(root)) throw new Error('outside')
    const body = await readFile(file.endsWith('/') || file === root ? join(file, 'index.html') : file)
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch {
    response.writeHead(404, { 'content-type': 'text/html' }).end(await readFile(join(root, '404.html')).catch(() => 'Not found'))
  }
}).listen(port, '127.0.0.1', () => console.log('GitHub Pages preview: http://127.0.0.1:' + port + base))
