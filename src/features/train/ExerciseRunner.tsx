import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Board } from '../../chess/Board.tsx'
import type { Arrow, BoardMove, Mark } from '../../chess/Board.tsx'
import { playSound, soundForMove } from '../../chess/sound.ts'
import { coachPolicy, say } from '../../core/coach.ts'
import type { AttemptContext, AttemptEvent, TeachingMethod } from '../../core/events.ts'
import { area, explainSolution, pieceNames, threats } from '../../core/explain.ts'
import { conceptById } from '../../content/concepts.ts'
import { clearPending, markPending, usePrefs, record } from '../../data/store.ts'
import { Coach } from '../../ui/kit.tsx'
import type { Reply } from '../../ui/kit.tsx'
import type { Mood } from '../../ui/Owl.tsx'
import { Icon } from '../../ui/icons.tsx'
import type { Exercise } from './exercises.ts'
import './train.css'

export interface ExerciseResult { success: boolean; hints: number; revealed: boolean; ms: number; event: AttemptEvent | null }

const ideas: Record<string, string> = {
  fork: 'Look for one move that attacks two things at once.', pin: 'Is there a piece that can’t move without exposing something behind it?',
  skewer: 'Line up an attack through a valuable piece toward the one behind it.', discoveredAttack: 'Moving one piece can uncover an attack by another.',
  discoveredCheck: 'Moving one piece can uncover a check.', hangingPiece: 'Something is attacked and not defended enough.',
  mateIn1: 'There is a checkmate in one move.', mateIn2: 'Start with a forcing move: the mate follows.', backRankMate: 'Look at the back rank behind the pawns.',
  deflection: 'Lure a defender away from its job.', attraction: 'Drag a piece, often the king, onto a bad square.', capturingDefender: 'Remove the piece that holds everything together.',
  trappedPiece: 'One enemy piece has no safe squares.', sacrifice: 'Material can be given if the follow-up is forcing.', intermezzo: 'Before the obvious recapture, is there a stronger forcing move?',
  quietMove: 'No check or capture this time: a quiet move creates the decisive threat.', defensiveMove: 'First ask what your opponent is threatening.',
  promotion: 'A pawn is close to promoting.', zugzwang: 'Make a move that leaves the opponent with only bad moves.', smotheredMate: 'A king surrounded by its own pieces fears a knight.',
  doubleCheck: 'Two checks at once can only be met by a king move.', endgame: 'Count moves exactly and activate the king.',
}

function idea(exercise: Exercise) {
  for (const theme of exercise.themes) if (ideas[theme]) return ideas[theme]
  return 'Start with forcing moves: checks, captures and threats.'
}

const play = (fen: string, uci: string) => {
  const chess = new Chess(fen)
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  return { fen: chess.fen(), move }
}

