import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, relative, sep } from 'node:path'

const dist = resolve('dist')
// GitHub Pages answers unknown paths with 404.html; serving the app there makes deep links and refreshes work.
await writeFile(resolve(dist, '404.html'), await readFile(resolve(dist, 'index.html')))
const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js' && entry.name !== '404.html')
  .map((entry) => relative(dist, resolve(entry.parentPath, entry.name)).split(sep).join('/'))
  // Optional piece sets, sound packs and large data files are cached when first used instead of on every install.
  .filter((file) => !file.startsWith('pieces/') && !file.startsWith('data/') && !/^audio\/(tournament|soft|marble|digital|retro)\//.test(file)).sort()
const template = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8')
const hash = createHash('sha256').update(template)
for (const file of files) hash.update(file).update(await readFile(resolve(dist, file)))
const version = hash.digest('hex').slice(0, 16)
await writeFile(resolve(dist, 'sw.js'), 'const VERSION = ' + JSON.stringify(version)
  + '\nconst ASSETS = ' + JSON.stringify(files.map((file) => './' + file)) + '\n' + template)
console.log('Offline cache: ' + files.length + ' release files (' + version + ')')
