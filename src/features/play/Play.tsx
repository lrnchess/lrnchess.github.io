import { Chess } from 'chess.js'
import { useEffect, useState } from 'react'
import { currentLevel, recommend } from '../../core/adaptive.ts'
import { coachPolicy } from '../../core/coach.ts'
import type { BotStyle, GameMode } from '../../core/events.ts'
import { material } from '../../core/explain.ts'
import { concepts } from '../../content/concepts.ts'
import { loadEndgames, loadOpenings, loadPuzzles } from '../../data/content.ts'
import { getKv, setKv, usePrefs, useProfile } from '../../data/store.ts'
import { loadPosition } from '../../chess/rules.ts'
import { useLocation } from '../../app/router.tsx'
import { Coach, Segmented } from '../../ui/kit.tsx'
import { briefing } from '../../core/briefing.ts'
import { Game, START } from './Game.tsx'
import type { GameSetup, SavedGame } from './Game.tsx'
import { styleInfo } from './styles.ts'
import './play.css'

type Choice = 'rated' | 'casual' | 'coach' | 'challenge' | 'custom' | 'opening' | 'convert' | 'defend' | 'endgame'
const choices: { id: Choice; title: string; detail: string; glyph: string; group: 'main' | 'scenario' }[] = [
  { id: 'rated', title: 'Rated game', detail: 'A matched opponent, no help. Counts toward your playing Elo.', glyph: '♔', group: 'main' },
  { id: 'coach', title: 'Coach game', detail: 'Your coach warns about big mistakes and gives hints. Unrated.', glyph: '♘', group: 'main' },
  { id: 'casual', title: 'Casual game', detail: 'Relaxed: take-backs allowed, nothing measured.', glyph: '♙', group: 'main' },
  { id: 'challenge', title: 'Challenge', detail: 'An opponent stronger than your estimate. Rated.', glyph: '♛', group: 'main' },
  { id: 'custom', title: 'Custom', detail: 'Choose level, style, colour, clock and start position.', glyph: '♗', group: 'main' },
  { id: 'opening', title: 'Opening battle', detail: 'Start from a known opening and take it from there.', glyph: '♞', group: 'scenario' },
  { id: 'convert', title: 'Convert the advantage', detail: 'You are winning. Bring it home against resistance.', glyph: '♜', group: 'scenario' },
  { id: 'defend', title: 'Defend the position', detail: 'You are worse. Hold on, set problems, look for swindles.', glyph: '♝', group: 'scenario' },
  { id: 'endgame', title: 'Endgame play-out', detail: 'Theoretical endgames against the engine.', glyph: '♚', group: 'scenario' },
]

const clocks = [{ value: 'none', label: 'No clock' }, { value: '5+3', label: '5+3' }, { value: '10+5', label: '10+5' }, { value: '15+10', label: '15+10' }, { value: '30+0', label: '30+0' }]
const parseClock = (value: string) => value === 'none' ? null : { base: Number(value.split('+')[0]) * 60_000, increment: Number(value.split('+')[1]) * 1000 }
const turnAfter = (fen: string) => fen.split(' ')[1] as 'w' | 'b'

