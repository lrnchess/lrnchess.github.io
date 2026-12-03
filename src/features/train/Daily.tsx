import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { dailyPlan } from '../../core/adaptive.ts'
import type { DailyTask } from '../../core/adaptive.ts'
import { sessionLengths } from '../../core/prefs.ts'
import { conceptById, concepts } from '../../content/concepts.ts'
import { getKv, setKv, usePrefs, useProfile } from '../../data/store.ts'
import { Link, navigate, routes } from '../../app/router.tsx'
import { Icon } from '../../ui/icons.tsx'
import type { IconName } from '../../ui/icons.tsx'
import { Coach, Segmented } from '../../ui/kit.tsx'
import { recordStage } from '../learn/stages.ts'
import { conceptFamily, familyById } from './families.ts'
import { MistakeSession } from './MistakeReview.tsx'
import { Session } from './Session.tsx'

const ConceptLesson = lazy(() => import('../learn/ConceptLesson.tsx'))

interface DailyState { date: string; tasks: DailyTask[]; done: number[]; skipped: number[]; startedAt: number }
const today = () => new Date().toDateString()
const icons: Record<DailyTask['kind'], IconName> = { 'review-mistakes': 'undo', retention: 'shield', learn: 'learn', guided: 'hint', independent: 'train', applied: 'play' }
const titles: Record<DailyTask['kind'], string> = { 'review-mistakes': 'Review your mistakes', retention: 'Retention check', learn: 'New concept', guided: 'Guided practice', independent: 'Independent practice', applied: 'Play it in a game' }

/** Daily Training: built from goals, ratings, weaknesses, retention and time. Saved as it goes, so it resumes. */
export default function Daily() {
  const profile = useProfile()
  const prefs = usePrefs()
  const [state, setState] = useState<DailyState | null>(null)
  const [active, setActive] = useState<number | null>(null)
  const [minutes, setMinutes] = useState(prefs.goals.minutes)

  useEffect(() => {
    void getKv<DailyState>('daily').then((saved) => {
      if (saved && saved.date === today() && Array.isArray(saved.tasks)) setState(saved)
      else setState({ date: today(), tasks: dailyPlan(profile, prefs, concepts, Date.now(), minutes), done: [], skipped: [], startedAt: Date.now() })
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (state) void setKv('daily', state) }, [state])

  const fresh = state && !state.done.length && !state.skipped.length
  function replan(length: number) {
    setMinutes(length)
    setState({ date: today(), tasks: dailyPlan(profile, prefs, concepts, Date.now(), length), done: [], skipped: [], startedAt: Date.now() })
  }
  const complete = (index: number) => { setState((s) => s && { ...s, done: [...new Set([...s.done, index])] }); setActive(null) }
  const skip = (index: number) => setState((s) => s && { ...s, skipped: [...new Set([...s.skipped, index])] })
  // Applied practice counts as done once a game is finished after today's session started.
  const playedToday = useMemo(() => state ? profile.games.some((game) => game.at > state.startedAt) : false, [profile.games, state])
  useEffect(() => {
    if (!state || !playedToday) return
    const applied = state.tasks.findIndex((task) => task.kind === 'applied')
    if (applied >= 0 && !state.done.includes(applied)) setState({ ...state, done: [...state.done, applied] })
  }, [playedToday]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!state) return null
  const next = state.tasks.findIndex((_, index) => !state.done.includes(index) && !state.skipped.includes(index))
  const finished = next === -1
  const left = state.tasks.reduce((sum, task, index) => sum + (state.done.includes(index) || state.skipped.includes(index) ? 0 : task.minutes), 0)

  if (active !== null) {
    const task = state.tasks[active]
    const concept = task.concept ? conceptById.get(task.concept) : undefined
    const header = <div className="row"><button className="btn quiet small" onClick={() => setActive(null)}><Icon name="back" />Session</button><span className="faint">{titles[task.kind]}{concept ? ': ' + concept.title : ''}</span></div>
    if (task.kind === 'review-mistakes') return <div className="stack">{header}<MistakeSession limit={task.count} onFinish={() => complete(active)} /></div>
    if (task.kind === 'learn' && concept) return <div className="stack">{header}<Suspense fallback={null}><ConceptLesson concept={concept} onDone={() => { recordStage(concept.id, 'learn'); complete(active) }} /></Suspense></div>
    if ((task.kind === 'guided' || task.kind === 'retention') && concept) {
      const family = conceptFamily(concept.id, task.kind)!
      return <div className="stack">{header}<Session family={{ ...family, length: task.count }} onFinish={(summary) => { recordStage(concept.id, task.kind as 'guided', summary); complete(active) }} finishLabel="Continue session" /></div>
    }
    if (task.kind === 'independent') return <div className="stack">{header}<Session family={{ ...familyById.get('adaptive')!, length: task.count }} onFinish={() => complete(active)} finishLabel="Continue session" /></div>
  }

  return <div className="daily-layout fade-in">
    <aside className="stack" style={{ ['--gap' as string]: '14px' }}>
      <h1 className="page-title" style={{ fontSize: '2.3rem' }}>Today’s <em>session</em></h1>
      <p className="muted">{finished ? 'All done for today.' : left + ' minutes left · ' + (state.tasks.length - state.done.length - state.skipped.length) + ' activities'}</p>
      {fresh && <div className="stack" style={{ ['--gap' as string]: '6px' }}>
        <span className="faint" style={{ fontSize: '0.88rem' }}>Time available</span>
        <Segmented label="Session length" value={minutes} onChange={replan} options={sessionLengths.map((value) => ({ value, label: value + 'm' }))} />
      </div>}
      <Coach mood={finished ? 'proud' : 'idle'} messages={[finished ? 'That’s today’s plan complete. Come back tomorrow, or keep going in the laboratory.'
        : 'I built this from your goals, ratings, weak spots and what’s due for review. Tap any activity to see why it’s here.']} />
    </aside>
    <section className="stack" style={{ ['--gap' as string]: '14px' }}>
      <ol className="task-list">
        {state.tasks.map((task, index) => {
          const done = state.done.includes(index), skipped = state.skipped.includes(index)
          const concept = task.concept ? conceptById.get(task.concept) : undefined
          return <li key={index} className={'task' + (done ? ' done' : '') + (index === next ? ' current' : '')}>
            <span className="badge">{done ? <Icon name="check" /> : <Icon name={icons[task.kind]} />}</span>
            <div><strong>{titles[task.kind]}{concept ? ': ' + concept.title : ''}</strong>
              <small>{skipped ? 'Skipped' : task.reason}</small></div>
            <div className="row" style={{ gap: 6 }}>
              <span className="faint num" style={{ fontSize: '0.85rem' }}>{Math.round(task.minutes)} min</span>
              {!done && !skipped && (task.kind === 'applied'
                ? <Link className={'btn small' + (index === next ? ' primary' : '')} to={routes.play + '?mode=rated'}>Play</Link>
                : <button className={'btn small' + (index === next ? ' primary' : '')} onClick={() => setActive(index)}>{index === next ? 'Start' : 'Do now'}</button>)}
              {!done && !skipped && <button className="btn small quiet" onClick={() => skip(index)} aria-label={'Skip ' + titles[task.kind]}>Skip</button>}
            </div>
          </li>
        })}
      </ol>
      {finished && <div className="row"><button className="btn primary" onClick={() => navigate(routes.train)}>Open the laboratory</button><button className="btn" onClick={() => replan(minutes)}>Build another session</button></div>}
    </section>
  </div>
}
