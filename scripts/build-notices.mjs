// Writes public/THIRD_PARTY_NOTICES.txt from the license files of every production npm dependency.
// Stockfish is excluded here because public/stockfish ships its own GPLv3 COPYING and NOTICE.
import { execSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

const listed = execSync('npm ls --omit=dev --all --parseable', { encoding: 'utf8' })
const packages = [...new Set(listed.split(/\r?\n/).filter((path) => /node_modules/.test(path)))]
  .filter((path) => basename(path) !== 'stockfish').sort()
const sections = packages.map((path) => {
  const { name, version, license } = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'))
  const file = readdirSync(path).find((entry) => /^(licen[cs]e|copying)(\.|$)/i.test(entry))
  if (!file) throw new Error('No license file found for ' + name)
  return `${name} ${version} (${license})\n${'-'.repeat(60)}\n${readFileSync(join(path, file), 'utf8').trim()}\n`
})
const target = new URL('../public/THIRD_PARTY_NOTICES.txt', import.meta.url)
const text = 'lrnchess bundles the following open-source packages.\n'
  + 'Stockfish (GPLv3) notices and source links are in /stockfish/NOTICE.txt and /stockfish/COPYING.txt.\n'
  + 'Data, piece, audio and font notices are in /data, /pieces, /audio and /fonts.\n'
  + 'The Classic piece art is from react-chessboard 5.10.0 (MIT, Copyright (c) 2022 Ryan Gregory), based on the Cburnett set.\n\n'
  + sections.join('\n')
if (!existsSync(target) || readFileSync(target, 'utf8') !== text) writeFileSync(target, text)
console.log('Third-party notices: ' + packages.length + ' packages')
