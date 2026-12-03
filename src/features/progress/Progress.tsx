import { useMemo, useState } from 'react'
import { teachingStats } from '../../core/adaptive.ts'
import { chessDna, DNA_MIN_GAMES } from '../../core/dna.ts'
import type { ImportedGameEvent } from '../../core/events.ts'
import { skills } from '../../core/events.ts'
import { buildProfile, firstAttempts } from '../../core/profile.ts'
import type { Profile } from '../../core/profile.ts'
import type { RatingSummary } from '../../core/rating.ts'
import { insights, puzzleMeasured } from '../../core/insights.ts'
import type { Insight } from '../../core/insights.ts'
import { skillNames } from '../../core/skills.ts'
import { milestones } from '../../core/milestones.ts'
import type { Milestone } from '../../core/milestones.ts'
import type { Prefs } from '../../core/prefs.ts'
import { pieceSrc } from '../../chess/themes.ts'
import { conceptById } from '../../content/concepts.ts'
import { families } from '../train/families.ts'
import { concepts } from '../../content/concepts.ts'
import { uncountedCount, useEvents, usePrefs, useProfile } from '../../data/store.ts'
import { Link, routes } from '../../app/router.tsx'
import { Icon } from '../../ui/icons.tsx'
import { formatDate, RatingBand, Sparkline } from '../../ui/kit.tsx'
import { RatingClock } from '../../ui/RatingClock.tsx'
import './progress.css'

const DAY = 86_400_000
const methodNames = { explanation: 'Explanation', visual: 'Visual walkthrough', guided: 'Guided discovery', comparison: 'Comparison', repetition: 'Repetition', 'play-it-out': 'Play it out' } as const
// Ranks follow mastered concepts (a measured achievement), never ratings or time spent.
const ranks = [{ at: 0, name: 'Pawn', glyph: '♙' }, { at: 4, name: 'Knight', glyph: '♘' }, { at: 10, name: 'Bishop', glyph: '♗' }, { at: 18, name: 'Rook', glyph: '♖' }, { at: 27, name: 'Queen', glyph: '♕' }, { at: 36, name: 'King', glyph: '♔' }]

/** Whether a rating change is larger than the combined uncertainty of the two estimates (about 95%). */
function change(then: RatingSummary, now: RatingSummary) {
  if (then.rating === null || now.rating === null) return null
  const delta = now.rating - then.rating
  const noise = Math.round(2 * Math.sqrt(then.rd ** 2 + now.rd ** 2))
  return { delta, noise, real: Math.abs(delta) > noise }
}

