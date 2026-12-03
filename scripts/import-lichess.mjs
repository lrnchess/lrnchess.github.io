import { Chess } from 'chess.js'
import { writeFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { createInterface } from 'node:readline'
import { createZstdDecompress } from 'node:zlib'

const output = new URL('../public/data/', import.meta.url)
const tag = '2026.10.28'
const openingRoot = 'https://raw.githubusercontent.com/lichess-org/chess-openings/' + tag + '/'
async function download(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(url + ' returned HTTP ' + response.status)
  return response
}

if (process.argv[2] !== 'puzzles') {
  const sources = await Promise.all([...('abcde')].map(async (letter) =>
    (await (await download(openingRoot + letter + '.tsv')).text()).trimEnd().split(/\r?\n/).slice(1)))
  const openings = sources.flat().map((row, id) => {
    const [eco, name, pgn] = row.split('\t')
    return { id, eco, name, pgn }
  })
  const book = new Map()
  for (const opening of openings) {
    const chess = new Chess()
    chess.loadPgn(opening.pgn)
    for (const move of chess.history({ verbose: true })) {
      const key = move.before.split(' ').slice(0, 4).join(' ')
      if (!book.has(key)) book.set(key, new Set())
      book.get(key).add(move.lan)
    }
  }
  await writeFile(new URL('openings.json', output), JSON.stringify(openings))
  await writeFile(new URL('book.json', output), JSON.stringify(Object.fromEntries(
    [...book].map(([key, moves]) => [key, [...moves]]),
  )))
  console.log(openings.length + ' openings and ' + book.size + ' theory positions')
}

if (process.argv[2] !== 'openings') {
  const response = await download('https://database.lichess.org/lichess_db_puzzle.csv.zst')
  const downloadStream = Readable.fromWeb(response.body)
  const decompressed = downloadStream.pipe(createZstdDecompress())
  const lines = createInterface({ input: decompressed, crlfDelay: Infinity })
  const buckets = new Map()
  const puzzles = new Map()
  let rows = 0
  try {
    for await (const line of lines) {
      if (++rows > 65_000) break
      const [id, fen, moves, ratingText, , popularity, played, themes, url, openings] = line.split(',')
      if (!themes || Number(popularity) < 70 || Number(played) < 50) continue
      const rating = Number(ratingText)
      const band = Math.floor(rating / 200)
      const tags = themes.split(' ')
      const keys = [...tags.filter((tag) => !['advantage', 'crushing', 'short', 'long', 'veryLong', 'oneMove'].includes(tag)), 'mixed']
        .map((tag) => tag + ':' + band)
        .filter((key) => (buckets.get(key) ?? 0) < (key.startsWith('mixed:') ? 80 : 15))
      if (!keys.length) continue
      const uci = moves.split(' ')
      try {
        const board = new Chess(fen)
        const setup = board.move({ from: uci[0].slice(0, 2), to: uci[0].slice(2, 4), promotion: uci[0][4] })
        for (const move of uci.slice(1)) board.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
        puzzles.set(id, { id, fen: setup.after, moves: uci.slice(1), rating, themes: tags, url, openings: openings?.split(' ').filter(Boolean) ?? [] })
        for (const key of keys) buckets.set(key, (buckets.get(key) ?? 0) + 1)
      } catch {
        // Rows incompatible with standard chess are excluded.
      }
    }
  } finally {
    lines.close()
    decompressed.destroy()
    downloadStream.destroy()
  }
  if (puzzles.size < 1000) throw new Error('The dataset stream ended before a useful sample was available.')
  await writeFile(new URL('puzzles.json', output), JSON.stringify([...puzzles.values()]))
  console.log(puzzles.size + ' verified Lichess puzzles from ' + (rows - 1) + ' rows')
}
