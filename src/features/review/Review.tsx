import { useEffect, useMemo, useRef, useState } from 'react'
import type { Square } from 'chess.js'
import type { GameEvent, ImportedGameEvent, MistakeEvent } from '../../core/events.ts'
import { motifConcept } from '../../core/adaptive.ts'
import { Board } from '../../chess/Board.tsx'
import { Celebration, firstCelebration } from '../../chess/Celebration.tsx'
import type { Arrow, Mark } from '../../chess/Board.tsx'
import { allEvents, record, updateEvent, useEvents, useProfile } from '../../data/store.ts'
import { loadBook } from '../../data/content.ts'
import { Link, navigate, routes, useLocation } from '../../app/router.tsx'
import { labels } from '../../feedback/types.ts'
import { Icon } from '../../ui/icons.tsx'
import { Coach, formatDate } from '../../ui/kit.tsx'
import { Game, START } from '../play/Game.tsx'
import type { GameSetup } from '../play/Game.tsx'
import { analyzeGame, movesFrom, REVIEW_DEPTH } from './analyzeGame.ts'
import type { ReviewedMove } from './analyzeGame.ts'
import '../train/train.css'
import '../play/play.css'
import './review.css'

type AnyGame = GameEvent | ImportedGameEvent
const resultText = (result: 0 | 0.5 | 1) => result === 1 ? 'Won' : result === 0.5 ? 'Draw' : 'Lost'
const gameTitle = (game: AnyGame) => game.type === 'imported' ? 'Imported from ' + (game.provider === 'lichess' ? 'Lichess' : 'Chess.com') + ' (' + game.speed + ')'
  : ({ placement: 'Placement game', rated: 'Rated game', casual: 'Casual game', coach: 'Game with coach', challenge: 'Challenge game', custom: 'Custom game', scenario: 'Scenario', 'second-chance': 'Second chance' } as const)[game.mode] + ' vs computer ' + game.level
const SEVERE = new Set(['mistake', 'blunder', 'miss'])

export default function Review() {
  const { path } = useLocation()
  const events = useEvents()
  const games = useMemo(() => events.filter((event): event is AnyGame => event.type === 'game' || event.type === 'imported').sort((a, b) => playedAt(b) - playedAt(a)), [events])
  const id = path.startsWith(routes.review + '/') ? path.slice(routes.review.length + 1) : null
  const game = id ? games.find((item) => item.id === id) : undefined
  if (id && !game) return <div className="empty"><p>That game isn’t on this device.</p><Link to={routes.review} className="btn small">All games</Link></div>
  return game ? <GameReviewPage key={game.id} game={game} /> : <GameList games={games} />
}
const playedAt = (game: AnyGame) => game.type === 'imported' ? game.endedAt : game.at

function GameList({ games }: { games: AnyGame[] }) {
  const [shown, setShown] = useState(30)
  return <div className="review fade-in">
    <header className="stack" style={{ ['--gap' as string]: '10px' }}>
      <h1 className="page-title">Review your <em>games</em>.</h1>
      <p className="lead">Stockfish checks every move you played. Real mistakes go into your notebook for spaced review, and missed tactics shape your path.</p>
    </header>
    {games.length ? <ul className="game-list">{games.slice(0, shown).map((game) => <li key={game.id}>
      <Link to={routes.review + '/' + game.id} className="game-row">
        <span className={'result r' + String(game.result).replace('.', '')}>{resultText(game.result)}</span>
        <span><strong>{gameTitle(game)}</strong><small>{formatDate(playedAt(game))}{game.review ? ' · accuracy ' + game.review.accuracy + '%' : ' · not reviewed yet'}</small></span>
        <Icon name="next" />
      </Link></li>)}</ul>
      : <div className="empty"><p>No games yet. Play one, or import your games from Lichess or Chess.com below.</p><Link to={routes.play} className="btn small primary">Play a game</Link></div>}
    {games.length > shown && <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setShown(shown + 30)}>Show more</button>}
    <ImportPanel />
  </div>
}

