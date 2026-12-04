import { Chess } from 'chess.js'
import type { PieceSymbol, Square } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Board } from '../../chess/Board.tsx'
import type { Arrow, BoardMove } from '../../chess/Board.tsx'
import { castleOntoRook } from '../../chess/rules.ts'
import { endPieceClass, GameEnd } from '../../chess/GameEnd.tsx'
import { endScene } from '../../chess/gameEnd.ts'
import type { EndScene } from '../../chess/gameEnd.ts'
import { playSound, soundForMove } from '../../chess/sound.ts'
import { chessDna } from '../../core/dna.ts'
import type { BotStyle, GameEvent, GameMode } from '../../core/events.ts'
import { area, pieceNames, threats } from '../../core/explain.ts'
import { allEvents, record, setKv, usePrefs, useProfile } from '../../data/store.ts'
import type { AnalysisResult } from '../../engine/types.ts'
import { Coach } from '../../ui/kit.tsx'
import type { Reply } from '../../ui/kit.tsx'
import type { Mood } from '../../ui/Owl.tsx'
import { Icon } from '../../ui/icons.tsx'
import { navigate } from '../../app/router.tsx'
import { styleBias, styleInfo } from './styles.ts'
import '../train/train.css'
import './play.css'

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export interface GameSetup {
  mode: GameMode; level: number; style: BotStyle; color: 'w' | 'b'; startFen: string; scenario?: string
  clock: { base: number; increment: number } | null
  rated: boolean
  coach: boolean
  takebacks: boolean
}
export interface SavedGame { setup: GameSetup; moves: string[]; assisted: boolean; clocks?: [number, number]; at: number }

const toUci = (move: { from: string; to: string; promotion?: string }) => move.from + move.to + (move.promotion ?? '')
const fmt = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }

