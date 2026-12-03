import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { Board } from '../../chess/Board.tsx'
import type { Arrow } from '../../chess/Board.tsx'
import { playSound, soundForMove } from '../../chess/sound.ts'
import { chooseMethod } from '../../core/adaptive.ts'
import type { TeachingMethod } from '../../core/events.ts'
import { explainSolution, figurine, pieceNames, targetsAfter } from '../../core/explain.ts'
import type { Concept } from '../../content/concepts.ts'
import { stages, stageTitles } from '../../content/concepts.ts'
import { loadEndgames, loadPuzzles } from '../../data/content.ts'
import { usePrefs, useProfile } from '../../data/store.ts'
import { Coach } from '../../ui/kit.tsx'
import { Icon } from '../../ui/icons.tsx'
import { ExerciseRunner } from '../train/ExerciseRunner.tsx'
import type { Exercise } from '../train/exercises.ts'
import { bestCaptureExercise, coordinateExercise, fromEndgame, fromPuzzle, pieceMoveExercise } from '../train/exercises.ts'
import '../train/train.css'

/** Example positions for a concept: the easiest verified puzzles of its themes, or generated/tablebase positions. */
async function examples(concept: Concept, count: number, seed: number): Promise<Exercise[]> {
  const practice = concept.practice
  if ('themes' in practice) {
    const puzzles = (await loadPuzzles()).filter((p) => p.themes.some((t) => practice.themes.includes(t))).sort((a, b) => a.rating - b.rating)
    const easy = puzzles.slice(0, 12)
    return Array.from({ length: count }, (_, i) => fromPuzzle(easy[(seed + i * 5) % easy.length], concept.id))
  }
  if (practice.generator === 'endgame') {
    const list = (await loadEndgames()).filter((e) => practice.endgames?.includes(e.title))
    return Array.from({ length: count }, (_, i) => fromEndgame(list[(seed + i) % list.length], concept.id))
  }
  if (practice.generator === 'mate-in-one') {
    const puzzles = (await loadPuzzles()).filter((p) => p.themes.includes('mateIn1')).sort((a, b) => a.rating - b.rating).slice(0, 20)
    return Array.from({ length: count }, (_, i) => fromPuzzle(puzzles[(seed + i * 3) % puzzles.length], concept.id))
  }
  const make = practice.generator === 'coordinates' ? (s: number) => coordinateExercise(s, 'w') : practice.generator === 'piece-moves' ? pieceMoveExercise : bestCaptureExercise
  return Array.from({ length: count }, (_, i) => ({ ...make(seed + i), concept: concept.id }))
}

/** The start position the player sees (after the opponent's setup move, for puzzles). */
function startOf(exercise: Exercise) {
  if (!exercise.setup) return exercise.fen
  const chess = new Chess(exercise.fen)
  chess.move({ from: exercise.setup.slice(0, 2), to: exercise.setup.slice(2, 4), promotion: exercise.setup[4] })
  return chess.fen()
}

const methodNames: Record<TeachingMethod, string> = {
  explanation: 'Explain it in words', visual: 'Show me on the board', guided: 'Let me try it with help', comparison: 'Compare with a mistake', repetition: 'Show another example', 'play-it-out': 'Let me try it with help',
}

/**
 * The "learn" step of the cycle. The teaching method is chosen by measured effect for this player (teaching
 * experiments), and the player can switch at any time. Every statement about the example is verified by chess.js.
 */
