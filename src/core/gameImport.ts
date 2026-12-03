import { Chess } from 'chess.js'

export type Provider = 'chesscom' | 'lichess'
export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily'
export const speeds: Speed[] = ['bullet', 'blitz', 'rapid', 'classical', 'daily']
export const providerNames: Record<Provider, string> = { chesscom: 'Chess.com', lichess: 'Lichess' }

export interface ImportedGame {
  id: string
  provider: Provider
  username: string
  url: string
  pgn: string
  white: string
  black: string
  whiteRating?: number
  blackRating?: number
  result: '1-0' | '0-1' | '1/2-1/2'
  speed: Speed
  endedAt: number
  player: 'w' | 'b'
}

export interface ImportRequest {
  provider: Provider
  username: string
  count: number
  speeds: Speed[]
  /** Only games that ended before this time (ms). Used to import older games after the first batch. */
  before?: number
  known?: Set<string>
  signal?: AbortSignal
  onProgress?: (found: number) => void
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>

export class ImportError extends Error {}

const usernamePattern = /^[A-Za-z0-9_-]{2,30}$/

/** Lichess and Chess.com both bucket games by an estimated duration of base + 40 × increment. */
export function speedFromClock(base: number, increment: number): Exclude<Speed, 'daily'> {
  const estimate = base + 40 * increment
  return estimate < 180 ? 'bullet' : estimate < 480 ? 'blitz' : estimate < 1500 ? 'rapid' : 'classical'
}

/** Validates a finished standard game and works out which color the account played. */
export function normalizeGame(input: Omit<ImportedGame, 'player' | 'result' | 'white' | 'black'> & { white: string; black: string }): ImportedGame | null {
  const chess = new Chess()
  try { chess.loadPgn(input.pgn) } catch { return null }
  const result = chess.getHeaders().Result
  if (result !== '1-0' && result !== '0-1' && result !== '1/2-1/2') return null
  const moves = chess.history().length
  if (moves < 2 || moves > 600 || input.pgn.length > 100_000) return null
  const name = input.username.toLowerCase()
  const player = input.white.toLowerCase() === name ? 'w' : input.black.toLowerCase() === name ? 'b' : null
  if (!player) return null
  return { ...input, result, player }
}

async function request(fetcher: Fetch, url: string, provider: Provider, signal?: AbortSignal, accept?: string) {
  let response: Response
  try {
    response = await fetcher(url, { signal, headers: accept ? { Accept: accept } : undefined })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ImportError('Could not reach ' + providerNames[provider] + '. Check your connection and try again.')
  }
  if (response.status === 404 || response.status === 410) throw new ImportError('No ' + providerNames[provider] + ' player was found with that username.')
  if (response.status === 429) throw new ImportError(providerNames[provider] + ' is limiting requests right now. Wait a minute, then try again.')
  if (!response.ok) throw new ImportError(providerNames[provider] + ' returned an error (' + response.status + '). Try again later.')
  return response
}

interface ChessComGame {
  url?: string; pgn?: string; rules?: string; time_control?: string; end_time?: number
  white?: { username?: string; rating?: number }; black?: { username?: string; rating?: number }
}

async function importChessCom(fetcher: Fetch, options: ImportRequest): Promise<ImportedGame[]> {
  const base = 'https://api.chess.com/pub/player/' + options.username.toLowerCase() + '/games/'
  const { archives } = await (await request(fetcher, base + 'archives', 'chesscom', options.signal)).json() as { archives?: string[] }
  const games: ImportedGame[] = []
  // Archives are listed oldest first; Chess.com asks clients to request them one at a time.
  for (const archive of [...(archives ?? [])].reverse()) {
    if (!archive.startsWith('https://api.chess.com/pub/player/')) continue
    const month = await (await request(fetcher, archive, 'chesscom', options.signal)).json() as { games?: ChessComGame[] }
    for (const raw of [...(month.games ?? [])].sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0))) {
      const endedAt = (raw.end_time ?? 0) * 1000
      if (!raw.url || !raw.pgn || raw.rules !== 'chess' || !raw.white?.username || !raw.black?.username || !endedAt) continue
      if (options.before !== undefined && endedAt >= options.before) continue
      const [clock, increment = '0'] = (raw.time_control ?? '').split('+')
      const speed: Speed = clock.includes('/') ? 'daily' : speedFromClock(Number(clock), Number(increment))
      const id = 'chesscom:' + raw.url
      if (!options.speeds.includes(speed) || options.known?.has(id)) continue
      const game = normalizeGame({ id, provider: 'chesscom', username: options.username, url: raw.url, pgn: raw.pgn,
        white: raw.white.username, black: raw.black.username, whiteRating: raw.white.rating, blackRating: raw.black.rating,
        speed, endedAt })
      if (game) { games.push(game); options.onProgress?.(games.length) }
      if (games.length >= options.count) return games
    }
  }
  return games
}