function ImportPanel() {
  const [provider, setProvider] = useState<'lichess' | 'chesscom'>('lichess')
  const [username, setUsername] = useState('')
  const [status, setStatus] = useState<{ busy?: boolean; error?: string; added?: number }>({})
  const events = useEvents()
  async function run() {
    setStatus({ busy: true })
    try {
      const { importGames } = await import('../../core/gameImport.ts')
      const known = new Set(events.filter((event): event is ImportedGameEvent => event.type === 'imported').map((event) => event.url))
      const games = await importGames({ provider, username, count: 30, speeds: ['bullet', 'blitz', 'rapid', 'classical', 'daily'], known })
      let added = 0
      for (const game of games) {
        if (known.has(game.url)) continue
        const result = game.result === '1/2-1/2' ? 0.5 : (game.result === '1-0') === (game.player === 'w') ? 1 : 0
        record<ImportedGameEvent>({ type: 'imported', provider: game.provider, url: game.url, pgn: game.pgn, player: game.player, speed: game.speed, result, endedAt: game.endedAt,
          playerRating: game.player === 'w' ? game.whiteRating : game.blackRating, opponentRating: game.player === 'w' ? game.blackRating : game.whiteRating })
        added += 1
      }
      setStatus({ added })
    } catch (error) { setStatus({ error: (error as Error).message || 'Import failed.' }) }
  }
  return <section className="panel pad stack" style={{ maxWidth: 560 }}>
    <h2 className="section-title">Import games</h2>
    <p className="muted" style={{ fontSize: '0.92rem' }}>Reads public games only; no password is needed. Imported games are reviewed here but never change your lrnchess Elo.</p>
    <div className="chips">{(['lichess', 'chesscom'] as const).map((value) => <button key={value} className="chip" aria-pressed={provider === value} onClick={() => setProvider(value)}>{value === 'lichess' ? 'Lichess' : 'Chess.com'}</button>)}</div>
    <div className="row"><input className="input" style={{ flex: 1, minWidth: 180 }} aria-label="Username" placeholder="Username" value={username} maxLength={30} onChange={(event) => setUsername(event.target.value)} />
      <button className="btn primary" disabled={status.busy || !username.trim()} onClick={() => void run()}>{status.busy ? 'Importing…' : 'Import'}</button></div>
    <div role="status" aria-live="polite">{status.error && <p className="bad-text">{status.error}</p>}{status.added !== undefined && <p className="good-text">Added {status.added} new game{status.added === 1 ? '' : 's'}.</p>}</div>
  </section>
}

