import type { Move } from 'chess.js'
import type { AnalysisResult, EvaluationScore, VariationStep } from '../engine/types.ts'

export interface RecordedMove {
  id: number
  move: Move
  terminal: EvaluationScore | null
}

export const labels = {
  brilliant: { name: 'Brilliant' },
  great: { name: 'Great' },
  best: { name: 'Best' },
  excellent: { name: 'Excellent' },
  good: { name: 'Good' },
  book: { name: 'Book' },
  inaccuracy: { name: 'Inaccuracy' },
  mistake: { name: 'Mistake' },
  miss: { name: 'Miss' },
  blunder: { name: 'Blunder' },
  unrated: { name: 'Unrated' },
} as const

export type Classification = keyof typeof labels
export interface MoveFeedback {
  classification: Classification
  description: string
  brilliantLine?: VariationStep[]
  coaching?: {
    topic: string
    explanation: string
    principle: string
    reply: string
    alternative: string
    technical: string
    refutation: VariationStep[]
    retry: VariationStep[]
  }
  comparison?: {
    before: EvaluationScore
    after: EvaluationScore
    epBefore: number
    epAfter: number
    loss: number
    bestSan: string
    bestUci: string
    depth: number
  }
}

export interface MoveEvidence {
  record: RecordedMove
  depth: number
  before?: AnalysisResult
  after?: AnalysisResult
  previous?: { record: RecordedMove; before: AnalysisResult }
  estimatedElo?: number
  verifyOpening?: (move: Move) => boolean
}
