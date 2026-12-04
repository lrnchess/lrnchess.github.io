import { lazy, Suspense, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { ImportedGameEvent, PlacementEvent } from '../../core/events.ts'
import { GAMES_MIN } from '../../core/skills.ts'
import { record, setPrefs, usePrefs, useProfile } from '../../data/store.ts'
import { navigate, routes } from '../../app/router.tsx'
import { useT } from '../../i18n.ts'
import { Icon } from '../../ui/icons.tsx'
import { Owl } from '../../ui/Owl.tsx'
import { Logo } from '../../ui/Logo.tsx'
import { Coach, DraftInput, Segments } from '../../ui/kit.tsx'
import { Customize } from '../customize/Customize.tsx'
import { CoachEditor, GoalsEditor } from '../settings/editors.tsx'
import { Game, START } from '../play/Game.tsx'
import type { GameSetup } from '../play/Game.tsx'
import { ExerciseRunner } from '../train/ExerciseRunner.tsx'
import { coordinateExercise, bestCaptureExercise } from '../train/exercises.ts'
import '../learn/learn.css'
import './onboarding.css'

const MeetPieces = lazy(() => import('../learn/MeetPieces.tsx'))

const STEPS = ['Welcome', 'Your coach', 'Look and sound', 'Your goals', 'Placement', 'Tutorial', 'Ready'] as const
const setStep = (step: number) => setPrefs((p) => ({ ...p, onboarding: { ...p.onboarding, step } }))
const finish = () => { setPrefs((p) => ({ ...p, onboarding: { ...p.onboarding, done: true, step: 0 } })); navigate(routes.home, { replace: true }) }

/** Every step can be skipped or left for later; progress is kept in prefs so a reload resumes the same step. */
export default function Onboarding() {
  const prefs = usePrefs()
  const t = useT()
  const step = Math.min(prefs.onboarding.step, STEPS.length - 1)
  const go = (next: number) => { setStep(Math.max(0, Math.min(STEPS.length - 1, next))); window.scrollTo({ top: 0 }) }
  const nav = (extra?: ReactNode, canContinue = true) => <div className="onboard-nav">
    {step > 0 && <button className="btn quiet" onClick={() => go(step - 1)}><Icon name="back" />{t('Back')}</button>}
    <span className="spacer" />
    {step < STEPS.length - 1 && <button className="btn quiet" onClick={finish}>{t('Finish later')}</button>}
    {extra}
    {step < STEPS.length - 1 && <button className={'btn' + (canContinue ? ' primary' : '')} onClick={() => go(step + 1)}>{canContinue ? t('Continue') : t('Skip')}<Icon name="next" /></button>}
  </div>

  return <div className="onboard fade-in">
    <header className="onboard-head">
      <span className="brand" role="img" aria-label="lrnchess"><Logo /></span>
      <div className="onboard-progress"><Segments total={STEPS.length} done={step} /><span className="faint">{STEPS[step]} · {step + 1} of {STEPS.length}</span></div>
    </header>
    {step === 0 && <Welcome next={() => go(1)} />}
    {step === 1 && <section className="onboard-step"><h1 className="page-title">Meet your <em>coach</em>.</h1>
      <p className="lead">Choose how {prefs.coach.name} looks and talks. Personality changes how hints and challenges are offered, never the chess facts. You can change all of this later.</p>
      <CoachEditor />{nav()}</section>}
    {step === 2 && <section className="onboard-step"><h1 className="page-title">Make it <em>yours</em>.</h1>
      <p className="lead">Every board, piece set, theme and sound is free. Move the pieces to try them.</p>
      <Customize sections={['presets', 'board', 'site', 'sound']} />{nav()}</section>}
    {step === 3 && <section className="onboard-step"><h1 className="page-title">What are you <em>playing for</em>?</h1>
      <p className="lead">Your goals shape your path and daily plan. Nothing here is required.</p>
      <GoalsEditor />{nav()}</section>}
    {step === 4 && <Placement nav={nav} />}
    {step === 5 && <Tutorial nav={nav} />}
    {step === 6 && <Ready />}
  </div>
}

function Welcome({ next }: { next: () => void }) {
  const prefs = usePrefs()
  const t = useT()
  return <section className="onboard-welcome">
    <div className="onboard-owl"><Owl coach={prefs.coach} mood="happy" title="Your coach, an owl" /></div>
    <div className="stack" style={{ ['--gap' as string]: '18px' }}>
      <h1 className="page-title display">A chess teacher that <em>learns you</em>.</h1>
      <p className="lead">lrnchess studies how you play and how you learn best, then shapes lessons, puzzles and games around you. It’s free, there are no accounts, and everything stays on this device.</p>
      <label className="field" style={{ maxWidth: 360 }}><span>What should your coach call you? (optional)</span>
        <DraftInput className="input" value={prefs.name} maxLength={30} autoComplete="given-name" onCommit={(name) => setPrefs((p) => ({ ...p, name }))} /></label>
      <div className="row"><button className="btn primary large" onClick={next}>{t('Start')}<Icon name="next" /></button>
        <button className="btn quiet" onClick={finish}>Skip setup</button></div>
      <p className="faint" style={{ fontSize: '0.85rem' }}>About five minutes. Every step can be skipped and changed later in Settings.</p>
    </div>
  </section>
}

// Placement ---------------------------------------------------------------------------------------------------

type Method = 'choose' | 'games' | 'import' | 'known'
// A self-description is a prior with wide uncertainty; only games, imports or a stated rating narrow it.
const experience = [
  { label: 'I’m new to chess', rating: 400, rd: 250 },
  { label: 'I know the rules', rating: 700, rd: 250 },
  { label: 'I play casually', rating: 1000, rd: 250 },
  { label: 'I play in a club or online often', rating: 1400, rd: 250 },
  { label: 'I’m a strong player', rating: 1800, rd: 250 },
] as const

function place(method: PlacementEvent['method'], rating: number, rd: number, note?: string) {
  record<PlacementEvent>({ type: 'placement', method, rating: Math.round(rating), rd, note })
}

function Placement({ nav }: { nav: (extra?: ReactNode, canContinue?: boolean) => ReactNode }) {
  const profile = useProfile()
  const [method, setMethod] = useState<Method>('choose')
  const placed = profile.start.method !== undefined
  if (method === 'games') return <PlacementGames onDone={() => setMethod('choose')} />
  if (method === 'import') return <ImportPlacement onDone={() => setMethod('choose')} />
  if (method === 'known') return <KnownPlacement onDone={() => setMethod('choose')} />
  return <section className="onboard-step">
    <h1 className="page-title">Where should we <em>start</em>?</h1>
    <p className="lead">lrnchess estimates your level with an Elo-style rating and an honest range. The range narrows as you play. These are lrnchess’s own training estimates, not FIDE, Chess.com or Lichess ratings.</p>
    {placed && <p className="good-text"><Icon name="check" /> Starting point saved{profile.playing.rating !== null ? ': about ' + profile.playing.rating + ' (' + profile.playing.low + '–' + profile.playing.high + ')' : ''}. You can continue, or choose another method.</p>}
    <div className="modes">
      <button className="mode panel" onClick={() => setMethod('games')}><Icon name="play" /><strong>Play placement games</strong><small>{GAMES_MIN} short games. The computer adjusts after each game. Most accurate.</small></button>
      <button className="mode panel" onClick={() => setMethod('import')}><Icon name="download" /><strong>Import my games</strong><small>From a public Chess.com or Lichess account. Only public games are read.</small></button>
      <button className="mode panel" onClick={() => setMethod('known')}><Icon name="star" /><strong>I know my rating</strong><small>Used as a rough starting guess with wide uncertainty.</small></button>
      <button className="mode panel" onClick={() => { place('beginner', 400, 250, 'New to chess'); setStep(5) }}><Icon name="sparkle" /><strong>I’m a beginner</strong><small>Start from the very first lessons. No rating is shown until you’ve played.</small></button>
    </div>
    {nav(undefined, placed)}
  </section>
}

function PlacementGames({ onDone }: { onDone: () => void }) {
  const profile = useProfile()
  const placementGames = profile.games.filter((game) => game.mode === 'placement' && game.rated)
  const [prior, setPrior] = useState<number | null>(profile.start.method === 'games' ? profile.start.rating : null)
  const [round, setRound] = useState(0)
  const estimate = profile.playing.history.at(-1)?.rating ?? profile.start.rating
  // Each game is played at the current estimate, so the computer adapts after every result.
  const setup = useMemo<GameSetup>(() => ({ mode: 'placement', level: Math.max(250, Math.min(2600, Math.round(estimate / 50) * 50)), style: 'balanced', color: round % 2 ? 'b' : 'w',
    startFen: START, clock: null, rated: true, coach: false, takebacks: false }), [round, prior]) // eslint-disable-line react-hooks/exhaustive-deps
  if (prior === null) return <section className="onboard-step">
    <h1 className="page-title">First, a rough <em>guess</em>.</h1>
    <p className="lead">This only picks the first opponent. Your games decide the rest.</p>
    <div className="chips">{experience.map((item) => <button key={item.label} className="chip" onClick={() => { place('games', item.rating, item.rd, item.label); setPrior(item.rating) }}>{item.label}</button>)}</div>
    <div className="onboard-nav"><button className="btn quiet" onClick={onDone}><Icon name="back" />Other methods</button></div>
  </section>
  const done = placementGames.length >= GAMES_MIN
  return <section className="onboard-step">
    <div className="row"><h1 className="page-title" style={{ fontSize: '2rem' }}>Placement game {Math.min(placementGames.length + 1, GAMES_MIN)} of {GAMES_MIN}</h1><span className="spacer" />
      <button className="btn quiet" onClick={onDone}>Stop placement</button></div>
    {done ? <div className="panel pad stack">
      <Coach mood="proud" messages={[profile.playing.rating !== null ? 'Placement done. Your playing estimate is about ' + profile.playing.rating + ', likely between ' + profile.playing.low + ' and ' + profile.playing.high + '. It sharpens with every rated game.' : 'Placement done.']} />
      <div className="row"><button className="btn primary" onClick={() => setStep(5)}>Continue to the tutorial<Icon name="next" /></button></div>
    </div> : <Game key={round} setup={setup} onExit={() => setRound((value) => value + 1)}
      header={<p className="faint">Play normally. No hints or takebacks in placement, so the result is fair. The computer plays at about {setup.level}.</p>} />}
  </section>
}

function ImportPlacement({ onDone }: { onDone: () => void }) {
  const [provider, setProvider] = useState<'lichess' | 'chesscom'>('lichess')
  const [username, setUsername] = useState('')
  const [status, setStatus] = useState<{ busy?: boolean; error?: string; found?: number; rating?: number }>({})
  async function run() {
    setStatus({ busy: true })
    try {
      const { importGames } = await import('../../core/gameImport.ts')
      const games = await importGames({ provider, username, count: 30, speeds: ['blitz', 'rapid', 'classical', 'daily'], onProgress: (found) => setStatus({ busy: true, found }) })
      if (!games.length) { setStatus({ error: 'No finished public games were found for that account.' }); return }
      for (const game of games) {
        const mine = game.player === 'w' ? game.whiteRating : game.blackRating
        const theirs = game.player === 'w' ? game.blackRating : game.whiteRating
        const result = game.result === '1/2-1/2' ? 0.5 : (game.result === '1-0') === (game.player === 'w') ? 1 : 0
        record<ImportedGameEvent>({ type: 'imported', provider: game.provider, url: game.url, pgn: game.pgn, player: game.player, playerRating: mine, opponentRating: theirs, speed: game.speed, result, endedAt: game.endedAt })
      }
      const ratings = games.map((game) => game.player === 'w' ? game.whiteRating : game.blackRating).filter((value): value is number => typeof value === 'number').sort((a, b) => a - b)
      if (ratings.length) {
        const median = ratings[Math.floor(ratings.length / 2)]
        place('import', Math.max(100, Math.min(3000, median)), 200, 'Median of ' + ratings.length + ' imported ' + (provider === 'lichess' ? 'Lichess' : 'Chess.com') + ' game ratings')
      }
      setStatus({ found: games.length, rating: ratings.length ? ratings[Math.floor(ratings.length / 2)] : undefined })
    } catch (error) { setStatus({ error: (error as Error).message || 'Import failed. Check your connection and try again.' }) }
  }
  return <section className="onboard-step">
    <h1 className="page-title">Import your <em>games</em>.</h1>
    <p className="lead">lrnchess reads only public games, straight from {provider === 'lichess' ? 'Lichess' : 'Chess.com'}. No password is ever asked for. The games stay on this device and appear in Review.</p>
    <div className="stack" style={{ maxWidth: 460 }}>
      <div className="chips">{(['lichess', 'chesscom'] as const).map((value) => <button key={value} className="chip" aria-pressed={provider === value} onClick={() => setProvider(value)}>{value === 'lichess' ? 'Lichess' : 'Chess.com'}</button>)}</div>
      <label className="field"><span>Username</span><input className="input" value={username} maxLength={30} onChange={(event) => setUsername(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void run() }} /></label>
      <div className="row"><button className="btn primary" disabled={status.busy || !username.trim()} onClick={() => void run()}>{status.busy ? 'Importing' + (status.found ? ' (' + status.found + ' found)' : '') + '…' : 'Import games'}</button></div>
      <div role="status" aria-live="polite">
        {status.error && <p className="bad-text">{status.error}</p>}
        {status.found !== undefined && !status.busy && <p className="good-text">Imported {status.found} games.{status.rating ? ' Your typical rating there is about ' + status.rating + '. lrnchess uses it only as a starting guess with a wide range, because different sites use different scales.' : ''}</p>}
      </div>
    </div>
    <div className="onboard-nav"><button className="btn quiet" onClick={onDone}><Icon name="back" />Other methods</button><span className="spacer" />
      {status.found !== undefined && !status.busy && <button className="btn primary" onClick={() => setStep(5)}>Continue<Icon name="next" /></button>}</div>
  </section>
}

function KnownPlacement({ onDone }: { onDone: () => void }) {
  const [value, setValue] = useState('')
  const [source, setSource] = useState('FIDE')
  const rating = Number(value)
  const valid = Number.isInteger(rating) && rating >= 100 && rating <= 3000
  return <section className="onboard-step">
    <h1 className="page-title">Your <em>rating</em>.</h1>
    <p className="lead">Enter a rating you know. lrnchess treats it as a rough starting guess with a wide range; rated games here will correct it either way.</p>
    <div className="stack" style={{ maxWidth: 420 }}>
      <div className="chips">{['FIDE', 'National federation', 'Chess.com', 'Lichess', 'Other'].map((item) => <button key={item} className="chip" aria-pressed={source === item} onClick={() => setSource(item)}>{item}</button>)}</div>
      <label className="field"><span>Rating (100–3000)</span><input className="input num" inputMode="numeric" value={value} onChange={(event) => setValue(event.target.value.replace(/\D/g, '').slice(0, 4))} /></label>
      {value && !valid && <p className="bad-text">Enter a whole number between 100 and 3000.</p>}
    </div>
    <div className="onboard-nav"><button className="btn quiet" onClick={onDone}><Icon name="back" />Other methods</button><span className="spacer" />
      <button className="btn primary" disabled={!valid} onClick={() => { place('known', rating, 200, 'Stated ' + source + ' rating'); setStep(5) }}>Save and continue<Icon name="next" /></button></div>
  </section>
}

// Tutorial ----------------------------------------------------------------------------------------------------

/** Learning by doing: three real exercises on the real board. Lesson context, so nothing here touches a rating. */
function Tutorial({ nav }: { nav: (extra?: ReactNode, canContinue?: boolean) => ReactNode }) {
  const prefs = usePrefs()
  const [experienced, setExperienced] = useState<boolean | undefined>(prefs.onboarding.experienced)
  const [index, setIndex] = useState(0)
  const seed = useMemo(() => Math.floor(Math.random() * 1e6), [])
  const steps = [{ text: 'Find the best capture. Ask me for a hint if you want one: hints come in steps, from an idea to the full answer.', make: () => bestCaptureExercise(seed) },
    { text: 'Click the square I name. Board vision is a skill you can train here.', make: () => coordinateExercise(seed, 'w') }]
  const exercise = useMemo(() => !experienced ? null : steps[Math.min(index, steps.length - 1)].make(), [experienced, index]) // eslint-disable-line react-hooks/exhaustive-deps
  const complete = () => setPrefs((p) => ({ ...p, onboarding: { ...p.onboarding, tutorialDone: true, step: 6 } }))
  if (experienced === undefined) return <section className="onboard-step">
    <h1 className="page-title">A quick <em>tour</em>.</h1>
    <p className="lead">Learn how lrnchess works by doing it.</p>
    <div className="modes">
      <button className="mode panel" onClick={() => { setExperienced(false); setPrefs((p) => ({ ...p, onboarding: { ...p.onboarding, experienced: false } })) }}><Icon name="learn" /><strong>I’m new to chess</strong><small>Meet each piece in short mini games.</small></button>
      <button className="mode panel" onClick={() => { setExperienced(true); setPrefs((p) => ({ ...p, onboarding: { ...p.onboarding, experienced: true } })) }}><Icon name="bolt" /><strong>I already play</strong><small>Hints, exercises and the coach, in two minutes.</small></button>
    </div>
    {nav(undefined, false)}
  </section>
  // New players meet each piece through mini games instead of the exercises.
  if (!experienced) return <section className="onboard-step">
    <div className="row"><h1 className="page-title" style={{ fontSize: '2rem' }}>Meet the <em>pieces</em></h1><span className="spacer" /><button className="btn quiet" onClick={complete}>Skip tutorial</button></div>
    <Suspense fallback={null}><MeetPieces onDone={complete} doneLabel="Finish tutorial" /></Suspense>
    <div className="onboard-nav"><button className="btn quiet" onClick={() => setExperienced(undefined)}><Icon name="back" />Back</button></div>
  </section>
  const last = index >= steps.length - 1
  return <section className="onboard-step">
    <div className="row"><h1 className="page-title" style={{ fontSize: '2rem' }}>Try it: {index + 1} of {steps.length}</h1><span className="spacer" /><button className="btn quiet" onClick={complete}>Skip tutorial</button></div>
    {exercise && <ExerciseRunner key={index} exercise={exercise} context="lesson" nextLabel={last ? 'Finish tutorial' : 'Next'}
      onNext={() => last ? complete() : setIndex(index + 1)} header={<p className="muted">{steps[index].text}</p>} />}
    <div className="onboard-nav"><button className="btn quiet" onClick={() => index ? setIndex(index - 1) : setExperienced(undefined)}><Icon name="back" />Back</button></div>
  </section>
}

function Ready() {
  const prefs = usePrefs()
  const profile = useProfile()
  const name = prefs.name.trim()
  return <section className="onboard-welcome">
    <div className="onboard-owl"><Owl coach={prefs.coach} mood="proud" title={prefs.coach.name + ', your coach'} /></div>
    <div className="stack" style={{ ['--gap' as string]: '18px' }}>
      <h1 className="page-title">You’re ready{name ? ', ' + name : ''}.</h1>
      <p className="lead">{profile.playing.rating !== null
        ? 'Your playing estimate is about ' + profile.playing.rating + ' (likely ' + profile.playing.low + '–' + profile.playing.high + '). '
        : 'Your rating is not assessed yet: it appears after a few rated games or puzzles. '}
        {prefs.coach.name} has a first plan for you on the home page and will adjust it as you go.</p>
      <div className="row"><button className="btn primary large" onClick={finish}>Go to my home<Icon name="next" /></button></div>
    </div>
  </section>
}
