import { Chess } from 'chess.js'
import { useMemo, useState } from 'react'
import type { ReviewEvent } from '../../core/events.ts'
import type { ReviewCard } from '../../core/profile.ts'
import { record, useProfile } from '../../data/store.ts'
import { navigate, routes } from '../../app/router.tsx'
import { ExerciseRunner } from './ExerciseRunner.tsx'
import type { Exercise } from './exercises.ts'
import { Segments } from '../../ui/kit.tsx'

export function mistakeExercise(card: ReviewCard): Exercise {
  const { mistake } = card
  const chess = new Chess(mistake.fen)
  const played = chess.move({ from: mistake.played.slice(0, 2), to: mistake.played.slice(2, 4), promotion: mistake.played[4] }).san
  return { key: 'mistake:' + mistake.id + ':' + card.reviews, family: 'mistake', kind: 'line', fen: mistake.fen, line: mistake.bestLine.length ? mistake.bestLine.slice(0, 3) : [mistake.best],
    prompt: 'From your game: you played ' + played + '. Find a stronger move.', themes: mistake.motif ? [mistake.motif] : [], concept: mistake.concept, skills: [],
    orientation: mistake.fen.split(' ')[1] as 'w' | 'b', note: 'Spaced review: each correct answer pushes the next review further away (4 hours up to 6 months).' }
}

/** Spaced review of saved mistakes. Reviews schedule the next appearance; they never change ratings. */
export function MistakeSession({ limit, onFinish }: { limit: number; onFinish: (solved: number, total: number) => void }) {
  const profile = useProfile()
  const queue = useMemo(() => profile.cards.filter((card) => card.due <= Date.now()).sort((a, b) => a.due - b.due).slice(0, limit), []) // eslint-disable-line react-hooks/exhaustive-deps
  const [index, setIndex] = useState(0)
  const [solved, setSolved] = useState(0)
  const card = queue[index]
  if (!card) return <div className="empty">Nothing is due. Mistakes from your reviewed games appear here on a spaced schedule.<button className="btn" onClick={() => onFinish(solved, queue.length)}>Continue</button></div>
  return <ExerciseRunner key={card.id + index} exercise={mistakeExercise(card)} context="review"
    header={<div className="session-bar"><Segments total={queue.length} done={index} /><span className="faint num">{index + 1} / {queue.length}</span></div>}
    onDone={(result) => { record<ReviewEvent>({ type: 'review', card: card.id, success: result.success }); if (result.success) setSolved((n) => n + 1) }}
    onNext={() => index + 1 >= queue.length ? onFinish(solved, queue.length) : setIndex(index + 1)} nextLabel={index + 1 >= queue.length ? 'Finish' : 'Next'} />
}

export default function MistakeReview() {
  return <div className="stack fade-in"><h1 className="section-title">Mistake review</h1><MistakeSession limit={10} onFinish={() => navigate(routes.train)} /></div>
}
