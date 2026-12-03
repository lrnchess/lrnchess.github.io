export const DEFAULT_DEPTH = 12
/** Beginner-facing analysis strengths; exact depths stay available under Advanced. */
export const ANALYSIS_PRESETS = [{ label: 'Quick', depth: 10 }, { label: 'Balanced', depth: 12 }, { label: 'Detailed', depth: 16 }] as const
export const DEPTH_CHOICES = [8, 10, 12, 14, 16, 18]
export const MAX_DEPTH = 20
export const MULTI_PV = 3
// Analysis offers up to 5 lines; weaker Training Partner levels sample from a wider candidate list.
export const MAX_MULTI_PV = 12
export const INIT_TIMEOUT_MS = 8_000

export type Side = 'white' | 'black'

/** Every result is from White's perspective, independent of the side to move or board orientation. */
export type EvaluationScore =
  | { kind: 'cp'; centipawns: number }
  | { kind: 'mate'; winner: Side; moves: number }

export interface VariationStep {
  uci: string
  san: string
  fen: string
}

export interface AnalysisLine {
  rank: number
  score: EvaluationScore
  steps: VariationStep[]
}

interface AnalysisData {
  fen: string
  reachedDepth: number
  bestMove: string | null
  score: EvaluationScore
  lines: AnalysisLine[]
}

export type AnalysisResult = AnalysisData & (
  | { source: 'stockfish' | 'rules' }
  | { source: 'approximate'; warning: string }
)

export interface EvaluateOptions {
  signal?: AbortSignal
  timeoutMs?: number
  multiPv?: number
  onProgress?: (phase: 'loading' | 'searching') => void
}

export type SearchRequest = {
  type: 'evaluate'
  id: number
  fen: string
  depth: number
  timeoutMs: number
  multiPv: number
  engineUrl: string
}

export type EngineRequest = SearchRequest | { type: 'cancel'; id: number }

export type EngineResponse =
  | { type: 'progress'; id: number; phase: 'loading' | 'searching' }
  | { type: 'result'; id: number; result: AnalysisResult }
  | { type: 'error'; id: number; message: string }