export default function Progress() {
  const profile = useProfile()
  const prefs = usePrefs()
  const events = useEvents()
  const [days, setDays] = useState(30)
  const past = useMemo(() => buildProfile(events.filter((event) => event.at < Date.now() - days * DAY), Date.now() - days * DAY), [events, days])
  const dna = useMemo(() => chessDna([...profile.games.slice(-40), ...events.filter((event): event is ImportedGameEvent => event.type === 'imported').slice(-40)]), [profile.games, events])
  const mastered = concepts.filter((concept) => profile.concepts.get(concept.id)?.mastered).length
  const rank = [...ranks].reverse().find((item) => mastered >= item.at)!
  const nextRank = ranks.find((item) => item.at > mastered)
  const methods = teachingStats(profile.attempts).filter((stat) => stat.total > 0)
  const records = useMemo(() => personalRecords(profile), [profile])

  return <div className="progress fade-in">
    <header className="stack" style={{ ['--gap' as string]: '10px' }}>
      <h1 className="page-title">Your <em>progress</em>.</h1>
      <p className="lead">Every number here is measured from your own play, with an honest range. lrnchess ratings are training estimates, not FIDE, Chess.com or Lichess ratings.</p>
      {uncountedCount() > 0 && <p className="faint" style={{ fontSize: '0.88rem' }}>{uncountedCount() === 1 ? 'One puzzle attempt' : uncountedCount() + ' puzzle attempts'} from before Beta 0.1.3 {uncountedCount() === 1 ? 'is' : 'are'} not counted: those puzzles opened one move late, so they could not measure anything. They stay in your saved history and backups.</p>}
    </header>

    <section className="clock-row">
      <RatingClock left={{ label: 'Playing Elo', summary: profile.playing }} right={{ label: 'Puzzle rating', summary: profile.puzzle }} />
      <div className="stack" style={{ ['--gap' as string]: '16px' }}>
      <RatingCard title="Playing Elo" summary={profile.playing} goal={prefs.goals.target} note="From rated, unassisted games against the computer." />
      <RatingCard title="Puzzle rating" summary={profile.puzzle} note="From first, unassisted attempts at rated puzzles." />
      </div>
    </section>

    <Profile profile={profile} />

    <Milestones profile={profile} prefs={prefs} />

    <section className="panel pad stack">
      <h2 className="section-title">Skills</h2>
      <p className="faint" style={{ fontSize: '0.88rem' }}>Each skill needs at least 8 clean first attempts before a number appears. A skill check measures one skill in eight fresh puzzles.</p>
      <div className="skill-grid">{skills.map((skill) => <div key={skill} className="stack skill-cell" style={{ ['--gap' as string]: '6px' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><strong>{skillNames[skill]}</strong>{profile.skills[skill].rating !== null && <span className="num muted">{profile.skills[skill].rating}</span>}</div>
        <RatingBand summary={profile.skills[skill]} compact />
        {puzzleMeasured.includes(skill)
          ? <Link to={routes.lab + '/check-' + skill} className="btn small quiet" aria-label={'Skill check for ' + skillNames[skill].toLowerCase()}>{profile.skills[skill].rating === null ? 'Run a skill check' : 'Check again'}<Icon name="next" /></Link>
          : <small className="faint">No rated exercises measure this yet.</small>}
      </div>)}</div>
    </section>

    <section className="panel pad stack">
      <div className="row"><h2 className="section-title">Time machine</h2><span className="spacer" />
        <div className="chips">{[7, 30, 90, 365].map((value) => <button key={value} className="chip" aria-pressed={days === value} onClick={() => setDays(value)}>{value === 365 ? '1 year' : value + ' days'}</button>)}</div></div>
      <p className="faint" style={{ fontSize: '0.88rem' }}>You now versus {days === 365 ? 'a year' : days + ' days'} ago. A change only counts as real when it is bigger than the uncertainty of both estimates.</p>
      <table className="compare"><thead><tr><th scope="col">Measure</th><th scope="col">Then</th><th scope="col">Now</th><th scope="col">Change</th></tr></thead><tbody>
        {([['Playing Elo', past.playing, profile.playing], ['Puzzle rating', past.puzzle, profile.puzzle], ...skills.map((skill) => [skillNames[skill], past.skills[skill], profile.skills[skill]] as const)] as const)
          .filter(([, then, now]) => then.rating !== null || now.rating !== null).map(([label, then, now]) => {
            const diff = change(then, now)
            return <tr key={label}><th scope="row">{label}</th><td className="num">{then.rating ?? 'Not assessed'}</td><td className="num">{now.rating ?? 'Not assessed'}</td>
              <td>{diff ? <span className={diff.real ? (diff.delta > 0 ? 'good-text' : 'bad-text') : 'faint'}>{(diff.delta > 0 ? '+' : '') + diff.delta}{diff.real ? '' : ' (within noise ±' + diff.noise + ')'}</span> : <span className="faint">—</span>}</td></tr>
          })}
        <tr><th scope="row">Concepts mastered</th><td className="num">{concepts.filter((concept) => past.concepts.get(concept.id)?.mastered).length}</td><td className="num">{mastered}</td><td /></tr>
      </tbody></table>
      {profile.playing.rating === null && profile.puzzle.rating === null && <p className="muted">Not enough evidence yet. Play rated games or solve rated puzzles and this fills in.</p>}
    </section>

    <div className="progress-grid">
      <section className="panel pad stack">
        <h2 className="section-title">Rank</h2>
        <div className="row" style={{ ['--gap' as string]: '16px' }}><span className="rank-glyph" aria-hidden="true">{rank.glyph}</span>
          <div><strong style={{ fontSize: '1.2rem' }}>{rank.name}</strong><p className="muted">{mastered} of {concepts.length} concepts mastered.{nextRank ? ' ' + (nextRank.at - mastered) + ' more for ' + nextRank.name + '.' : ' Every concept mastered.'}</p></div></div>
        <p className="faint" style={{ fontSize: '0.85rem' }}>Ranks follow mastery tests passed, not time spent.</p>
      </section>

      <section className="panel pad stack">
        <h2 className="section-title">Personal records</h2>
        <dl className="records">
          <dt>Highest playing Elo</dt><dd className="num">{profile.playing.peak ?? 'Not assessed'}</dd>
          <dt>Highest puzzle rating</dt><dd className="num">{profile.puzzle.peak ?? 'Not assessed'}</dd>
          <dt>Longest clean puzzle streak</dt><dd className="num">{records.streak || '—'}</dd>
          <dt>Strongest computer beaten in a rated game</dt><dd className="num">{records.bestWin ?? '—'}</dd>
          <dt>Most active day</dt><dd>{records.busiest ? records.busiest.count + ' activities on ' + formatDate(records.busiest.at) : '—'}</dd>
        </dl>
      </section>

      <section className="panel pad stack">
        <h2 className="section-title">How you learn best</h2>
        {methods.length ? <><p className="faint" style={{ fontSize: '0.85rem' }}>Success on the first practice position after each kind of lesson. Small samples are wide ranges; lrnchess keeps testing.</p>
          <ul className="methods">{methods.map((stat) => <li key={stat.method}><span>{methodNames[stat.method]}</span>
            <span className="num">{stat.solved}/{stat.total}{stat.total >= 4 ? ' · ' + Math.round(stat.rate * 100) + '% (' + Math.round(stat.low * 100) + '–' + Math.round(stat.high * 100) + '%)' : ' · too few to compare'}</span></li>)}</ul></>
          : <p className="muted">Not assessed yet. lrnchess tries different ways of teaching as you take lessons, then measures which ones work for you.</p>}
      </section>
    </div>

    <section className="panel pad stack">
      <div className="row"><h2 className="section-title"><Icon name="dna" /> Chess DNA</h2><span className="spacer" /><span className="faint">{dna.games} game{dna.games === 1 ? '' : 's'}, {dna.moves} of your moves</span></div>
      {dna.enough ? <div className="dna">{dna.traits.map((trait) => <div key={trait.id} className="trait">
        <div className="row" style={{ justifyContent: 'space-between' }}><strong>{trait.title}</strong><span className="num muted">{Math.round(trait.rate * 100)}%</span></div>
        <div className="band" role="img" aria-label={trait.title + ': ' + Math.round(trait.rate * 100) + ' percent ' + trait.unit + ', likely ' + Math.round(trait.lowBound * 100) + ' to ' + Math.round(trait.highBound * 100) + ' percent'}>
          <div className="range" style={{ left: trait.lowBound * 100 + '%', width: (trait.highBound - trait.lowBound) * 100 + '%' }} /><div className="mark" style={{ left: trait.rate * 100 + '%' }} /></div>
        <div className="row faint" style={{ justifyContent: 'space-between', fontSize: '0.8rem' }}><span>{trait.low}</span><span>{trait.high}</span></div>
        <small className="faint">{trait.count} of {trait.total} {trait.unit}.</small>
      </div>)}</div>
        : <p className="muted">Not assessed yet: Chess DNA needs at least {DNA_MIN_GAMES} games (you have {dna.games}). <Link to={routes.play}>Play a game</Link> or import games in Review.</p>}
      <p className="faint" style={{ fontSize: '0.85rem' }}>DNA describes how you tend to play, not how well. It never locks you into a style.</p>
    </section>
  </div>
}

const ambitionText: Record<Prefs['goals']['ambition'], string> = { fun: 'playing for fun', confidence: 'more confidence', potential: 'reaching your potential',
  elo: 'a higher rating', competitive: 'competitive play', grandmaster: 'the grandmaster dream', custom: 'your own goal' }

/** The road to the player's ambition, drawn as a pawn marching up a file toward promotion. */
function Milestones({ profile, prefs }: { profile: ReturnType<typeof useProfile>; prefs: Prefs }) {
  const { list, goal } = useMemo(() => milestones(profile, prefs, concepts), [profile, prefs])
  const reached = list.filter((item) => item.reached)
  const open = list.filter((item) => !item.reached)
  let shown = open.slice(0, 5)
  if (goal && !goal.reached && !shown.includes(goal)) shown = [...shown.slice(0, 4), goal]
  const squares = [...reached.slice(-2), ...shown]
  const current = squares.find((item) => !item.reached)
  const href = (item: Milestone) => item.link === 'check' ? routes.lab + '/check-' + item.skill : item.link === 'learn' ? routes.learn : item.link === 'progress' ? routes.progress : routes.play
  return <section className="panel pad stack" aria-labelledby="milestones-title">
    <div className="row"><h2 id="milestones-title" className="section-title">Milestones toward {ambitionText[prefs.goals.ambition]}</h2><span className="spacer" />
      <Link to={routes.settings + '?section=goals'} className="btn small quiet">Edit goals</Link></div>
    <ol className="promotion">{squares.map((item, index) => {
      const isGoal = item === goal || index === squares.length - 1
      return <li key={item.id} className={(item.reached ? 'reached' : '') + (item === current ? ' current' : '') + (isGoal ? ' goal' : '')}>
        <Link to={href(item)} className="promo-square" aria-label={item.title + (item.reached ? ', reached' : item === current ? ', next' : '')}>
          <span className="rank-no" aria-hidden="true">{index + 2}</span>
          {item === current ? <img src={pieceSrc(prefs.look.pieces, 'wP')} alt="" width="44" height="44" />
            : isGoal ? <img className="ghost" src={pieceSrc(prefs.look.pieces, 'wQ')} alt="" width="44" height="44" />
            : item.reached ? <span className="wax"><img src={pieceSrc(prefs.look.pieces, sealPiece(item))} alt="" width="34" height="34" /></span> : null}
        </Link>
        <strong>{item.title}</strong>
        <small>{item.reached && item.reachedAt ? 'Reached ' + formatDate(item.reachedAt) : item.detail}</small>
      </li>
    })}</ol>
    {prefs.goals.ambition === 'grandmaster' && <p className="faint" style={{ fontSize: '0.85rem' }}>The grandmaster title is awarded by FIDE for official over-the-board results. lrnchess can train you toward that level; it cannot award titles, and its estimates are not FIDE ratings.</p>}
  </section>
}

/** The piece pressed into each milestone's wax seal. */
const sealPiece = (item: Milestone) => item.id.startsWith('stage-') ? 'wR' : item.id.startsWith('elo-measured') ? 'wK' : item.id.startsWith('elo-') ? 'wQ' : item.id.startsWith('measure-') || item.id.startsWith('lift-') ? 'wN' : 'wP'

const annotation = { strength: '!', weakness: '?', habit: '?!' } as const

/** What lrnchess can honestly say about the player, each claim with its evidence and a next step. */
function Profile({ profile }: { profile: ReturnType<typeof useProfile> }) {
  const { found, unknown } = useMemo(() => insights(profile), [profile])
  const columns = [
    { kind: 'strength', title: 'Strengths', empty: 'None measured yet. A strength appears when one skill stands clearly above your overall level.' },
    { kind: 'weakness', title: 'To work on', empty: 'None measured yet. Weaknesses appear from skill ratings, reviewed games and retention checks.' },
    { kind: 'habit', title: 'Habits', empty: 'Nothing notable in how you train so far.' },
  ] as const
  return <section className="panel pad stack insights" aria-labelledby="insights-title">
    <div className="row"><h2 id="insights-title" className="section-title">What lrnchess knows about you</h2></div>
    <p className="faint" style={{ fontSize: '0.88rem' }}>Only what your results show. <strong>Clear</strong> means the 95% range supports it; <strong>likely</strong> means a lean that more evidence may change.</p>
    <div className="insight-columns">{columns.map((column) => {
      const items = found.filter((item) => item.kind === column.kind)
      return <div key={column.kind} className={'insight-column ' + column.kind}>
        <h3><span className="glyph" aria-hidden="true">{annotation[column.kind]}</span>{column.title}</h3>
        {items.length ? <ul>{items.slice(0, 4).map((item, index) => <li key={index}><InsightItem item={item} /></li>)}</ul> : <p className="faint">{column.empty}</p>}
      </div>
    })}</div>
    {unknown.length > 0 && <p className="muted unknown-line"><strong>Not assessed yet:</strong> {unknown.map((skill) => skillNames[skill].toLowerCase()).join(', ')}.</p>}
  </section>
}

function InsightItem({ item }: { item: Insight }) {
  const practice = item.skill && families.find((family) => family.skill === item.skill)
  const concept = item.concept ? conceptById.get(item.concept) : undefined
  return <>
    <div className="row" style={{ ['--gap' as string]: '8px' }}><strong>{item.title}</strong><span className={'tag ' + item.confidence}>{item.confidence}</span></div>
    <small>{item.evidence}</small>
    {item.kind === 'weakness' && (concept ? <Link to={routes.learn + '/' + concept.id}>Study {concept.title.toLowerCase()}</Link>
      : practice ? <Link to={routes.lab + '/' + practice.id}>Practise: {practice.title.toLowerCase()}</Link> : null)}
  </>
}

function RatingCard({ title, summary, goal, note }: { title: string; summary: RatingSummary; goal?: number; note: string }) {
  return <div className="panel pad stack ticket">
    <div className="row" style={{ justifyContent: 'space-between' }}><h2 className="section-title">{title}</h2>{summary.rating !== null && <span className="tag">{summary.status}</span>}</div>
    <RatingBand summary={summary} goal={goal} compact />
    {summary.rating !== null && summary.history.length >= 2 && <Sparkline points={summary.history.map((point) => point.rating)} width={320} height={56} label={title + ' over time'} />}
    <p className="faint" style={{ fontSize: '0.85rem' }}>{note} {summary.samples} counted so far.{goal ? ' Goal: ' + goal + '.' : ''}</p>
  </div>
}

function personalRecords(profile: Profile) {
  let streak = 0, run = 0
  for (const attempt of firstAttempts(profile.attempts).filter((item) => item.context === 'rated').sort((a, b) => a.at - b.at)) {
    run = attempt.success && !attempt.hints && !attempt.revealed ? run + 1 : 0
    streak = Math.max(streak, run)
  }
  const wins = profile.games.filter((game) => game.rated && !game.assisted && game.result === 1).map((game) => game.level)
  const byDay = new Map<string, { at: number; count: number }>()
  for (const item of [...profile.attempts, ...profile.games]) {
    const key = new Date(item.at).toDateString()
    const entry = byDay.get(key) ?? { at: item.at, count: 0 }
    entry.count += 1
    byDay.set(key, entry)
  }
  const busiest = [...byDay.values()].sort((a, b) => b.count - a.count)[0]
  return { streak, bestWin: wins.length ? Math.max(...wins) : null, busiest }
}
