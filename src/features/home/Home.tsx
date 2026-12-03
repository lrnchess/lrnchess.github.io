import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { dailyPlan, gameMotifs, recommend } from '../../core/adaptive.ts'
import { say } from '../../core/coach.ts'
import { milestones } from '../../core/milestones.ts'
import { conceptById, concepts, conceptsByStage, stages, stageTitles } from '../../content/concepts.ts'
import type { Stage } from '../../content/concepts.ts'
import { Board } from '../../chess/Board.tsx'
import { MiniBoard } from '../../chess/MiniBoard.tsx'
import { pieceSrc } from '../../chess/themes.ts'
import { usePrefs, useProfile } from '../../data/store.ts'
import { Link, routes } from '../../app/router.tsx'
import { Icon } from '../../ui/icons.tsx'
import { Coach, Sparkline } from '../../ui/kit.tsx'
import { RatingClock } from '../../ui/RatingClock.tsx'
import { GAMES_MIN, PUZZLE_MIN } from '../../core/skills.ts'
import type { RatingSummary } from '../../core/rating.ts'
import { decorativeMotion } from '../../ui/motion.ts'
import { operaGame } from './operaGame.ts'
import './home.css'

const DAY = 86_400_000
const greeting = () => { const hour = new Date().getHours(); return hour < 5 ? 'Late night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening' }
const taskTitle = { 'review-mistakes': 'Review your mistakes', retention: 'Retention check', learn: 'Learn something new', guided: 'Guided practice', independent: 'Independent practice', applied: 'Play a game' } as const
const stagePiece: Record<Stage, string> = { fundamentals: 'wP', tactics: 'wN', checkmates: 'wK', endgames: 'wR', strategy: 'wB' }

