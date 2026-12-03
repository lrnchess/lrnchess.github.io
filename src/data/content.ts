import type { Puzzle } from '../core/adaptive.ts'

/** Large licensed datasets load on first use and are cached for the session (and offline by the service worker). */
const cache = new Map<string, Promise<unknown>>()
function load<T>(name: string): Promise<T> {
  let request = cache.get(name)
  if (!request) {
    // import.meta.env is absent when tests run under plain node.
    request = fetch((import.meta.env?.BASE_URL ?? '/') + 'data/' + name + '.json').then((response) => {
      if (!response.ok) throw new Error('Could not load ' + name)
      return response.json()
    }).catch((error: unknown) => { cache.delete(name); throw error })
    cache.set(name, request)
  }
  return request as Promise<T>
}

/** 6,347 verified Lichess puzzles (CC0). */
export const loadPuzzles = () => load<Puzzle[]>('puzzles')
export interface EndgameMove { uci: string; san: string; category: string; dtz?: number; dtm?: number }
export interface EndgamePosition { title: string; fen: string; lesson: string; line: string[]; category: string; dtz?: number; dtm?: number; moves: EndgameMove[] }
/** Syzygy tablebase results recorded from the Lichess tablebase API. */
export const loadEndgames = () => load<EndgamePosition[]>('endgames')
export interface Opening { id: number; eco: string; name: string; pgn: string }
/** Lichess chess-openings catalogue (CC0). */
export const loadOpenings = () => load<Opening[]>('openings')
/** Book moves by position (FEN without counters), from the same catalogue. */
export const loadBook = () => load<Record<string, string[]>>('book')
