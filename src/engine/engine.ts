import { EngineClient } from './engineClient.ts'
import { persistentEvaluate } from './evalCache.ts'
import type { AnalysisResult } from './types.ts'

/** One shared Stockfish worker for the whole app; it is created on first use and released when idle. */
let client: EngineClient | undefined
export const engine = () => (client ??= new EngineClient())

export function analyze(fen: string, depth = 12, multiPv = 3, signal?: AbortSignal): Promise<AnalysisResult> {
  return persistentEvaluate((position) => engine().evaluatePosition(position, depth, { multiPv, signal }), depth, multiPv)(fen)
}