function replay(startFen: string, moves: string[]) {
  const chess = new Chess(startFen)
  for (const uci of moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  return chess
}

/** The one game implementation behind every computer-play mode: placement, rated, casual, coach, challenge, custom and scenarios. */
export function Game({ setup, initial, onEnd, onExit, header }: { setup: GameSetup; initial?: SavedGame; onEnd?: (game: GameEvent) => void; onExit?: () => void; header?: ReactNode }) {
  const prefs = usePrefs()
  const profile = useProfile()
  // Assistance sets how big a mistake must be (in expected points) before the coach interrupts.
  const warnAt = { minimal: 0.3, standard: 0.2, generous: 0.12 }[prefs.coach.assistance]
  // The player's moves since the coach last interrupted (it lets a couple pass before warning about smaller slips).
  const sinceWarning = useRef(99)
  const [moves, setMoves] = useState<string[]>(initial?.moves ?? [])
  const [assisted, setAssisted] = useState(initial?.assisted ?? false)
  const [orientation, setOrientation] = useState(setup.color)
  const [thinking, setThinking] = useState(false)
  const [result, setResult] = useState<GameEvent | null>(null)
  const [ending, setEnding] = useState<EndScene | null>(null)
  const [messages, setMessages] = useState<ReactNode[]>([])
  const [mood, setMood] = useState<Mood>('idle')
  const [arrows, setArrows] = useState<Arrow[]>([])
  const [hintLevel, setHintLevel] = useState(0)
  const [engineDown, setEngineDown] = useState(false)
  const [clocks, setClocks] = useState<[number, number]>(initial?.clocks ?? (setup.clock ? [setup.clock.base, setup.clock.base] : [0, 0]))
  const [pendingTakeback, setPendingTakeback] = useState<string | null>(null)
  const [premove, setPremove] = useState<BoardMove | null>(null)
  const analysisRef = useRef<{ fen: string; result: AnalysisResult } | null>(null)
  const endedRef = useRef(false)
  const dna = useMemo(() => chessDna(profile.games.slice(-40)), [profile.games])
  const style = useMemo(() => styleBias(setup.style, profile, dna), [setup.style]) // eslint-disable-line react-hooks/exhaustive-deps

  const chess = useMemo(() => replay(setup.startFen, moves), [setup.startFen, moves])
  const fen = chess.fen()
  const history = chess.history({ verbose: true })
  const last = history.at(-1)
  const botTurn = chess.turn() !== setup.color && !result && !chess.isGameOver()

  // Persist after every move so a closed tab resumes the same game.
  useEffect(() => {
    if (result) return
    void setKv('game', { setup, moves, assisted, clocks, at: Date.now() } satisfies SavedGame)
  }, [moves, assisted]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (setup.coach && !moves.length && !result) {
      setMessages(['I’ll watch your moves and warn you about big mistakes. Ask me for hints or threats whenever you like; help just makes this game unrated, which it already is.'])
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Game end detection.
  useEffect(() => {
    if (result || endedRef.current) return
    if (chess.isCheckmate() || chess.isStalemate()) {
      finish(chess.isStalemate() ? 0.5 : chess.turn() === setup.color ? 0 : 1, chess.isStalemate() ? 'stalemate' : 'checkmate')
      setEnding(endScene(fen, setup.color, last && { to: last.to, san: last.san }))
    }
    else if (chess.isThreefoldRepetition()) finish(0.5, 'repetition')
    else if (chess.isInsufficientMaterial()) finish(0.5, 'insufficient material')
    else if (chess.isDraw()) finish(0.5, 'fifty-move rule')
  }, [fen]) // eslint-disable-line react-hooks/exhaustive-deps

  // Clocks.
  useEffect(() => {
    if (!setup.clock || result || !moves.length) return
    const side = chess.turn() === 'w' ? 0 : 1
    const id = window.setInterval(() => setClocks((value) => {
      const next: [number, number] = [...value]
      next[side] = Math.max(0, next[side] - 100)
      if (next[side] === 0) window.setTimeout(() => finish(chess.turn() === setup.color ? 0 : 1, 'time'), 0)
      return next
    }), 100)
    return () => window.clearInterval(id)
  }, [fen, result]) // eslint-disable-line react-hooks/exhaustive-deps

  // The computer's move.
  useEffect(() => {
    if (!botTurn || pendingTakeback) return
    let live = true
    setThinking(true)
    const started = Date.now()
    void (async () => {
      let uci: string | null = null
      try {
        const { analyze } = await import('../../engine/engine.ts')
        const { opponentDepth, opponentLines, chooseTrainingMove } = await import('../../engine/opponent.ts')
        const analysis = await analyze(fen, opponentDepth(setup.level), Math.max(3, opponentLines(setup.level)))
        uci = chooseTrainingMove(fen, analysis, setup.level, Math.random(), style.bias, style.temperature)
      } catch { /* handled below */ }
      if (!uci) {
        // Engine unavailable: say so, and play a simple legal move so the game can continue unrated.
        setEngineDown(true)
        const legal = chess.moves({ verbose: true })
        const pick = legal.find((move) => move.captured) ?? legal[Math.floor(Math.random() * legal.length)]
        uci = pick ? toUci(pick) : null
      }
      const wait = Math.max(0, 450 + Math.random() * 500 - (Date.now() - started))
      window.setTimeout(() => {
        if (!live || !uci) return
        const next = new Chess(fen)
        const move = next.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
        playSound(soundForMove(move), prefs.sound)
        setMoves((list) => [...list, uci!])
        if (setup.clock) setClocks((value) => { const c: [number, number] = [...value]; c[move.color === 'w' ? 0 : 1] += setup.clock!.increment; return c })
        setThinking(false)
      }, wait)
    })()
    return () => { live = false }
  }, [fen, botTurn, pendingTakeback]) // eslint-disable-line react-hooks/exhaustive-deps

  // Coach mode: analyse the player's position in the background, so hints and warnings are verified by Stockfish.
  useEffect(() => {
    if (!setup.coach || botTurn || result) return
    let live = true
    void import('../../engine/engine.ts').then(({ analyze }) => analyze(fen, 12, 2)).then((analysis) => {
      if (live) analysisRef.current = { fen, result: analysis }
    }).catch(() => {})
    setHintLevel(0); setArrows([])
    return () => { live = false }
  }, [fen, botTurn]) // eslint-disable-line react-hooks/exhaustive-deps

  // A queued premove is played as soon as it is the player's turn, if it is legal now; otherwise it is dropped.
  useEffect(() => {
    if (!premove || botTurn) return
    setPremove(null)
    if (result || pendingTakeback) return
    const legal = chess.moves({ verbose: true })
    const move = castleOntoRook(legal, premove.from, premove.to) ?? legal.find((m) => m.from === premove.from && m.to === premove.to && (!m.promotion || m.promotion === premove.promotion))
    if (move) void onMove({ from: move.from, to: move.to, promotion: move.promotion as BoardMove['promotion'] })
  }, [fen, botTurn]) // eslint-disable-line react-hooks/exhaustive-deps

  function finish(score: 1 | 0.5 | 0, termination: string) {
    if (endedRef.current) return
    endedRef.current = true
    const rated = setup.rated && !assisted && !engineDown
    const event = record<GameEvent>({ type: 'game', mode: setup.mode, rated, assisted, level: setup.level, style: setup.style, color: setup.color, result: score,
      termination, startFen: setup.startFen, moves, scenario: setup.scenario })
    void setKv('game', undefined)
    playSound('finish', prefs.sound)
    setMood(score === 1 ? 'proud' : score === 0.5 ? 'idle' : 'concerned')
    setThinking(false)
    if (event) { setResult(event); onEnd?.(event) }
  }

  async function onMove(move: BoardMove) {
    if (botTurn || result) return
    const before = fen
    const next = new Chess(before)
    const played = next.move(move)
    playSound(soundForMove(played), prefs.sound)
    if (setup.clock && moves.length) setClocks((value) => { const c: [number, number] = [...value]; c[played.color === 'w' ? 0 : 1] += setup.clock!.increment; return c })
    setArrows([]); setHintLevel(0)
    const uci = toUci(move)
    if (setup.coach && analysisRef.current?.fen === before) {
      // Hold the computer's reply until the coach has checked the move.
      setPendingTakeback('checking')
      setMoves((list) => [...list, uci])
      const verdict = await coachCheck(before, uci, analysisRef.current.result, played.color, warnAt, sinceWarning.current)
      sinceWarning.current = verdict ? 0 : sinceWarning.current + 1
      if (verdict) {
        setMood('concerned')
        setMessages([verdict.text])
        setPendingTakeback(uci)
        return
      }
      setPendingTakeback(null)
      return
    }
    setMoves((list) => [...list, uci])
  }

  function takeBack() {
    const remove = pendingTakeback && pendingTakeback !== 'checking' ? 1 : chess.turn() === setup.color ? 2 : 1
    setMoves((list) => list.slice(0, Math.max(0, list.length - remove)))
    setAssisted(true); setPendingTakeback(null); setPremove(null); setMood('idle')
    setMessages(['Taken back. Have another look.'])
  }

  function hint() {
    const analysis = analysisRef.current
    if (!analysis || analysis.fen !== fen || !analysis.result.bestMove) { setMessages(['Still thinking about this position. Ask again in a moment.']); return }
    const best = analysis.result.bestMove
    const level = Math.min(hintLevel + 1, 3)
    setHintLevel(level); setAssisted(true); setMood('thinking')
    const piece = chess.get(best.slice(0, 2) as Square)
    const san = new Chess(fen).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san
    if (level === 1) setMessages(['Stockfish’s choice is ' + area(best.slice(2, 4)) + '.'])
    if (level === 2) { setMessages(['Look at your ' + (piece ? pieceNames[piece.type] : 'piece') + ' on ' + best.slice(0, 2) + '.']); setArrows([]) }
    if (level === 3) { setMessages(['Stockfish suggests ' + san + '.']); setArrows([{ from: best.slice(0, 2) as Square, to: best.slice(2, 4) as Square, color: 'blue' }]) }
  }

  const replies: Reply[] = []
  if (!result && setup.coach) {
    if (pendingTakeback && pendingTakeback !== 'checking') {
      replies.push({ label: 'Take it back', onClick: takeBack })
      replies.push({ label: 'Keep my move', onClick: () => { setPendingTakeback(null); setMood('idle'); setMessages(['Alright, let’s see what happens.']) } })
    } else if (!botTurn) {
      replies.push({ label: hintLevel ? 'Show me more' : 'Give me a hint', onClick: hint })
      replies.push({ label: 'What is my opponent threatening?', onClick: () => {
        const list = threats(fen)
        setMessages([list.length ? 'They could play ' + list.map((t) => t.san).join(', ') + ' if it were their move.' : 'No immediate mate or free capture for them right now.'])
        setArrows(list.map((t) => ({ from: t.from as Square, to: t.to as Square, color: 'red' })))
      } })
    }
  }

  const rows: { n: number; w?: string; b?: string }[] = []
  let number = Number(setup.startFen.split(' ')[5]) || 1
  history.forEach((move, index) => {
    if (index === 0 && move.color === 'b') rows.push({ n: number, b: move.san })
    else if (move.color === 'w') rows.push({ n: number, w: move.san })
    else { rows.at(-1)!.b = move.san }
    if (move.color === 'b') number += 1
  })
  const botName = styleInfo[setup.style].title + ' · ' + setup.level
  const myClock = setup.clock ? clocks[setup.color === 'w' ? 0 : 1] : null
  const botClock = setup.clock ? clocks[setup.color === 'w' ? 1 : 0] : null

  return <div className="stage game-stage">
    <div className="stage-board">
      <Board fen={fen} orientation={orientation} movable={result || pendingTakeback ? false : setup.color} onMove={onMove}
        premove={result ? null : premove} onPremove={setPremove}
        lastMove={last ? [last.from, last.to] : null} arrows={arrows} label={'Game against ' + botName}
        pieceClass={ending && prefs.look.celebration !== 'off' ? endPieceClass(ending, orientation) : undefined}>
        {ending && <GameEnd scene={ending} orientation={orientation} />}
      </Board>
    </div>
    <aside className="stage-side">
      {header}
      <div className={'player-card' + (botTurn ? ' active' : '')}>
        <span className={'turn-dot ' + (setup.color === 'w' ? 'b' : 'w')} aria-hidden="true" />
        <div><strong>{botName}</strong><small className="faint">{setup.style === 'mirror' || setup.style === 'counter' ? 'Playing ' + style.resolved : styleInfo[setup.style].detail}</small></div>
        {botClock !== null && <span className="clock num">{fmt(botClock)}</span>}
        {thinking && <span className="thinking" aria-label="Thinking"><i /><i /><i /></span>}
      </div>
      <ol className="moves" aria-label="Moves">{rows.map((row) => <li key={row.n}><span className="faint">{row.n}.</span><span>{row.w ?? '…'}</span><span>{row.b ?? ''}</span></li>)}</ol>
      <div className={'player-card me' + (!botTurn && !result ? ' active' : '')}>
        <span className={'turn-dot ' + setup.color} aria-hidden="true" />
        <div><strong>{prefs.name || 'You'}</strong><small className="faint">{setup.rated && !assisted ? 'Rated game' : 'Unrated'}{assisted && setup.rated ? ' (help was used)' : ''}</small></div>
        {myClock !== null && <span className="clock num">{fmt(myClock)}</span>}
      </div>
      {engineDown && <p className="bad-text" style={{ fontSize: '0.9rem' }}>Stockfish couldn’t run in this browser, so the computer is playing simple legal moves. This game won’t be rated.</p>}
      {result ? <ResultPanel game={result} onExit={onExit} /> : (setup.coach && messages.length > 0 ? <Coach mood={mood} messages={messages} replies={replies} /> : null)}
      {!result && <div className="row" style={{ marginTop: 'auto' }}>
        <button className="btn icon quiet" onClick={() => setOrientation(orientation === 'w' ? 'b' : 'w')} aria-label="Flip board"><Icon name="flip" /></button>
        {setup.takebacks && moves.length > 0 && !thinking && <button className="btn small quiet" onClick={takeBack}><Icon name="undo" />Take back</button>}
        <span className="spacer" />
        <button className="btn small" onClick={() => finish(0, 'resignation')}><Icon name="flag" />Resign</button>
      </div>}
    </aside>
  </div>
}

/** Warns only about verified losses: the expected-score drop Stockfish measures, at the same depth (see coachWarning). */
async function coachCheck(before: string, uci: string, analysis: AnalysisResult, color: 'w' | 'b', warnAt: number, sinceLast: number) {
  try {
    const { analyze } = await import('../../engine/engine.ts')
    const { expectedPoints } = await import('../../feedback/expectedPoints.ts')
    const { coachWarning } = await import('../../feedback/coachWarning.ts')
    const chess = new Chess(before)
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    if (chess.isGameOver() || analysis.source !== 'stockfish') return null
    const after = await analyze(chess.fen(), 12, 2)
    if (after.source !== 'stockfish') return null
    const side = color === 'w' ? 'white' : 'black'
    if (analysis.bestMove === uci) return null
    const mated = (score: AnalysisResult['score']) => score.kind === 'mate' && score.winner !== side
    const best = after.lines[0]?.steps[0]?.san
    let reply: { san: string; captured?: PieceSymbol } | undefined
    try { if (best) { const answer = new Chess(chess.fen()).move(best); reply = { san: answer.san, captured: answer.captured } } } catch { /* no reply to name */ }
    const text = coachWarning({ before: expectedPoints(analysis.score, side), after: expectedPoints(after.score, side), allowsMate: mated(after.score) && !mated(analysis.score), reply, warnAt, sinceLast })
    return text ? { text } : null
  } catch { return null }
}

function ResultPanel({ game, onExit }: { game: GameEvent; onExit?: () => void }) {
  const profile = useProfile()
  const title = game.result === 1 ? 'You won' : game.result === 0.5 ? 'Draw' : 'You lost'
  const before = useMemo(() => {
    if (!game.rated) return null
    // The estimate without this game, for an honest before-and-after.
    return import('../../core/profile.ts').then(({ buildProfile }) => buildProfile(allEvents().filter((event) => event.id !== game.id)).playing)
  }, [game])
  const [previous, setPrevious] = useState<number | null>(null)
  useEffect(() => { void before?.then((summary) => setPrevious(summary.rating)) }, [before])
  return <div className="result-panel fade-in">
    <h2 className="display">{title}</h2>
    <p className="muted">by {game.termination}</p>
    {game.rated && profile.playing.rating !== null && <p className="num">Playing estimate {previous !== null ? previous + ' → ' : ''}<strong>{profile.playing.rating}</strong> <span className="faint">({profile.playing.low}–{profile.playing.high})</span></p>}
    {game.rated && profile.playing.rating === null && <p className="faint">Your playing estimate appears after 3 rated games.</p>}
    {!game.rated && <p className="faint">{game.assisted ? 'Help was used, so this game is not rated.' : 'This mode does not change your playing Elo.'}</p>}
    <div className="row">
      <button className="btn primary" onClick={() => navigate('/review/' + game.id)}>Review this game</button>
      {onExit && <button className="btn" onClick={onExit}>New game</button>}
    </div>
  </div>
}
