import { Chess } from 'chess.js'
import type { Color, PieceSymbol, Square } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../../chess/Board.tsx'
import { Celebration, firstCelebration } from '../../chess/Celebration.tsx'
import { loadBook } from '../../data/content.ts'
import { terminalScore } from '../../engine/position.ts'
import { classifyMove } from '../../feedback/classifyMove.ts'
import { inBook } from '../../feedback/evidence.ts'
import { labels } from '../../feedback/types.ts'
import type { Arrow, BoardMove } from '../../chess/Board.tsx'
import { loadPosition } from '../../chess/rules.ts'
import { playSound, soundForMove } from '../../chess/sound.ts'
import { pieceSrc } from '../../chess/themes.ts'
import { usePrefs } from '../../data/store.ts'
import { useLocation } from '../../app/router.tsx'
import { ANALYSIS_PRESETS } from '../../engine/types.ts'
import type { AnalysisResult, EvaluationScore } from '../../engine/types.ts'
import { describeScore } from '../../engine/position.ts'
import { Icon } from '../../ui/icons.tsx'
import { Segmented } from '../../ui/kit.tsx'
import { START } from '../play/Game.tsx'
import '../train/train.css'
import '../play/play.css'
import '../review/review.css'
import './analyze.css'

const scoreText = (score: EvaluationScore) => score.kind === 'mate' ? (score.moves ? '#' + (score.winner === 'white' ? '' : '-') + score.moves : '#')
  : (score.centipawns > 0 ? '+' : '') + (score.centipawns / 100).toFixed(2)
// White's share of the bar: a logistic curve on centipawns, the same shape as expected points.
const whiteShare = (score: EvaluationScore) => score.kind === 'mate' ? (score.winner === 'white' ? 1 : 0) : 1 / (1 + Math.exp(-score.centipawns / 250))