export function ExerciseRunner({ exercise, context, method, hintsAllowed = true, onDone, onNext, nextLabel = 'Next', aside, header }: {
  exercise: Exercise; context: AttemptContext; method?: TeachingMethod; hintsAllowed?: boolean
  onDone?: (result: ExerciseResult) => void; onNext?: () => void; nextLabel?: string; aside?: ReactNode; header?: ReactNode
}) {
  const prefs = usePrefs()
  const policy = coachPolicy(prefs.coach)
  const concept = exercise.concept ? conceptById.get(exercise.concept) : undefined
  const [fen, setFen] = useState(exercise.fen)
  const [last, setLast] = useState<[string, string] | null>(null)
  const [step, setStep] = useState(0)
  const [status, setStatus] = useState<'intro' | 'solving' | 'checking' | 'solved' | 'failed'>(exercise.setup ? 'intro' : 'solving')
  const [hint, setHint] = useState(0)
  const [wrong, setWrong] = useState(0)
  const [alone, setAlone] = useState(false)
  const [messages, setMessages] = useState<ReactNode[]>([])
  const [mood, setMood] = useState<Mood>('thinking')
  const [marks, setMarks] = useState<Mark[]>([])
  const [arrows, setArrows] = useState<Arrow[]>([])
  const [orientation, setOrientation] = useState(exercise.orientation)
  const started = useRef(Date.now())
  const recorded = useRef<ExerciseResult | null>(null)
  const startFen = useRef(exercise.fen)

  useEffect(() => {
    if (!exercise.setup) return
    const timer = window.setTimeout(() => {
      const { fen: next, move } = play(exercise.fen, exercise.setup!)
      startFen.current = next
      setFen(next); setLast([move.from, move.to]); setStatus('solving')
      playSound(soundForMove(move), prefs.sound)
      started.current = Date.now()
    }, 650)
    return () => window.clearTimeout(timer)
  }, [exercise]) // eslint-disable-line react-hooks/exhaustive-deps

  const playerColor = useMemo(() => {
    if (!exercise.setup) return exercise.fen.split(' ')[1] as 'w' | 'b'
    return exercise.fen.split(' ')[1] === 'w' ? 'b' : 'w'
  }, [exercise])

  // A rated item on screen is remembered, so leaving without answering still counts (see markPending).
  useEffect(() => {
    if (status !== 'solving' || recorded.current || exercise.difficulty === undefined || (context !== 'rated' && context !== 'assessment')) return
    markPending({ type: 'attempt', at: Date.now(), item: exercise.key, context, family: exercise.family, concept: exercise.concept, skills: exercise.skills,
      themes: exercise.themes, difficulty: exercise.difficulty, difficultyRd: exercise.difficultyRd, success: false, hints: 0, revealed: false, method })
  }, [status]) // eslint-disable-line react-hooks/exhaustive-deps

  function finish(success: boolean, revealed = hint >= 5) {
    if (recorded.current) return recorded.current
    const result = { success: success && wrong === 0 && hint === 0, hints: hint, revealed, ms: Date.now() - started.current }
    const event = record<AttemptEvent>({ type: 'attempt', item: exercise.key, context, family: exercise.family, concept: exercise.concept, skills: exercise.skills,
      themes: exercise.themes, difficulty: exercise.difficulty, difficultyRd: exercise.difficultyRd, success: result.success, hints: result.hints,
      revealed: result.revealed, ms: result.ms, method })
    clearPending(exercise.key)
    recorded.current = { ...result, event }
    onDone?.(recorded.current)
    return recorded.current
  }

  function solved(extra?: string) {
    setStatus('solved'); setMarks([]); setArrows([])
    const clean = wrong === 0 && hint === 0
    setMood(clean ? 'happy' : 'idle')
    playSound(clean ? 'correct' : 'complete', prefs.sound)
    const explanation = exercise.kind === 'line' && exercise.line.length ? explainSolution(startFen.current, exercise.line) : ''
    setMessages([clean ? say(prefs.coach.personality, 'correct', exercise.key.length) : 'Solved, with help. Help is fine: this attempt is saved as assisted and doesn’t affect your rating.',
      extra, policy.detail !== 'short' ? explanation : undefined, exercise.note && policy.detail === 'detailed' ? exercise.note : undefined].filter(Boolean) as string[])
    finish(true)
  }

  async function onMove(move: BoardMove) {
    if (status !== 'solving') return
    const uci = move.from + move.to + (move.promotion ?? '')
    const expected = exercise.line[step]
    const before = fen
    const { fen: after, move: played } = play(before, uci)
    const accepted = step === 0 && exercise.accept ? exercise.accept.includes(uci) : uci === expected
    const mates = new Chess(after).isCheckmate()
    if (accepted || mates) {
      setFen(after); setLast([played.from, played.to]); setMarks([]); setArrows([])
      playSound(soundForMove(played), prefs.sound)
      const reply = exercise.line[step + 1]
      if (mates || !reply || (exercise.accept && step === 0)) { solved(); return }
      setStep(step + 2)
      setMood('thinking')
      setMessages([say(prefs.coach.personality, 'correct', step) + ' Keep going.'])
      window.setTimeout(() => {
        const { fen: next, move: answer } = play(after, reply)
        setFen(next); setLast([answer.from, answer.to])
        playSound(soundForMove(answer), prefs.sound)
        if (step + 2 >= exercise.line.length) solved()
      }, 420)
      return
    }
    // A different first move may also win. Stockfish checks it before calling it wrong.
    if (step === 0 && !exercise.accept && (exercise.family === 'puzzle' || exercise.family === 'mistake')) {
      setStatus('checking'); setFen(after); setLast([played.from, played.to]); setMood('thinking'); setMessages(['Checking your move…'])
      const alternative = await verifyAlternative(before, uci, expected)
      if (alternative) { solved('Your move ' + played.san + ' also wins. The main line was ' + play(before, expected).move.san + '.'); return }
      setFen(before)
    }
    setStatus('solving')
    setFen(before); setLast(last)
    setWrong((count) => count + 1)
    setMood('concerned')
    playSound('retry', prefs.sound)
    setMarks([{ square: move.to, kind: 'bad' }])
    const offer = hintsAllowed && !alone && wrong + 1 >= policy.offerHintAfter && hint === 0
    setMessages([say(prefs.coach.personality, 'wrong', wrong + exercise.key.length) + ' (' + played.san + ')', offer ? 'Would a hint help?' : ''].filter(Boolean))
    if (context === 'assessment') finish(false)
  }

  function showHint(level = hint + 1) {
    const solution = exercise.accept?.[0] ?? exercise.line[step]
    if (!solution) return
    const from = solution.slice(0, 2) as Square, to = solution.slice(2, 4) as Square
    const piece = new Chess(fen).get(from)
    setHint(Math.max(hint, level))
    setMood('thinking')
    const lines: ReactNode[] = []
    if (level >= 1) lines.push(<><strong>Idea.</strong> {idea(exercise)}</>)
    if (level >= 2) lines.push(<><strong>Where.</strong> The key move happens {area(to)}.</>)
    if (level >= 3) lines.push(<><strong>Concept.</strong> {concept ? concept.spot : 'Compare every check and capture before quiet moves.'}</>)
    if (level >= 4 && piece) lines.push(<><strong>Piece.</strong> Move your {pieceNames[piece.type]}.</>)
    if (level >= 5) lines.push(<><strong>Solution.</strong> {play(fen, solution).move.san}. {explainSolution(fen, exercise.line.slice(step))}</>)
    setMessages(lines)
    setMarks(level >= 4 ? [{ square: from, kind: 'hint' }] : [])
    setArrows(level >= 5 ? [{ from, to, color: 'blue' }] : [])
  }

  function showThreats() {
    const list = threats(fen)
    setMessages([list.length ? 'If it were your opponent’s move, they could play ' + list.map((item) => item.san).join(', ') + '.' : 'Your opponent has no immediate checkmate or free capture right now.'])
    setArrows(list.map((item) => ({ from: item.from as Square, to: item.to as Square, color: 'red' })))
  }

  function giveUp() {
    finish(false, true)
    setStatus('failed'); setMood('idle'); setArrows([])
    setMessages(['Here is the full solution: ' + sanLine(startFen.current, exercise.line) + '.', explainSolution(startFen.current, exercise.line)])
    replayLine()
  }

  function replayLine() {
    let position = startFen.current
    setFen(position)
    exercise.line.forEach((uci, index) => window.setTimeout(() => {
      const { fen: next, move } = play(position, uci)
      position = next
      setFen(next); setLast([move.from, move.to])
      playSound(soundForMove(move), prefs.sound)
    }, 600 * (index + 1)))
  }

  const done = status === 'solved' || status === 'failed'
  const replies: Reply[] = []
  if (!done && status === 'solving' && hintsAllowed && !alone) {
    if (hint < 5 && hint < policy.hintCeiling) replies.push({ label: hint === 0 ? 'Give me a hint' : 'Show me more', onClick: () => showHint() })
    if (hint >= policy.hintCeiling || hint === 4) replies.push({ label: 'Show the solution', onClick: () => showHint(5) })
    replies.push({ label: 'What is my opponent threatening?', onClick: showThreats })
    if (hint === 0) replies.push({ label: 'Let me try alone', onClick: () => { setAlone(true); setMessages(['Understood. I’ll stay quiet until you ask.']) } })
  }
  if (!done && status === 'solving' && alone) replies.push({ label: 'I’d like help after all', onClick: () => { setAlone(false); setMessages(['I’m here.']) } })
  if (done && exercise.line.length > 1) replies.push({ label: 'Show the line', onClick: replayLine })
  if (done) replies.push({ label: 'Explain again', onClick: () => setMessages(['The full line: ' + sanLine(startFen.current, exercise.line) + '.', explainSolution(startFen.current, exercise.line)]) })

  if (exercise.kind === 'square') return <SquareExercise exercise={exercise} context={context} onNext={onNext} onDone={onDone} header={header} />

  return <div className="stage">
    <div className="stage-board">
      <Board fen={fen} orientation={orientation} movable={status === 'solving' ? playerColor : false} onMove={onMove} lastMove={last} marks={marks} arrows={arrows}
        label={'Exercise board. ' + exercise.prompt} />
    </div>
    <aside className="stage-side">
      {header}
      <div className="prompt">
        <span className={'turn-dot ' + playerColor} aria-hidden="true" />
        <div><h2 className="display">{exercise.prompt}</h2>
          <div className="row faint" style={{ gap: 8, fontSize: '0.88rem', marginTop: 4 }}>
            {exercise.difficulty && context !== 'lesson' && <span className="num">Difficulty {exercise.difficulty}</span>}
            {concept && <span>{concept.title}</span>}
            {status === 'intro' && <span>Watch your opponent’s move…</span>}
          </div>
        </div>
      </div>
      {(messages.length > 0 || replies.length > 0) && <Coach mood={mood} messages={messages.length ? messages : [policy.detail === 'short' ? 'Your move.' : 'Take your time. Checks, captures and threats first.']} replies={replies} />}
      {!messages.length && !replies.length && <Coach mood={mood} messages={['Your move.']} />}
      <div className="row" style={{ marginTop: 'auto' }}>
        <button className="btn icon quiet" onClick={() => setOrientation(orientation === 'w' ? 'b' : 'w')} aria-label="Flip board"><Icon name="flip" /></button>
        {!done && status === 'solving' && <button className="btn quiet small" onClick={giveUp}>Give up</button>}
        <span className="spacer" />
        {done && onNext && <button className="btn primary" onClick={onNext} autoFocus>{nextLabel}<Icon name="next" /></button>}
      </div>
      {exercise.source && done && <p className="faint" style={{ fontSize: '0.82rem' }}>{exercise.source.url ? <a href={exercise.source.url} target="_blank" rel="noreferrer">{exercise.source.label}</a> : exercise.source.label}</p>}
      {aside}
    </aside>
  </div>
}