function GameReviewPage({ game }: { game: AnyGame }) {
  const moves = useMemo(() => game.type === 'imported' ? movesFrom(undefined, undefined, game.pgn) : movesFrom(game.startFen, game.moves), [game])
  const color = game.type === 'imported' ? game.player : game.color
  const [ply, setPly] = useState(-1)
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const [reviewed, setReviewed] = useState<ReviewedMove[] | null>(null)
  const [error, setError] = useState('')
  const [second, setSecond] = useState<number | null>(null)
  const profile = useProfile()
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])

  async function run() {
    if (!moves) return
    setError(''); setProgress([0, moves.length + 1])
    abort.current = new AbortController()
    try {
      const [{ analyze }, book] = await Promise.all([import('../../engine/engine.ts'), loadBook().catch(() => undefined)])
      const result = await analyzeGame(moves, color, (fen) => analyze(fen, REVIEW_DEPTH, 3, abort.current?.signal), (done, total) => setProgress([done, total]), abort.current.signal,
        book, profile.playing.rating ?? undefined)
      setReviewed(result.moves)
      updateEvent({ ...game, review: result.review })
      // Real mistakes (not inaccuracies) go to the notebook once per position.
      const saved = new Set(allEvents().map((event) => event.id))
      for (const mistake of result.review.mistakes.filter((item) => SEVERE.has(item.grade) && !saved.has(game.id + '-' + item.ply))) {
        record<MistakeEvent>({ type: 'mistake', fen: mistake.fen, played: mistake.played, best: mistake.best, bestLine: mistake.bestLine, game: game.id,
          motif: mistake.motif, concept: mistake.motif ? motifConcept[mistake.motif] : undefined, id: game.id + '-' + mistake.ply })
      }
    } catch (failure) {
      if ((failure as Error).name !== 'AbortError') setError('Stockfish could not finish the review. Try again; if it keeps failing, your browser may not support the engine.')
    } finally { setProgress(null) }
  }

  if (!moves) return <div className="empty"><p>This game could not be read.</p><Link to={routes.review} className="btn small">All games</Link></div>
  if (second !== null && game.review) {
    const mistake = game.review.mistakes[second]
    const setup: GameSetup = { mode: 'second-chance', level: game.type === 'game' ? game.level : Math.max(400, game.opponentRating ?? 1200), style: 'balanced', color, startFen: mistake.fen,
      clock: null, rated: false, coach: true, takebacks: true }
    return <div className="review fade-in"><div className="row"><button className="btn quiet" onClick={() => setSecond(null)}><Icon name="back" />Back to the review</button></div>
      <Game setup={setup} onExit={() => setSecond(null)} header={<p className="muted">Second chance: replay from move {Math.floor(mistake.ply / 2) + 1}, where you played {moves[mistake.ply].san}. Find a better plan and play it out. Unrated.</p>} /></div>
  }

  const current = ply >= 0 ? moves[ply] : null
  const feedback = reviewed?.[ply]?.feedback
  const special = feedback && reviewed?.[ply]?.mine && (feedback.classification === 'brilliant' || feedback.classification === 'great') ? feedback.classification : null
  const [strike, setStrike] = useState<{ ply: number; run: number } | null>(null)
  // Leaving the move drops the strike, so coming back to it never replays; the button does.
  useEffect(() => { if (special && firstCelebration(game.id + ':' + ply)) setStrike((s) => ({ ply, run: (s?.run ?? 0) + 1 })); else setStrike((s) => s?.ply === ply ? s : null) }, [special, ply, game.id])
  // A flagged move of yours is shown on the position before it: your move in red, Stockfish's choice in green.
  const flagged = current && feedback?.comparison && reviewed?.[ply]?.mine && (SEVERE.has(feedback.classification) || feedback.classification === 'inaccuracy') ? feedback.comparison : null
  const fen = flagged ? current!.before : current ? current.after : moves[0]?.before ?? START
  const arrows: Arrow[] = flagged ? [{ from: current!.from, to: current!.to, color: 'red' },
    { from: flagged.bestUci.slice(0, 2) as Square, to: flagged.bestUci.slice(2, 4) as Square, color: 'green' }] : []
  const marks: Mark[] = current && feedback && !flagged ? [{ square: current.to as Square, kind: ['best', 'great', 'brilliant', 'excellent', 'good', 'book'].includes(feedback.classification) ? 'good' : 'focus' }] : []
  const review = game.review
  const rated = review ? Object.entries(review.counts).filter(([key]) => key !== 'unrated').reduce((sum, [, value]) => sum + value, 0) : 0

  return <div className="review fade-in">
    <div className="row"><Link to={routes.review} className="btn quiet"><Icon name="back" />All games</Link><span className="spacer" />
      <span className="muted">{gameTitle(game)} · {formatDate(playedAt(game))} · {resultText(game.result)}</span></div>
    <div className="stage">
      <div className="stage-board"><Board fen={fen} orientation={color} lastMove={current ? [current.from, current.to] : null} arrows={arrows} marks={marks} label="Game review board">
        {special && current && strike?.ply === ply && <Celebration kind={special} square={current.to as Square} orientation={color} run={strike.run} />}
      </Board></div>
      <aside className="stage-side">
        {review ? <div className="stack">
          <div className="row" style={{ ['--gap' as string]: '22px' }}>
            {rated ? <div className="stat"><div className="display num" style={{ fontSize: '2rem' }}>{review.accuracy}%</div><small className="faint">accuracy ({rated} moves checked)</small></div>
              : <div className="stat"><div className="display">Not assessed</div><small className="faint">no complete comparisons</small></div>}
            <div className="stat"><div className="display num" style={{ fontSize: '2rem' }}>{review.mistakes.filter((item) => SEVERE.has(item.grade)).length}</div><small className="faint">mistakes and blunders</small></div>
          </div>
          <div className="chips">{Object.entries(review.counts).filter(([, value]) => value).map(([key, value]) => <span key={key} className="tag">{labels[key as keyof typeof labels]?.name ?? key} {value}</span>)}</div>
        </div> : <div className="stack">
          <p className="muted">Stockfish has not reviewed this game yet. It runs on your device and takes about a second per move.</p>
          {progress ? <div role="status" aria-live="polite"><div className="review-meter"><span style={{ width: Math.round(progress[0] / progress[1] * 100) + '%' }} /></div><small className="faint">Analysing position {progress[0]} of {progress[1]}</small></div>
            : <button className="btn primary" onClick={() => void run()}><Icon name="analyze" />Review with Stockfish</button>}
          {error && <p className="bad-text">{error}</p>}
        </div>}

        {current && feedback && <Coach mood={SEVERE.has(feedback.classification) ? 'concerned' : feedback.classification === 'brilliant' || feedback.classification === 'great' ? 'proud' : 'idle'}
          messages={[<><strong>{current.san}: {labels[feedback.classification].name}.</strong> {feedback.description}{feedback.comparison && SEVERE.has(feedback.classification) ? ' Better was ' + feedback.comparison.bestSan + '.' : ''}
            {special === 'brilliant' && <> <button className="btn small quiet" onClick={() => setStrike((s) => ({ ply, run: (s?.run ?? 0) + 1 }))}>Replay the moment</button></>}</>]} />}
        {review && !reviewed && <button className="btn small" onClick={() => void run()}>Show move-by-move feedback</button>}

        <ol className="moves" aria-label="Moves">
          {Array.from({ length: Math.ceil(moves.length / 2) }, (_, row) => <li key={row}><span className="faint">{row + 1}.</span>
            {[row * 2, row * 2 + 1].map((index) => moves[index] ? <button key={index} className={'move-btn' + (index === ply ? ' on' : '') + (reviewed?.[index] && SEVERE.has(reviewed[index].feedback.classification) && reviewed[index].mine ? ' bad' : '')}
              onClick={() => setPly(index)}>{moves[index].san}</button> : <span key={index} />)}</li>)}
        </ol>
        <div className="row" role="group" aria-label="Move navigation">
          <button className="btn icon" aria-label="Start" onClick={() => setPly(-1)}><Icon name="first" /></button>
          <button className="btn icon" aria-label="Previous move" onClick={() => setPly(Math.max(-1, ply - 1))}><Icon name="back" /></button>
          <button className="btn icon" aria-label="Next move" onClick={() => setPly(Math.min(moves.length - 1, ply + 1))}><Icon name="next" /></button>
          <button className="btn icon" aria-label="End" onClick={() => setPly(moves.length - 1)}><Icon name="last" /></button>
        </div>

        {review && review.mistakes.length > 0 && <div className="stack">
          <h3>Your key moments</h3>
          <ul className="moments">{review.mistakes.map((mistake, index) => <li key={index}>
            <button className="btn small quiet" onClick={() => setPly(mistake.ply)}>Move {Math.floor(mistake.ply / 2) + 1}: {moves[mistake.ply]?.san} ({labels[mistake.grade].name.toLowerCase()})</button>
            {SEVERE.has(mistake.grade) && <button className="btn small" onClick={() => setSecond(index)}>Second chance</button>}
          </li>)}</ul>
          <button className="btn small quiet" style={{ justifySelf: 'start' }} onClick={() => navigate(routes.train + '/mistakes')}>Practise saved mistakes</button>
        </div>}
      </aside>
    </div>
  </div>
}