export default function Home() {
  const profile = useProfile()
  const prefs = usePrefs()
  const now = Date.now()
  const plan = useMemo(() => dailyPlan(profile, prefs, concepts, now), [profile, prefs]) // eslint-disable-line react-hooks/exhaustive-deps
  const picks = useMemo(() => recommend(profile, prefs, concepts, now).filter((item) => item.score > -100 && item.state !== 'mastered').slice(0, 3), [profile, prefs]) // eslint-disable-line react-hooks/exhaustive-deps
  const due = profile.cards.filter((card) => card.due <= now)
  const latestMistake = [...profile.cards].sort((a, b) => b.mistake.at - a.mistake.at)[0]
  const first = plan[0]
  const minutes = Math.round(plan.reduce((sum, task) => sum + task.minutes, 0))

  // Activity per day for the last 7 days: real counts of attempts and finished games.
  const week = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const start = new Date(now - (6 - index) * DAY); start.setHours(0, 0, 0, 0)
    const end = start.getTime() + DAY
    const count = profile.attempts.filter((a) => a.at >= start.getTime() && a.at < end).length + profile.games.filter((g) => g.at >= start.getTime() && g.at < end).length
    return { day: start.toLocaleDateString(document.documentElement.lang || undefined, { weekday: 'narrow' }), full: start.toLocaleDateString(document.documentElement.lang || undefined, { weekday: 'long' }), count }
  }), [profile]) // eslint-disable-line react-hooks/exhaustive-deps
  const activeDays = week.filter((day) => day.count > 0).length

  // The coach only says what the data supports.
  const notes: ReactNode[] = [say(prefs.coach.personality, 'welcome', new Date().getDate())]
  if (due.length) notes.push(<>{due.length} saved mistake{due.length === 1 ? ' is' : 's are'} due for review. <Link to={routes.train + '/mistakes'}>Review now</Link></>)
  const motifs = gameMotifs(profile)
  const topMotif = [...motifs.entries()].filter(([, value]) => value.missed >= 2).sort((a, b) => b[1].missed - a[1].missed)[0]
  if (topMotif) notes.push('In your reviewed games you missed ' + topMotif[1].missed + ' ' + topMotif[0].replace(/-/g, ' ') + ' chance' + (topMotif[1].missed === 1 ? '' : 's') + '. It’s in your plan.')
  if (!profile.attempts.length && !profile.games.length) notes.push('I don’t know your strengths yet. A few puzzles or a game will tell me where to start.')

  const stageProgress = stages.map((stage) => {
    const list = conceptsByStage(stage)
    return { stage, total: list.length, done: list.filter((concept) => profile.concepts.get(concept.id)?.mastered).length }
  })
  const currentStage = stageProgress.find((item) => item.done < item.total)?.stage
  const name = prefs.name.trim()
  const nextMilestone = useMemo(() => milestones(profile, prefs, concepts).list.find((item) => !item.reached), [profile, prefs])

  return <div className="home fade-in">
    <section className="home-hero">
      <div className="hero-copy">
        <p className="kicker">{greeting()}{name ? ', ' + name : ''} · {new Date().toLocaleDateString(document.documentElement.lang || undefined, { weekday: 'long' })}</p>
        {first ? <>
          <h1 className="page-title hero-title">Today: <em>{first.concept ? conceptById.get(first.concept)?.title ?? taskTitle[first.kind] : taskTitle[first.kind]}</em>.</h1>
          <p className="lead">{first.reason}</p>
        </> : <h1 className="page-title hero-title">Ready to <em>play</em>?</h1>}
        <div className="row hero-actions">
          <Link to={routes.daily} className="btn primary large"><img src={pieceSrc(prefs.look.pieces, 'bN')} alt="" width="24" height="24" />Start daily training</Link>
          <Link to={routes.play} className="btn large">Play a game</Link>
        </div>
        {plan.length > 0 && <dl className="plan-meta">
          <div><dt>steps</dt><dd>{plan.length}</dd></div>
          <div><dt>minutes</dt><dd>{minutes}</dd></div>
          <div><dt>reviews due</dt><dd>{due.length}</dd></div>
        </dl>}
        <Coach mood={due.length ? 'thinking' : 'happy'} messages={notes} />
      </div>
      <LivingBoard />
    </section>

    <section className="level-band" aria-labelledby="level-title">
      <div className="level-clock"><RatingClock left={{ label: 'Playing Elo', summary: profile.playing }} right={{ label: 'Puzzle rating', summary: profile.puzzle }} /></div>
      <div className="stack level-copy">
        <h2 id="level-title" className="section-title">Your level</h2>
        <p className="lead">{levelLine(profile.playing, 'playing estimate', GAMES_MIN, 'rated games')} {levelLine(profile.puzzle, 'puzzle rating', PUZZLE_MIN, 'rated puzzles')}</p>
        {profile.playing.history.length >= 2 && profile.playing.rating !== null && <Sparkline points={profile.playing.history.map((point) => point.rating)} width={300} label="Playing estimate over time" />}
        {nextMilestone && <p className="next-milestone"><span className="muted">Next milestone</span> <Link to={routes.progress}>{nextMilestone.title}</Link></p>}
        <div className="row"><Link to={routes.progress} className="btn">Your full profile<Icon name="next" /></Link></div>
        <p className="faint" style={{ fontSize: '0.82rem' }}>lrnchess training estimates with a 95% range. Not FIDE, Chess.com or Lichess ratings.</p>
      </div>
    </section>

    <section aria-labelledby="journey-title">
      <div className="section-head"><h2 id="journey-title" className="section-title">Your road through chess</h2><span className="rule" /></div>
      <div className="journey">
        <svg className="route" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><path d="M100 62 V140 H300 M300 140 V62 H500 M500 62 V140 H700 M700 140 V62 H900" /></svg>
        {stageProgress.map((item, index) => <Link key={item.stage} to={routes.learn} className={'journey-stage' + (item.stage === currentStage ? ' current' : '')}>
          <span className="coord" aria-hidden="true">{'abcde'[index]}1</span>
          {item.stage === currentStage && <span className="here">You are here</span>}
          <img src={pieceSrc(prefs.look.pieces, stagePiece[item.stage])} alt="" width="60" height="60" />
          <span><strong>{stageTitles[item.stage]}</strong>
            <span className="meter" aria-hidden="true"><i style={{ ['--w' as string]: item.done / item.total * 100 + '%' }} /></span>
            <small>{item.done ? item.done + ' of ' + item.total + ' mastered' : item.total + ' concepts · not started'}</small></span>
        </Link>)}
      </div>
    </section>

    <div className="home-grid">
      <section className="panel pad stack">
        <div className="row"><h2 className="section-title">Picked for you</h2><span className="spacer" /><Link to={routes.learn} className="btn small quiet">Your path<Icon name="next" /></Link></div>
        {picks.length ? <ul className="picks">{picks.map((item) => <li key={item.concept.id}>
          <Link to={routes.learn + '/' + item.concept.id}><span className="pick-square" aria-hidden="true"><img src={pieceSrc(prefs.look.pieces, stagePiece[item.concept.stage])} alt="" width="34" height="34" /></span>
            <span><strong>{item.concept.title}</strong><small>{item.reasons[0]?.text ?? item.concept.summary}</small></span></Link>
        </li>)}</ul> : <p className="muted">Everything recommended is mastered. Explore the skill tree for more.</p>}
      </section>

      <section className="panel pad stack">
        <h2 className="section-title">This week</h2>
        <ol className="week" aria-label={'Active on ' + activeDays + ' of the last 7 days'}>
          {week.map((day, index) => <li key={index} className={day.count ? 'on' : ''} style={{ ['--d' as string]: index }} data-tip={day.full + ': ' + day.count + ' activities'} aria-label={day.full + ': ' + day.count + ' activities'}>
            <span aria-hidden="true">{day.day}</span><span className="sr-only">{day.full}: {day.count} activities</span></li>)}
        </ol>
        <p className="muted" style={{ fontSize: '0.9rem' }}>{activeDays ? 'Active on ' + activeDays + ' of the last 7 days.' : 'No activity in the last 7 days yet.'}</p>
      </section>

      {latestMistake && <section className="panel pad stack">
        <h2 className="section-title">From your games</h2>
        <div className="row" style={{ alignItems: 'start', ['--gap' as string]: '16px' }}>
          <MiniBoard fen={latestMistake.mistake.fen} orientation={latestMistake.mistake.fen.split(' ')[1] as 'w' | 'b'} size={132} label="A position from your mistake notebook" />
          <div className="stack" style={{ flex: 1, minWidth: 160 }}>
            <p className="muted">You played a move here that lost ground{latestMistake.mistake.motif ? ' and missed a ' + latestMistake.mistake.motif.replace(/-/g, ' ') : ''}. Can you find the better move now?</p>
            <Link to={routes.train + '/mistakes'} className="btn small">Try it again</Link>
          </div>
        </div>
      </section>}
    </div>
  </div>
}