export default function Analyze() {
  const { query } = useLocation()
  const prefs = usePrefs()
  const [start, setStart] = useState(() => { const fen = query.get('fen'); try { return fen ? loadPosition(fen).fen() : START } catch { return START } })
  const [line, setLine] = useState<string[]>([])
  const [cursor, setCursor] = useState(0)
  const [orientation, setOrientation] = useState<'w' | 'b'>('w')
  const [depth, setDepth] = useState<number>(12)
  const [engineOn, setEngineOn] = useState(true)
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  // Finished analyses by position and depth, so the move just played can be classified from before and after.
  const cache = useRef(new Map<string, AnalysisResult>())
  const fresh = useRef('')
  const [book, setBook] = useState<Record<string, string[]>>()
  const [strike, setStrike] = useState<{ moment: string; run: number } | null>(null)
  useEffect(() => { void loadBook().then(setBook).catch(() => undefined) }, [])

  const game = useMemo(() => {
    const chess = new Chess(start)
    for (const uci of line.slice(0, cursor)) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    return chess
  }, [start, line, cursor])
  const fen = game.fen()
  const history = useMemo(() => { const chess = new Chess(start); return line.map((uci) => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })) }, [start, line])

  useEffect(() => {
    if (!engineOn || editing || game.isGameOver()) { setAnalysis(null); return }
    const controller = new AbortController()
    setBusy(true); setError('')
    void import('../../engine/engine.ts').then(({ analyze }) => analyze(fen, depth, 3, controller.signal)).then((result) => { if (!controller.signal.aborted) { cache.current.set(fen + '|' + depth, result); setAnalysis(result) } })
      .catch(() => { if (!controller.signal.aborted) setError('Stockfish is unavailable in this browser right now.') })
      .finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [fen, depth, engineOn, editing]) // eslint-disable-line react-hooks/exhaustive-deps

  function onMove(move: BoardMove) {
    const chess = new Chess(fen)
    const played = chess.move(move)
    playSound(soundForMove(played), prefs.sound)
    const uci = played.from + played.to + (played.promotion ?? '')
    fresh.current = played.after + '|' + uci
    // Playing the next move of the existing line keeps it; anything else branches from here.
    if (line[cursor] === uci) setCursor(cursor + 1)
    else { setLine([...line.slice(0, cursor), uci]); setCursor(cursor + 1) }
  }

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest('input, textarea, select, .board')) return
      if (event.key === 'ArrowLeft') setCursor((value) => Math.max(0, value - 1))
      if (event.key === 'ArrowRight') setCursor((value) => Math.min(line.length, value + 1))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [line.length])

  const arrows: Arrow[] = analysis && !analysis.source.startsWith('approx') ? analysis.lines.slice(0, 2).map((item, index) => {
    const uci = item.steps[0]?.uci
    return uci ? { from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, color: index === 0 ? 'green' : 'blue' } : null
  }).filter((item): item is NonNullable<typeof item> => item !== null) as Arrow[] : []

  // Same classifier and depth rules as Game review; unrated when either side's analysis is missing or shallow.
  const last = cursor ? history[cursor - 1] : null
  const verdict = useMemo(() => {
    if (!last || !engineOn) return null
    const before = cache.current.get(last.before + '|' + depth), after = cache.current.get(last.after + '|' + depth)
    const feedback = classifyMove({ record: { id: cursor - 1, move: last, terminal: terminalScore(new Chess(last.after)) }, depth, before, after, verifyOpening: (played) => inBook(book, played) })
    return feedback.classification === 'unrated' ? null : feedback
  }, [last, depth, engineOn, book, analysis]) // eslint-disable-line react-hooks/exhaustive-deps
  const moment = last ? last.after + '|' + last.from + last.to + (last.promotion ?? '') : ''
  const special = verdict && (verdict.classification === 'brilliant' || verdict.classification === 'great') ? verdict.classification : null
  // Only a move just played here celebrates, once; stepping through history never re-triggers it.
  const replay = () => setStrike((s) => ({ moment, run: (s?.run ?? 0) + 1 }))
  useEffect(() => { if (special && fresh.current === moment && firstCelebration('analyze:' + moment)) replay(); else setStrike((s) => s?.moment === moment ? s : null) }, [special, moment]) // eslint-disable-line react-hooks/exhaustive-deps

  if (editing) return <Editor initial={fen} onDone={(next) => { if (next) { setStart(next); setLine([]); setCursor(0) } setEditing(false) }} />

  const share = analysis ? whiteShare(analysis.score) : 0.5
  return <div className="analyze fade-in">
    <h1 className="page-title" style={{ fontSize: '2.2rem' }}>Analysis <em>board</em></h1>
    <div className="stage">
      <div className="stage-board analyze-board">
        {engineOn && <div className={'eval-bar' + (orientation === 'b' ? ' flipped' : '')} role="img" aria-label={analysis ? describeScore(analysis.score) : 'No evaluation'}>
          <span style={{ height: share * 100 + '%' }} /></div>}
        <Board fen={fen} orientation={orientation} movable="both" onMove={onMove} lastMove={cursor ? [history[cursor - 1].from, history[cursor - 1].to] : null} arrows={arrows} label="Analysis board. Move pieces for either side.">
          {special && last && strike?.moment === moment && <Celebration kind={special} square={last.to} orientation={orientation} run={strike.run} />}
        </Board>
      </div>
      <aside className="stage-side">
        <div className="row"><label className="toggle" style={{ flex: 1 }}><span>Stockfish</span><input type="checkbox" role="switch" checked={engineOn} onChange={(event) => setEngineOn(event.target.checked)} /></label></div>
        {engineOn && <Segmented label="Analysis strength" value={depth} onChange={setDepth} options={ANALYSIS_PRESETS.map((preset) => ({ value: preset.depth, label: preset.label }))} />}
        {engineOn && <div className="stack" aria-live="polite">
          {game.isGameOver() ? <p className="muted">{game.isCheckmate() ? 'Checkmate.' : 'The game is drawn.'}</p>
            : analysis ? <>
              <p><strong className="num">{scoreText(analysis.score)}</strong> <span className="muted">{describeScore(analysis.score)}{busy ? ' (updating…)' : ''}</span></p>
              {analysis.source === 'approximate' && <p className="faint">{analysis.warning}</p>}
              <ol className="engine-lines">{analysis.lines.map((item) => <li key={item.rank}><span className="num tag">{scoreText(item.score)}</span>
                <span>{item.steps.slice(0, 8).map((step) => step.san).join(' ')}</span></li>)}</ol>
              <small className="faint">Depth {analysis.reachedDepth}. Scores are from White’s side, in pawns.</small>
            </> : busy ? <p className="faint">Thinking…</p> : error ? <p className="bad-text">{error}</p> : null}
        </div>}
        {last && verdict && <p aria-live="polite"><strong>{last.san}: {labels[verdict.classification].name}.</strong>{' '}
          {special === 'brilliant' && <button className="btn small quiet" onClick={replay}>Replay the moment</button>}</p>}
        <ol className="moves" aria-label="Moves">
          {Array.from({ length: Math.ceil(history.length / 2) }, (_, row) => <li key={row}><span className="faint">{row + 1}.</span>
            {[row * 2, row * 2 + 1].map((index) => history[index] ? <button key={index} className={'move-btn' + (index === cursor - 1 ? ' on' : '')} onClick={() => setCursor(index + 1)}>{history[index].san}</button> : <span key={index} />)}</li>)}
        </ol>
        <div className="row" role="group" aria-label="Move navigation">
          <button className="btn icon" aria-label="Start" onClick={() => setCursor(0)}><Icon name="first" /></button>
          <button className="btn icon" aria-label="Previous move" onClick={() => setCursor(Math.max(0, cursor - 1))}><Icon name="back" /></button>
          <button className="btn icon" aria-label="Next move" onClick={() => setCursor(Math.min(line.length, cursor + 1))}><Icon name="next" /></button>
          <button className="btn icon" aria-label="End" onClick={() => setCursor(line.length)}><Icon name="last" /></button>
          <button className="btn icon" aria-label="Flip board" onClick={() => setOrientation(orientation === 'w' ? 'b' : 'w')}><Icon name="flip" /></button>
        </div>
        <div className="row">
          <button className="btn small" onClick={() => setEditing(true)}><Icon name="brush" />Set up a position</button>
          <button className="btn small quiet" onClick={() => { setStart(START); setLine([]); setCursor(0) }}>Reset</button>
          <button className="btn small quiet" onClick={() => void navigator.clipboard?.writeText(fen)}>Copy FEN</button>
        </div>
        <FenInput onLoad={(next) => { setStart(next); setLine([]); setCursor(0) }} />
      </aside>
    </div>
  </div>
}