function sanLine(fen: string, line: string[]) {
  const chess = new Chess(fen)
  return line.map((uci) => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san).join(' ')
}

/** Accepts a different first move only when Stockfish rates it as good as the solution and clearly winning. */
async function verifyAlternative(fen: string, uci: string, expected: string) {
  try {
    const { analyze } = await import('../../engine/engine.ts')
    const { expectedPoints } = await import('../../feedback/expectedPoints.ts')
    const result = await analyze(fen, 12, 4)
    if (result.source !== 'stockfish') return false
    const side = fen.split(' ')[1] === 'w' ? 'white' : 'black'
    const best = result.lines.find((line) => line.steps[0]?.uci === expected) ?? result.lines[0]
    const mine = result.lines.find((line) => line.steps[0]?.uci === uci)
    if (!mine || !best) return false
    const mineEp = expectedPoints(mine.score, side), bestEp = expectedPoints(best.score, side)
    return mineEp >= 0.9 && bestEp - mineEp <= 0.02
  } catch { return false }
}

function SquareExercise({ exercise, context, onNext, onDone, header }: { exercise: Exercise; context: AttemptContext; onNext?: () => void; onDone?: (result: ExerciseResult) => void; header?: ReactNode }) {
  const prefs = usePrefs()
  const [result, setResult] = useState<'right' | 'wrong' | null>(null)
  const [clicked, setClicked] = useState<Square | null>(null)
  const started = useRef(Date.now())
  function click(square: Square) {
    if (result) return
    const right = square === exercise.square
    setResult(right ? 'right' : 'wrong'); setClicked(square)
    playSound(right ? 'correct' : 'retry', prefs.sound)
    const ms = Date.now() - started.current
    const event = record<AttemptEvent>({ type: 'attempt', item: exercise.key, context, family: exercise.family, concept: exercise.concept, skills: exercise.skills, success: right, hints: 0, revealed: false, ms })
    onDone?.({ success: right, hints: 0, revealed: false, ms, event })
  }
  useEffect(() => { if (result && onNext) { const id = window.setTimeout(onNext, result === 'right' ? 550 : 1300); return () => window.clearTimeout(id) } }, [result, onNext])
  return <div className="stage">
    <div className="stage-board">
      <Board fen={exercise.fen} orientation={exercise.orientation} label={exercise.prompt} coordinates={false} onSquareClick={click}
        marks={result ? [{ square: exercise.square!, kind: 'good' }, ...(result === 'wrong' && clicked ? [{ square: clicked, kind: 'bad' as const }] : [])] : []} />
    </div>
    <aside className="stage-side">
      {header}
      <div className="prompt"><div><h2 className="display" style={{ fontSize: '3rem' }}>{exercise.square}</h2><p className="muted">Click this square. Coordinates are hidden.</p></div></div>
      {result && <p className={result === 'right' ? 'good-text' : 'bad-text'} aria-live="polite">{result === 'right' ? 'Correct.' : 'That was ' + clicked + '.'}</p>}
    </aside>
  </div>
}