interface LichessGame {
  id?: string; variant?: string; speed?: string; status?: string; lastMoveAt?: number; pgn?: string
  players?: Record<'white' | 'black', { user?: { name?: string }; rating?: number }>
}

const lichessSpeeds: Record<string, Speed> = { ultraBullet: 'bullet', bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical', correspondence: 'daily' }

async function importLichess(fetcher: Fetch, options: ImportRequest): Promise<ImportedGame[]> {
  const perfTypes = Object.entries(lichessSpeeds).filter(([, speed]) => options.speeds.includes(speed)).map(([perf]) => perf)
  const games: ImportedGame[] = []
  let until = options.before
  // Fetch a little more than needed because duplicates and non-standard games are skipped; one request at a time.
  for (let page = 0; page < 5 && games.length < options.count; page++) {
    const query = new URLSearchParams({ max: String(Math.min(100, options.count * 2 + 5)), finished: 'true', pgnInJson: 'true',
      perfType: perfTypes.join(','), ...(until !== undefined && { until: String(until - 1) }) })
    const response = await request(fetcher, 'https://lichess.org/api/games/user/' + encodeURIComponent(options.username) + '?' + query,
      'lichess', options.signal, 'application/x-ndjson')
    const lines = (await response.text()).split('\n').filter(Boolean)
    if (!lines.length) break
    for (const line of lines) {
      let raw: LichessGame
      try { raw = JSON.parse(line) } catch { continue }
      if (raw.lastMoveAt) until = Math.min(until ?? Infinity, raw.lastMoveAt)
      const speed = lichessSpeeds[raw.speed ?? '']
      const id = 'lichess:' + raw.id
      if (!raw.id || raw.variant !== 'standard' || !speed || !raw.pgn || !raw.lastMoveAt || options.known?.has(id)) continue
      const white = raw.players?.white, black = raw.players?.black
      if (!white?.user?.name || !black?.user?.name) continue
      const game = normalizeGame({ id, provider: 'lichess', username: options.username, url: 'https://lichess.org/' + raw.id, pgn: raw.pgn,
        white: white.user.name, black: black.user.name, whiteRating: white.rating, blackRating: black.rating, speed, endedAt: raw.lastMoveAt })
      if (game) { games.push(game); options.onProgress?.(games.length) }
      if (games.length >= options.count) break
    }
    if (lines.length < Number(query.get('max'))) break
  }
  return games
}

/** Imports the newest eligible public games. Never asks for or sends account credentials. */
export async function importGames(options: ImportRequest, fetcher: Fetch = (url, init) => fetch(url, init)) {
  const username = options.username.trim()
  if (!usernamePattern.test(username)) throw new ImportError('Enter a valid username: 2–30 letters, numbers, hyphens or underscores.')
  if (!options.speeds.length) throw new ImportError('Choose at least one time control.')
  const adapter = options.provider === 'chesscom' ? importChessCom : importLichess
  return adapter(fetcher, { ...options, username })
}