function FenInput({ onLoad }: { onLoad: (fen: string) => void }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  return <form className="stack" style={{ ['--gap' as string]: '6px' }} onSubmit={(event) => {
    event.preventDefault()
    try { onLoad(loadPosition(text).fen()); setText(''); setError('') } catch (failure) { setError((failure as Error).message || 'That FEN is not valid.') }
  }}>
    <label className="field"><span>Load a FEN</span><div className="row"><input className="input" style={{ flex: 1, minWidth: 0 }} value={text} onChange={(event) => setText(event.target.value)} spellCheck={false} />
      <button className="btn small" disabled={!text.trim()}>Load</button></div></label>
    {error && <p className="bad-text" role="alert">{error}</p>}
  </form>
}

// Board editor ------------------------------------------------------------------------------------------------

const palette: { color: Color; type: PieceSymbol }[] = (['w', 'b'] as const).flatMap((color) => (['k', 'q', 'r', 'b', 'n', 'p'] as const).map((type) => ({ color, type })))
const pieceNames: Record<PieceSymbol, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

function Editor({ initial, onDone }: { initial: string; onDone: (fen: string | null) => void }) {
  const prefs = usePrefs()
  const [board, setBoard] = useState(() => new Chess(initial))
  const [tool, setTool] = useState<{ color: Color; type: PieceSymbol } | 'erase'>({ color: 'w', type: 'q' })
  const [turn, setTurn] = useState<'w' | 'b'>(initial.split(' ')[1] as 'w' | 'b')
  const [castling, setCastling] = useState(initial.split(' ')[2] === '-' ? '' : initial.split(' ')[2])
  const [error, setError] = useState('')
  const placement = board.fen().split(' ')[0]
  const candidate = placement + ' ' + turn + ' ' + (castling || '-') + ' - 0 1'

  function click(square: Square) {
    const next = new Chess(); next.clear()
    for (const row of board.board()) for (const piece of row) if (piece) next.put({ type: piece.type, color: piece.color }, piece.square)
    if (tool === 'erase' || (next.get(square)?.type === tool.type && next.get(square)?.color === tool.color)) next.remove(square)
    else {
      if (tool.type === 'k') { const existing = next.findPiece({ type: 'k', color: tool.color })[0]; if (existing) next.remove(existing) }
      if (tool.type === 'p' && /[18]$/.test(square)) { setError('Pawns cannot stand on the first or last rank.'); return }
      next.put(tool, square)
    }
    setError(''); setBoard(next)
  }
  function finish() {
    try {
      // Castling rights the position cannot support are dropped rather than refused.
      const rights = [...castling].filter((flag) => {
        const white = flag === flag.toUpperCase()
        const king = board.get(white ? 'e1' : 'e8'), rook = board.get(((flag.toLowerCase() === 'k' ? 'h' : 'a') + (white ? '1' : '8')) as Square)
        return king?.type === 'k' && king.color === (white ? 'w' : 'b') && rook?.type === 'r' && rook.color === (white ? 'w' : 'b')
      }).join('')
      onDone(loadPosition(placement + ' ' + turn + ' ' + (rights || '-') + ' - 0 1').fen())
    } catch (failure) { setError((failure as Error).message || 'This position is not legal.') }
  }
  const empty = () => { const next = new Chess(); next.clear(); setBoard(next); setCastling('') }
  return <div className="analyze fade-in">
    <h1 className="page-title" style={{ fontSize: '2.2rem' }}>Set up a <em>position</em></h1>
    <div className="stage">
      <div className="stage-board"><Board fen={candidate} onSquareClick={click} label="Position editor. Choose a piece, then click squares to place or remove it." /></div>
      <aside className="stage-side">
        <div className="piece-palette" role="radiogroup" aria-label="Piece to place">
          {palette.map((item) => <button key={item.color + item.type} role="radio" aria-checked={tool !== 'erase' && tool.color === item.color && tool.type === item.type} className="palette-piece"
            aria-label={(item.color === 'w' ? 'White ' : 'Black ') + pieceNames[item.type]} onClick={() => setTool(item)}>
            <img src={pieceSrc(prefs.look.pieces, item.color + item.type.toUpperCase())} alt="" width="40" height="40" /></button>)}
          <button role="radio" aria-checked={tool === 'erase'} className="palette-piece" aria-label="Eraser" onClick={() => setTool('erase')}><Icon name="close" /></button>
        </div>
        <p className="faint" style={{ fontSize: '0.85rem' }}>Click a square to place the chosen piece; click it again to remove it.</p>
        <div className="field"><span>Side to move</span><Segmented label="Side to move" value={turn} onChange={setTurn} options={[{ value: 'w', label: 'White' }, { value: 'b', label: 'Black' }]} /></div>
        <div className="field"><span>Castling rights</span><div className="chips">{['K', 'Q', 'k', 'q'].map((flag) => <button key={flag} className="chip" aria-pressed={castling.includes(flag)}
          onClick={() => setCastling(castling.includes(flag) ? castling.replace(flag, '') : 'KQkq'.split('').filter((f) => f === flag || castling.includes(f)).join(''))}>
          {flag === 'K' ? 'White O-O' : flag === 'Q' ? 'White O-O-O' : flag === 'k' ? 'Black O-O' : 'Black O-O-O'}</button>)}</div></div>
        <div className="row"><button className="btn small quiet" onClick={() => { setBoard(new Chess()); setCastling('KQkq'); setTurn('w') }}>Starting position</button><button className="btn small quiet" onClick={empty}>Clear board</button></div>
        {error && <p className="bad-text" role="alert">{error}</p>}
        <span className="spacer" />
        <div className="row"><button className="btn quiet" onClick={() => onDone(null)}>Cancel</button><button className="btn primary" onClick={finish}>Analyse this position</button></div>
      </aside>
    </div>
  </div>
}