export default function ConceptLesson({ concept, onDone }: { concept: Concept; onDone: (method: TeachingMethod) => void }) {
  const profile = useProfile()
  const prefs = usePrefs()
  const seed = useMemo(() => Math.floor(Math.random() * 1000), [])
  const [list, setList] = useState<Exercise[]>([])
  const [method, setMethod] = useState<TeachingMethod>(() => {
    const chosen = chooseMethod(profile.attempts, [], profile.attempts.length)
    return chosen === 'play-it-out' ? 'guided' : chosen
  })
  const [example, setExample] = useState(0)
  const [step, setStep] = useState(0)
  const [check, setCheck] = useState(false)

  useEffect(() => { void examples(concept, 3, seed).then(setList) }, [concept, seed])
  const current = list[example]
  const start = current ? startOf(current) : null

  // Visual walkthrough: replay the solution move by move with arrows on each key move.
  const frames = useMemo(() => {
    if (!current || !start || current.kind !== 'line') return []
    const chess = new Chess(start)
    const out: { fen: string; last?: [string, string]; arrows: Arrow[]; text: string }[] = [{ fen: start, arrows: [], text: current.prompt }]
    current.line.forEach((uci, index) => {
      const before = chess.fen()
      const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      const player = index % 2 === 0
      let text = (player ? 'You play ' : 'Reply: ') + move.san + '.'
      if (player) {
        const { targets, mate } = targetsAfter(before, uci)
        if (mate) text += ' Checkmate.'
        else if (targets.length) text += ' The ' + pieceNames[move.piece] + ' now attacks ' + targets.map((t) => 'the ' + pieceNames[t.type] + ' on ' + t.square).join(' and ') + '.'
      }
      out.push({ fen: chess.fen(), last: [move.from, move.to], text,
        arrows: player ? [{ from: move.from as Square, to: move.to as Square, color: 'green' }, ...targetsAfter(before, uci).targets.map((t) => ({ from: move.to as Square, to: t.square, color: 'red' as const }))] : [] })
    })
    return out
  }, [current, start])

  useEffect(() => {
    if (method !== 'visual' && method !== 'repetition') return
    setStep(0)
    const id = window.setInterval(() => setStep((value) => {
      if (value + 1 >= frames.length) { window.clearInterval(id); return value }
      return value + 1
    }), 1600)
    return () => window.clearInterval(id)
  }, [method, frames, example])
  useEffect(() => { const frame = frames[step]; if (frame?.last && step > 0) { const chess = new Chess(frames[step - 1].fen); const m = chess.move({ from: frame.last[0], to: frame.last[1] }); playSound(soundForMove(m), prefs.sound) } }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!current || !start) return <div className="stage"><div className="stage-board"><div className="board skeleton" /></div><aside className="stage-side"><h1 className="section-title">{concept.title}</h1></aside></div>

  if (check) {
    const practice = list[(example + 1) % list.length]
    return <ExerciseRunner exercise={{ ...practice, key: practice.key + ':check' }} context="lesson" method={method}
      header={<div className="stack" style={{ ['--gap' as string]: '6px' }}><span className="tag gold">Understanding check</span><h1 className="section-title">{concept.title}</h1></div>}
      onNext={() => onDone(method)} nextLabel="Finish lesson" />
  }

  const otherMethods = (['explanation', 'visual', 'guided', 'comparison'] as TeachingMethod[]).filter((item) => item !== method)
  // Square drills have no move line to animate; they fall back to words.
  if (!frames.length && (method === 'visual' || method === 'repetition' || method === 'comparison')) { setMethod('explanation'); return null }
  const frame = frames[Math.min(step, frames.length - 1)]
  const firstMove = current.line[0]
  const comparison = method === 'comparison' && current.setup ? (() => {
    const chess = new Chess(current.fen)
    const mistake = chess.move({ from: current.setup.slice(0, 2), to: current.setup.slice(2, 4), promotion: current.setup[4] })
    return 'Your opponent played ' + mistake.san + ', and that was the mistake. It allowed ' + new Chess(start).move({ from: firstMove.slice(0, 2), to: firstMove.slice(2, 4), promotion: firstMove[4] }).san + '. ' + explainSolution(start, current.line)
  })() : null

  if (method === 'guided') {
    return <ExerciseRunner key={current.key + 'guided'} exercise={{ ...current, key: current.key + ':lesson' }} context="lesson" method="guided"
      header={<div className="stack" style={{ ['--gap' as string]: '8px' }}><h1 className="section-title">{concept.title}</h1><p className="muted">{concept.summary}</p></div>}
      onNext={() => setCheck(true)} nextLabel="I’ve got it"
      aside={<div className="chips">{otherMethods.map((item) => <button key={item} className="chip" onClick={() => setMethod(item)}>{methodNames[item]}</button>)}</div>} />
  }

  return <div className="stage fade-in lesson-book">
    <div className="stage-board">
      <Board fen={method === 'visual' || method === 'repetition' ? frame.fen : start} lastMove={method === 'visual' || method === 'repetition' ? frame.last ?? null : null}
        arrows={method === 'visual' || method === 'repetition' ? frame.arrows : method === 'comparison' && firstMove ? [{ from: firstMove.slice(0, 2) as Square, to: firstMove.slice(2, 4) as Square, color: 'green' }] : []}
        orientation={current.orientation} label={'Lesson example: ' + concept.title} />
    </div>
    <aside className="stage-side">
      <div className="stack" style={{ ['--gap' as string]: '8px' }}>
        <span className="chapter">Chapter {stages.indexOf(concept.stage) + 1} · {stageTitles[concept.stage]}</span>
        <h1 className="page-title" style={{ fontSize: '2.2rem' }}>{concept.title}</h1>
      </div>
      {method === 'explanation' && <div className="stack lesson-text">
        <p>{concept.summary}</p>
        <p><strong>How to spot it.</strong> {concept.spot}</p>
        <p><strong>In this example.</strong> {current.kind === 'line' && current.line.length ? figurine(explainSolution(start, current.line)) : current.prompt}</p>
        <div><strong>Common mistakes</strong><ul>{concept.mistakes.map((mistake) => <li key={mistake}>{mistake}</li>)}</ul></div>
      </div>}
      {(method === 'visual' || method === 'repetition') && <Coach mood="thinking" messages={[figurine(frame.text)]} />}
      {method === 'comparison' && <Coach mood="thinking" messages={[comparison ? figurine(comparison) : concept.summary, concept.mistakes[0] ? 'A common mistake: ' + concept.mistakes[0].toLowerCase() + '.' : '']} />}
      <div className="stack" style={{ ['--gap' as string]: '8px', marginTop: 'auto' }}>
        <span className="faint" style={{ fontSize: '0.85rem' }}>Learn it another way</span>
        <div className="chips">
          {otherMethods.map((item) => <button key={item} className="chip" onClick={() => setMethod(item)}>{methodNames[item]}</button>)}
          {list.length > 1 && <button className="chip" onClick={() => { setExample((example + 1) % list.length); setMethod('repetition') }}>{methodNames.repetition}</button>}
        </div>
        <div className="row"><button className="btn primary" onClick={() => setCheck(true)}>I understand: test me<Icon name="next" /></button></div>
      </div>
    </aside>
  </div>
}
