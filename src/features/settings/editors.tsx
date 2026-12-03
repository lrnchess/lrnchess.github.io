import { coachPolicy, say } from '../../core/coach.ts'
import { accessories, ambitions, eyeColors, focusGoals, personalities, plumages, ratingTargets, sessionLengths } from '../../core/prefs.ts'
import type { CoachPrefs, Prefs } from '../../core/prefs.ts'
import { setPrefs, usePrefs } from '../../data/store.ts'
import { useState } from 'react'
import { irises, Owl } from '../../ui/Owl.tsx'
import type { Mood } from '../../ui/Owl.tsx'
import { DraftInput, Segmented } from '../../ui/kit.tsx'
import './settings.css'

const personalityText: Record<CoachPrefs['personality'], string> = {
  supportive: 'Friendly and supportive', analytical: 'Calm and analytical', direct: 'Direct and concise', challenging: 'Challenging but constructive',
}
const personalityEffect: Record<CoachPrefs['personality'], string> = {
  supportive: 'Offers a hint after one miss and starts exercises slightly easier.',
  analytical: 'Shows numbers and longer explanations; offers hints after two misses.',
  direct: 'Short answers; hints only when you ask.',
  challenging: 'Harder exercises and stronger challenge games; hints only when you ask.',
}
const sample = { short: 'Nc7+ forks king and rook.', balanced: 'Nc7+ checks the king and attacks the rook on a8 at the same time. After the king moves, the rook falls.', detailed: 'Nc7+ is a fork: the knight checks the king on e8 and attacks the rook on a8. Check must be answered first, so Black cannot save the rook. After Kd8 Nxa8, White is a full rook ahead. Look for squares that hit the king and an undefended piece together.' }
const cap = (text: string) => text[0].toUpperCase() + text.slice(1)
const moods: [Mood, string][] = [['idle', 'Calm'], ['happy', 'Pleased'], ['proud', 'Proud'], ['thinking', 'Thinking'], ['surprised', 'Surprised'], ['concerned', 'Concerned']]
const setCoach = (patch: Partial<CoachPrefs>) => setPrefs((p) => ({ ...p, coach: { ...p.coach, ...patch } }))

/** Coach customization with a live preview. Personality changes real behaviour (shown below), never chess facts. */
export function CoachEditor() {
  const { coach } = usePrefs()
  const policy = coachPolicy(coach)
  const [mood, setMood] = useState<Mood>('happy')
  return <div className="coach-editor">
    <div className="coach-preview panel pad">
      <div style={{ width: 150, height: 150, margin: '0 auto' }}><Owl coach={coach} mood={mood} title={coach.name + ', your coach, looking ' + moods.find(([value]) => value === mood)![1].toLowerCase()} /></div>
      <div className="mood-picker" role="radiogroup" aria-label="Preview an expression">{moods.map(([value, label]) =>
        <button key={value} type="button" role="radio" aria-checked={mood === value} className="chip" onClick={() => setMood(value)}>{label}</button>)}</div>
      <div className="bubble"><span className="who">{coach.name}</span>{say(coach.personality, 'correct', 1)} {sample[policy.detail]}</div>
      <p className="faint" style={{ fontSize: '0.85rem' }}>{personalityEffect[coach.personality]}</p>
    </div>
    <div className="stack" style={{ ['--gap' as string]: '16px' }}>
      <label className="field"><span>Name</span><DraftInput className="input" value={coach.name} maxLength={24} onCommit={(name) => { if (name) setCoach({ name }) }} /></label>
      <div className="field"><span>Plumage</span><div className="chips">{plumages.map((value) => <button key={value} className="chip" aria-pressed={coach.plumage === value} onClick={() => setCoach({ plumage: value })}>{cap(value)}</button>)}</div></div>
      <div className="field"><span>Accessory</span><div className="chips">{accessories.map((value) => <button key={value} className="chip" aria-pressed={coach.accessory === value} onClick={() => setCoach({ accessory: value })}>{value === 'none' ? 'None' : value === 'bowtie' ? 'Bow tie' : cap(value)}</button>)}</div></div>
      <div className="field"><span>Eye colour</span><div className="eye-swatches" role="radiogroup" aria-label="Eye colour">{eyeColors.map((value) =>
        <button key={value} type="button" role="radio" aria-checked={coach.eyes === value} className="eye-swatch" onClick={() => { setCoach({ eyes: value }); setMood('surprised'); setTimeout(() => setMood('happy'), 650) }}>
          <span style={{ ['--iris' as string]: irises[value] }} /><small>{cap(value)}</small></button>)}</div></div>
      <div className="field"><span>Personality</span><div className="chips">{personalities.map((value) => <button key={value} className="chip" aria-pressed={coach.personality === value} onClick={() => setCoach({ personality: value })}>{personalityText[value]}</button>)}</div></div>
      <div className="field"><span>Explanations</span><Segmented label="Explanation length" value={coach.explanation} onChange={(explanation) => setCoach({ explanation })} options={[{ value: 'short', label: 'Short' }, { value: 'balanced', label: 'Balanced' }, { value: 'detailed', label: 'Detailed' }]} /></div>
      <div className="field"><span>Feedback tone</span><Segmented label="Feedback tone" value={coach.feedback} onChange={(feedback) => setCoach({ feedback })} options={[{ value: 'gentle', label: 'Gentle' }, { value: 'balanced', label: 'Balanced' }, { value: 'blunt', label: 'Blunt' }]} /></div>
      <div className="field"><span>Assistance</span><Segmented label="Assistance level" value={coach.assistance} onChange={(assistance) => setCoach({ assistance })} options={[{ value: 'minimal', label: 'Minimal' }, { value: 'standard', label: 'Standard' }, { value: 'generous', label: 'Generous' }]} /></div>
    </div>
  </div>
}

