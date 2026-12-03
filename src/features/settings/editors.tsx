import { coachPolicy, say } from '../../core/coach.ts'
import { accessories, ambitions, focusGoals, personalities, ratingTargets, sessionLengths } from '../../core/prefs.ts'
import { owlPalette } from '../../core/color.ts'
import type { CoachPrefs, Prefs } from '../../core/prefs.ts'
import { setPrefs, usePrefs } from '../../data/store.ts'
import { useEffect, useRef } from 'react'
import { Owl, plumage } from '../../ui/Owl.tsx'
import { DraftInput, Segmented, useDraft } from '../../ui/kit.tsx'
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
const setCoach = (patch: Partial<CoachPrefs>) => setPrefs((p) => ({ ...p, coach: { ...p.coach, ...patch } }))
const accessoryText: Record<CoachPrefs['accessory'], string> = { none: 'None', scarf: 'Scarf', bowtie: 'Bow tie', monocle: 'Monocle', cap: 'Cap' }
// The original plumages first, then deeper tones chosen to stay readable on every theme.
const plumageChoices: [string, string][] = [['gold', 'Gold'], ['snow', 'Snow'], ['ember', 'Ember'], ['slate', 'Slate'], ['moss', 'Moss'],
  ['#7b5232', 'Walnut'], ['#3b3431', 'Ebony'], ['#8c2f40', 'Claret'], ['#3e5194', 'Royal'], ['#2f7f7a', 'Teal'], ['#8b78b8', 'Lavender']]
const DEFAULT_PLUMAGE = 'gold'
const swatch = (value: string) => { const [body, belly] = plumage[value] ?? owlPalette(value); return { ['--body' as string]: body, ['--belly' as string]: belly } }

/**
 * Coach customization. The preview owl follows every change live; while the custom colour is dragged only this panel
 * re-renders, and the colour is saved once the player pauses or closes the picker. Personality changes real
 * behaviour (shown under the preview), never chess facts.
 */
export function CoachEditor() {
  const { coach } = usePrefs()
  const policy = coachPolicy(coach)
  const [colour, preview, flush] = useDraft(coach.plumage, (next: string) => setCoach({ plumage: next }))
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => { const input = picker.current; input?.addEventListener('change', flush); return () => input?.removeEventListener('change', flush) }, [flush])
  const choose = (value: string) => { preview(value); flush() }
  const custom = !plumageChoices.some(([value]) => value === colour)
  const shown = { ...coach, plumage: colour }
  return <div className="coach-editor">
    <aside className="coach-stage panel">
      <div className="owl-pedestal"><Owl coach={shown} mood="happy" title={coach.name + ', your coach'} /></div>
      <div className="bubble"><span className="who">{coach.name}</span>{say(coach.personality, 'correct', 1)} {sample[policy.detail]}</div>
      <p className="faint coach-effect">{personalityEffect[coach.personality]}</p>
    </aside>
    <div className="coach-groups">
      <section className="coach-group" aria-labelledby="coach-look"><h3 id="coach-look">Appearance</h3>
        <label className="field"><span>Name</span><DraftInput className="input" value={coach.name} maxLength={24} onCommit={(name) => { if (name) setCoach({ name }) }} /></label>
        <div className="field"><span>Plumage</span>
          <div className="plumages" role="group" aria-label="Plumage colour">
            {plumageChoices.map(([value, name]) => <button key={value} type="button" className="plumage" aria-pressed={colour === value} onClick={() => choose(value)} data-tip={name}>
              <span style={swatch(value)} /><small>{name}</small></button>)}
            <label className={'plumage custom' + (custom ? ' on' : '')} data-tip="Pick any colour"><span style={custom ? swatch(colour) : undefined}>
              <input ref={picker} type="color" value={custom ? colour : '#c9973f'} onChange={(event) => preview(event.target.value)} onBlur={flush} aria-label="Custom plumage colour" /></span>
              <small>{custom ? colour.toUpperCase() : 'Custom'}</small></label>
          </div>
          {colour !== DEFAULT_PLUMAGE && <button type="button" className="btn small quiet reset-plumage" onClick={() => choose(DEFAULT_PLUMAGE)}>Reset to Gold</button>}
        </div>
        <div className="field"><span>Accessory</span><Segmented label="Accessory" value={coach.accessory} onChange={(accessory) => setCoach({ accessory })} options={accessories.map((value) => ({ value, label: accessoryText[value] }))} /></div>
      </section>
      <section className="coach-group" aria-labelledby="coach-style"><h3 id="coach-style">Teaching style</h3>
        <div className="field"><span>Personality</span><div className="chips">{personalities.map((value) => <button key={value} className="chip" aria-pressed={coach.personality === value} onClick={() => setCoach({ personality: value })}>{personalityText[value]}</button>)}</div></div>
        <div className="field"><span>Explanations</span><Segmented label="Explanation length" value={coach.explanation} onChange={(explanation) => setCoach({ explanation })} options={[{ value: 'short', label: 'Short' }, { value: 'balanced', label: 'Balanced' }, { value: 'detailed', label: 'Detailed' }]} /></div>
        <div className="field"><span>Feedback tone</span><Segmented label="Feedback tone" value={coach.feedback} onChange={(feedback) => setCoach({ feedback })} options={[{ value: 'gentle', label: 'Gentle' }, { value: 'balanced', label: 'Balanced' }, { value: 'blunt', label: 'Blunt' }]} /></div>
        <div className="field"><span>Assistance</span><Segmented label="Assistance level" value={coach.assistance} onChange={(assistance) => setCoach({ assistance })} options={[{ value: 'minimal', label: 'Minimal' }, { value: 'standard', label: 'Standard' }, { value: 'generous', label: 'Generous' }]} /></div>
      </section>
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
