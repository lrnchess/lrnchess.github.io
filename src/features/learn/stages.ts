import type { ConceptEvent, ConceptStage } from '../../core/events.ts'
import { record } from '../../data/store.ts'
import type { SessionSummary } from '../train/Session.tsx'

/** Pass marks for each stage of the learning cycle. Completing a lesson is never mastery on its own. */
export function stagePassed(stage: ConceptStage, summary: SessionSummary) {
  if (stage === 'mastery') return summary.total >= 5 && summary.solved >= 4
  if (stage === 'retention') return summary.total >= 3 && summary.solved >= 2
  if (stage === 'independent') return summary.total > 0 && summary.solved / summary.total >= 0.6
  return summary.total > 0
}

export function recordStage(concept: string, stage: ConceptStage, summary?: SessionSummary) {
  const success = summary ? stagePassed(stage, summary) : true
  return record<ConceptEvent>({ type: 'concept', concept, stage, success, score: summary && summary.total ? [summary.solved, summary.total] : undefined })
}