const ambitionText: Record<Prefs['goals']['ambition'], string> = {
  fun: 'Have fun', confidence: 'Build confidence', potential: 'Reach my full potential', elo: 'Reach a specific rating', competitive: 'Prepare for competitive play', grandmaster: 'Aim for Grandmaster', custom: 'Something else',
}
const focusText: Record<string, string> = { blunders: 'Stop blundering', openings: 'Openings', calculation: 'Calculation', tactics: 'Tactics', strategy: 'Strategy', defense: 'Defence', mates: 'Checkmates', endgames: 'Endgames' }
const setGoals = (patch: Partial<Prefs['goals']>) => setPrefs((p) => ({ ...p, goals: { ...p.goals, ...patch } }))

export function GoalsEditor() {
  const { goals } = usePrefs()
  return <div className="stack" style={{ ['--gap' as string]: '22px' }}>
    <div className="field"><span>What do you want from chess?</span>
      <div className="chips">{ambitions.map((value) => <button key={value} className="chip" aria-pressed={goals.ambition === value} onClick={() => setGoals({ ambition: value, target: value === 'grandmaster' ? 2500 : goals.target })}>{ambitionText[value]}</button>)}</div>
      {goals.ambition === 'custom' && <DraftInput className="input" placeholder="In your own words" aria-label="Your goal in your own words" value={goals.custom ?? ''} maxLength={120} onCommit={(custom) => setGoals({ custom })} />}
      {goals.ambition === 'grandmaster' && <p className="faint" style={{ fontSize: '0.88rem' }}>A great goal to aim at. To be honest about it: the Grandmaster title is awarded by FIDE for results in official over-the-board events. lrnchess ratings are training estimates and can’t earn titles, but they can show whether you’re getting stronger.</p>}
    </div>
    <div className="field"><span>Rating target (optional)</span>
      <div className="chips">
        <button className="chip" aria-pressed={!goals.target} onClick={() => setGoals({ target: undefined })}>No target</button>
        {ratingTargets.map((value) => <button key={value} className="chip num" aria-pressed={goals.target === value} onClick={() => setGoals({ target: value })}>{value}</button>)}
      </div>
      <p className="faint" style={{ fontSize: '0.85rem' }}>Targets use lrnchess’s internal scale. They are estimates, not FIDE, Chess.com or Lichess ratings.</p>
    </div>
    <div className="field"><span>Focus on</span>
      <div className="chips">{focusGoals.map((value) => {
        const on = goals.focus.includes(value)
        return <button key={value} className="chip" aria-pressed={on} onClick={() => setGoals({ focus: on ? goals.focus.filter((item) => item !== value) : [...goals.focus, value] })}>{focusText[value]}</button>
      })}</div></div>
    <div className="field"><span>A typical session</span>
      <Segmented label="Session length" value={goals.minutes} onChange={(minutes) => setGoals({ minutes })} options={sessionLengths.map((value) => ({ value, label: value + ' min' }))} /></div>
  </div>
}