/** Scenario starting positions come from verified data: the opening catalogue, Lichess puzzles and tablebase positions. */
async function scenarioStart(choice: Choice, level: number): Promise<{ fen: string; color: 'w' | 'b'; scenario: string } | null> {
  const random = Math.random()
  if (choice === 'opening') {
    const openings = (await loadOpenings()).filter((o) => { const plies = o.pgn.split(' ').filter((t) => !/\d\./.test(t)).length; return plies >= 6 && plies <= 12 })
    const opening = openings[Math.floor(random * openings.length)]
    const chess = new Chess(); chess.loadPgn(opening.pgn)
    return { fen: chess.fen(), color: chess.turn(), scenario: opening.eco + ' ' + opening.name }
  }
  if (choice === 'endgame') {
    const endgames = await loadEndgames()
    const position = endgames[Math.floor(random * endgames.length)]
    return { fen: position.fen, color: turnAfter(position.fen), scenario: position.title }
  }
  const puzzles = (await loadPuzzles()).filter((p) => p.themes.includes(choice === 'convert' ? 'crushing' : 'advantage') && Math.abs(p.rating - level) < 400)
  for (let tries = 0; tries < 30; tries++) {
    const puzzle = puzzles[Math.floor(Math.random() * puzzles.length)]
    const chess = new Chess(puzzle.fen)
    for (const uci of puzzle.moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    if (chess.isGameOver()) continue
    const winner = new Chess(puzzle.fen).turn() === 'w' ? 'b' : 'w' // the solver
    const edge = material(chess, winner)
    if (choice === 'convert' && edge >= 3) return { fen: chess.fen(), color: winner, scenario: 'Convert: you are ' + edge + ' points of material ahead (Lichess puzzle ' + puzzle.id + ')' }
    if (choice === 'defend' && edge >= 1 && edge <= 4) return { fen: chess.fen(), color: winner === 'w' ? 'b' : 'w', scenario: 'Defend: you are ' + edge + ' points behind (Lichess puzzle ' + puzzle.id + ')' }
  }
  return null
}

export default function Play() {
  const profile = useProfile()
  const prefs = usePrefs()
  const { query } = useLocation()
  const policy = coachPolicy(prefs.coach)
  const estimate = Math.round(currentLevel(profile) / 50) * 50
  const [choice, setChoice] = useState<Choice>((query.get('mode') as Choice) || 'rated')
  const [level, setLevel] = useState(Math.max(400, Math.min(2700, estimate)))
  const [style, setStyle] = useState<BotStyle>('balanced')
  const [color, setColor] = useState<'w' | 'b' | 'random'>('random')
  const [clock, setClock] = useState('none')
  const [fen, setFen] = useState('')
  const [fenError, setFenError] = useState('')
  const [game, setGame] = useState<{ setup: GameSetup; initial?: SavedGame } | null>(null)
  const [saved, setSaved] = useState<SavedGame | null>(null)
  const [busy, setBusy] = useState(false)
  const focus = recommend(profile, prefs, concepts)[0]?.concept

  useEffect(() => {
    void getKv<SavedGame>('game').then((value) => {
      if (value?.setup && Array.isArray(value.moves)) {
        if (query.get('resume')) setGame({ setup: value.setup, initial: value }); else setSaved(value)
      }
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function start() {
    setBusy(true)
    const pickColor = color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : color
    const base = { style: choice === 'custom' ? style : 'balanced' as BotStyle, clock: parseClock(clock), color: pickColor, startFen: START }
    let setup: GameSetup
    const modeOf: Record<Choice, GameMode> = { rated: 'rated', casual: 'casual', coach: 'coach', challenge: 'challenge', custom: 'custom', opening: 'scenario', convert: 'scenario', defend: 'scenario', endgame: 'scenario' }
    if (choice === 'custom' && fen.trim()) {
      try { loadPosition(fen.trim()) } catch (error) { setFenError((error as Error).message); setBusy(false); return }
    }
    if (choice === 'opening' || choice === 'convert' || choice === 'defend' || choice === 'endgame') {
      const scenario = await scenarioStart(choice, estimate)
      if (!scenario) { setBusy(false); setFenError('No suitable position was found. Try again.'); return }
      setup = { ...base, mode: 'scenario', level: estimate, color: scenario.color, startFen: scenario.fen, scenario: scenario.scenario, rated: false, coach: false, takebacks: true }
    } else {
      const lvl = choice === 'challenge' ? estimate + policy.challengeGap : choice === 'custom' ? level : estimate
      setup = { ...base, mode: modeOf[choice], level: Math.max(400, Math.min(2800, lvl)), rated: choice === 'rated' || choice === 'challenge',
        coach: choice === 'coach', takebacks: choice === 'casual' || choice === 'coach' || choice === 'custom', startFen: choice === 'custom' && fen.trim() ? fen.trim() : START }
      if (setup.startFen !== START) setup.rated = false
    }
    await setKv('game', undefined)
    setGame({ setup })
    setBusy(false)
  }

  if (game) return <Game key={JSON.stringify(game.setup) + (game.initial?.at ?? '')} setup={game.setup} initial={game.initial} onExit={() => setGame(null)}
    header={game.setup.scenario ? <p className="faint" style={{ fontSize: '0.88rem' }}>{game.setup.scenario}</p> : undefined} />

  return <div className="play-setup fade-in">
    <header className="stack" style={{ ['--gap' as string]: '12px' }}>
      <h1 className="page-title">Play the <em>computer</em>.</h1>
      <p className="lead">Opponents make human-like mistakes at lower levels. Levels are lrnchess’s own scale and are not calibrated against human ratings.</p>
    </header>
    {saved && <div className="panel pad row">
      <div className="stack" style={{ ['--gap' as string]: '2px' }}><strong>Unfinished game</strong><span className="faint">{styleInfo[saved.setup.style].title} · {saved.setup.level} · {saved.moves.length} moves played</span></div>
      <span className="spacer" />
      <button className="btn primary" onClick={() => setGame({ setup: saved.setup, initial: saved })}>Resume</button>
      <button className="btn quiet" onClick={() => { void setKv('game', undefined); setSaved(null) }}>Discard</button>
    </div>}
    <section className="stack" style={{ ['--gap' as string]: '12px' }}>
      <h2 className="section-title">Mode</h2>
      <div className="modes">{choices.filter((c) => c.group === 'main').map((c) => <ModeCard key={c.id} c={c} on={choice === c.id} pick={setChoice} />)}</div>
      <h2 className="section-title" style={{ marginTop: 12 }}>Scenarios</h2>
      <div className="modes">{choices.filter((c) => c.group === 'scenario').map((c) => <ModeCard key={c.id} c={c} on={choice === c.id} pick={setChoice} />)}</div>
    </section>
    <section className="panel pad setup-panel">
      {choice === 'custom' && <>
        <label className="field"><span>Opponent level: <strong className="num">{level}</strong></span>
          <input type="range" min={400} max={2700} step={50} value={level} onChange={(event) => setLevel(Number(event.target.value))} /></label>
        <label className="field"><span>Style</span>
          <select className="input" value={style} onChange={(event) => setStyle(event.target.value as BotStyle)}>
            {(Object.keys(styleInfo) as BotStyle[]).map((id) => <option key={id} value={id}>{styleInfo[id].title}</option>)}
          </select><small className="faint">{styleInfo[style].detail}</small></label>
        <label className="field"><span>Start position (FEN, optional)</span>
          <input className="input" value={fen} onChange={(event) => { setFen(event.target.value); setFenError('') }} placeholder="Leave empty for the normal start" spellCheck={false} /></label>
      </>}
      {choice !== 'convert' && choice !== 'defend' && choice !== 'endgame' && choice !== 'opening' && <div className="field"><span>Your colour</span>
        <Segmented label="Colour" value={color} onChange={setColor} options={[{ value: 'w', label: 'White' }, { value: 'random', label: 'Random' }, { value: 'b', label: 'Black' }]} /></div>}
      <div className="field"><span>Clock</span><Segmented label="Clock" value={clock} onChange={setClock} options={clocks} /></div>
      <div className="stack" style={{ ['--gap' as string]: '10px' }}>
        {choice !== 'custom' && <p className="muted num">Opponent: about {choice === 'challenge' ? estimate + policy.challengeGap : estimate}{choice === 'challenge' ? ' (your estimate + ' + policy.challengeGap + ')' : ''}</p>}
        {fenError && <p className="bad-text">{fenError}</p>}
        <button className="btn primary" onClick={start} disabled={busy}>{busy ? 'Setting up…' : 'Start game'}</button>
      </div>
    </section>
    <section className="briefing" aria-labelledby="briefing-title">
      <h2 id="briefing-title" className="section-title">Before you play</h2>
      <Coach mood="thinking" live={false} messages={[
        ...briefing(profile, choice === 'custom' ? level : choice === 'challenge' ? estimate + policy.challengeGap : estimate),
        ...(choice === 'rated' || choice === 'challenge' ? ['Rated games are yours alone: I stay quiet until it’s over. Afterwards we can review it together.']
          : focus ? ['Something to practise in this game: ' + focus.title.toLowerCase() + '. ' + focus.spot] : []),
      ]} />
    </section>
  </div>
}

function ModeCard({ c, on, pick }: { c: typeof choices[number]; on: boolean; pick: (id: Choice) => void }) {
  return <button className="mode" aria-pressed={on} onClick={() => pick(c.id)}><span className="glyph" aria-hidden="true">{c.glyph}</span><h3>{c.title}</h3><p>{c.detail}</p></button>
}