/** One honest sentence per rating: the range when there is one, otherwise how much evidence is still needed. */
function levelLine(summary: RatingSummary, name: string, min: number, unit: string) {
  if (summary.rating !== null) return 'Your ' + name + ' is ' + summary.rating + ', most likely between ' + summary.low + ' and ' + summary.high + (summary.status === 'established' ? '.' : ' (still provisional).')
  const left = Math.max(1, min - summary.samples)
  return 'Your ' + name + ' appears after ' + left + ' more ' + (left === 1 ? unit.replace(/s$/, '') : unit) + '.'
}

/** Morphy's Opera Game replaying on a framed board. Shows the final position when motion is reduced or off. */
function LivingBoard() {
  const { look } = usePrefs()
  const moving = decorativeMotion(look.animation) && !look.performance
  const [index, setIndex] = useState(moving ? -1 : operaGame.length - 1)
  useEffect(() => {
    if (!moving) { setIndex(operaGame.length - 1); return }
    const end = index >= operaGame.length - 1
    const timer = window.setTimeout(() => { if (!document.hidden) setIndex(end ? -1 : index + 1) }, index < 0 ? 1600 : end ? 4000 : 1400)
    return () => window.clearTimeout(timer)
  }, [index, moving])
  const current = index >= 0 ? operaGame[index] : null
  return <figure className="living-board">
    <div className="living-stand">
      <Board fen={current ? current[0] : 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'} lastMove={current ? [current[1], current[2]] : null} coordinates
        label={'Morphy’s Opera Game, Paris 1858' + (current ? ', after ' + current[3] : '')} />
    </div>
    <figcaption><span><strong>Morphy – Duke Karl &amp; Count Isouard</strong> · Paris 1858</span><span className="sheet-line" aria-hidden="true">{current ? current[3] : ' '}</span></figcaption>
  </figure>
}
