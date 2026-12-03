import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { coachPolicy, say } from '../../core/coach.ts'
import type { TeachingMethod } from '../../core/events.ts'
import { usePrefs, useProfile } from '../../data/store.ts'
import { Coach, Segments } from '../../ui/kit.tsx'
import type { Exercise } from './exercises.ts'
import { ExerciseRunner } from './ExerciseRunner.tsx'
import type { ExerciseResult } from './ExerciseRunner.tsx'
import type { Family } from './families.ts'

export interface SessionSummary { total: number; solved: number; assisted: number; misses: number; ms: number }

/** Runs a family of exercises: one at a time, with progress segments, lives for survival, and an honest summary. */
export function Session({ family, onFinish, title, method, finishLabel = 'Done' }: { family: Family; onFinish?: (summary: SessionSummary) => void; title?: ReactNode; method?: TeachingMethod; finishLabel?: string }) {
  const profile = useProfile()
  const prefs = usePrefs()
  const policy = coachPolicy(prefs.coach)
  const seed = useMemo(() => Math.floor(Math.random() * 1e9), [])
  const seen = useRef(new Set<string>())
  const [index, setIndex] = useState(0)
  const [exercise, setExercise] = useState<Exercise | null | undefined>(null)
  const [results, setResults] = useState<ExerciseResult[]>([])
  const [error, setError] = useState('')
  // Practice only: the player can ask for easier or harder positions. Rated and assessment sessions never shift.
  const [shift, setShift] = useState(0)
  const profileRef = useRef(profile)
  profileRef.current = profile

  const misses = results.filter((result) => !result.success).length
  const over = index >= family.length || (family.lives !== undefined && misses >= family.lives) || exercise === undefined

  useEffect(() => {
    if (index >= family.length || (family.lives !== undefined && misses >= family.lives)) return
    let live = true
    setExercise(null)
    family.make({ profile: profileRef.current, challenge: policy.challenge + shift, seen: seen.current, index, orientation: 'w', seed })
      .then((next) => { if (live) setExercise(next) })
      .catch(() => { if (live) setError('This exercise could not be loaded. Check your connection and try again.') })
    return () => { live = false }
    // Keyed by id, not the object: callers such as Daily rebuild the family on every render (each solve updates the
    // profile), and reloading here swapped the solved puzzle for a new one, so the session never reached its end.
  }, [index, family.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const done = useCallback((result: ExerciseResult) => setResults((list) => [...list, result]), [])
  const next = useCallback(() => setIndex((value) => value + 1), [])

  const summary: SessionSummary = { total: results.length, solved: results.filter((r) => r.success).length, assisted: results.filter((r) => r.hints || r.revealed).length,
    misses, ms: results.reduce((sum, r) => sum + r.ms, 0) }
  const reported = useRef(false)
  useEffect(() => { if (over && results.length && !reported.current) { reported.current = true; onFinish?.(summary) } })

  const header = <div className="stack" style={{ ['--gap' as string]: '10px' }}>
    {title ?? <h1 className="section-title">{family.title}</h1>}
    <div className="session-bar">
      <Segments total={family.lives ? Math.max(results.length + 1, 5) : family.length} done={results.length} current={0.4} />
      <span className="faint num">{family.lives ? 'Lives ' + Math.max(0, family.lives - misses) : Math.min(results.length + 1, family.length) + ' / ' + family.length}</span>
    </div>
    {family.context === 'practice' && <div className="row difficulty-shift" style={{ ['--gap' as string]: '8px' }}>
      <button className="chip" onClick={() => setShift((value) => Math.max(-400, value - 100))} disabled={shift <= -400}>Easier</button>
      <button className="chip" onClick={() => setShift((value) => Math.min(400, value + 100))} disabled={shift >= 400}>Harder</button>
      <span className="faint" style={{ fontSize: '0.84rem' }} aria-live="polite">{shift ? 'Next positions: ' + Math.abs(shift) + ' points ' + (shift < 0 ? 'easier' : 'harder') + ' than your level.' : 'Positions match your level.'}</span>
    </div>}
    {(family.context === 'rated' || family.context === 'assessment') && <p className="faint" style={{ fontSize: '0.84rem' }}>Counts toward your ratings: no hints, and a puzzle left unanswered counts as a miss.</p>}
  </div>

  if (error) return <div className="empty">{error}<button className="btn" onClick={() => { setError(''); setIndex(index) }}>Try again</button></div>
  if (over) {
    const rate = summary.total ? Math.round(summary.solved / summary.total * 100) : 0
    return <div className="panel pad stack fade-in" style={{ maxWidth: 720, ['--gap' as string]: '18px' }}>
      {title ?? <h1 className="section-title">{family.title}</h1>}
      {exercise === undefined && !results.length ? <p className="muted">There is nothing to practise here yet. {family.id === 'repetition' ? 'Missed puzzles appear here once you have some.' : ''}</p> : <>
        <div className="row" style={{ ['--gap' as string]: '28px' }}>
          <Stat value={summary.solved + ' / ' + summary.total} label="solved without help" />
          <Stat value={rate + '%'} label="independent success rate" />
          <Stat value={summary.assisted ? String(summary.assisted) : '0'} label="used hints (not rated)" />
          <Stat value={summary.total ? Math.round(summary.ms / summary.total / 1000) + ' s' : '–'} label="average time" />
        </div>
        <Coach mood={rate >= 70 ? 'proud' : rate >= 40 ? 'happy' : 'concerned'} messages={[
          rate >= 80 ? say(prefs.coach.personality, 'streak', summary.total) : rate < 40 ? say(prefs.coach.personality, 'struggle', summary.total) : 'Solid work. Every attempt is saved to your profile.',
          family.context === 'rated' || family.context === 'assessment' ? 'First attempts without hints update your ratings. Repeats never do.' : 'Practice with hints helps you learn; only clean first attempts feed your ratings.',
        ]} />
      </>}
      <div className="row"><button className="btn primary" onClick={() => onFinish ? onFinish(summary) : history.back()}>{finishLabel}</button></div>
    </div>
  }
  if (!exercise) return <div className="stage"><div className="stage-board"><div className="board skeleton" /></div><aside className="stage-side">{header}<p className="faint">Choosing the next exercise for you…</p></aside></div>
  return <ExerciseRunner key={exercise.key + index} exercise={exercise} context={family.context} method={method} hintsAllowed={family.hints}
    onDone={done} onNext={next} nextLabel={index + 1 >= family.length ? 'Finish' : 'Next'} header={header} />
}

export function Stat({ value, label }: { value: string; label: string }) {
  return <div className="stat"><div className="num" style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)' }}>{value}</div><div className="faint" style={{ fontSize: '0.85rem' }}>{label}</div></div>
}
