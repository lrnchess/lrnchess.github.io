import type { CoachPrefs, Personality } from './prefs.ts'

/**
 * Coach settings become a policy that every page uses. Personality changes how much help is offered, how long
 * explanations are and how hard the default challenge is. It never changes chess facts or how answers are judged.
 */
export interface CoachPolicy {
  /** Failed tries before a hint is offered without asking (Infinity: only on request). */
  offerHintAfter: number
  /** Highest hint level shown before the solution needs an explicit "show me". */
  hintCeiling: number
  detail: 'short' | 'balanced' | 'detailed'
  /** Elo offset for default exercise difficulty: negative is gentler, positive is harder. */
  challenge: number
  /** Challenge games play this much above the player's estimate. */
  challengeGap: number
  showNumbers: boolean
}

const base: Record<Personality, CoachPolicy> = {
  supportive: { offerHintAfter: 1, hintCeiling: 5, detail: 'balanced', challenge: -50, challengeGap: 100, showNumbers: false },
  analytical: { offerHintAfter: 2, hintCeiling: 5, detail: 'detailed', challenge: 0, challengeGap: 150, showNumbers: true },
  direct: { offerHintAfter: Infinity, hintCeiling: 5, detail: 'short', challenge: 0, challengeGap: 150, showNumbers: false },
  challenging: { offerHintAfter: Infinity, hintCeiling: 3, detail: 'balanced', challenge: 75, challengeGap: 200, showNumbers: true },
}

export function coachPolicy(coach: CoachPrefs): CoachPolicy {
  const policy = { ...base[coach.personality] }
  policy.detail = coach.explanation
  if (coach.assistance === 'minimal') { policy.offerHintAfter = Infinity; policy.hintCeiling = Math.min(policy.hintCeiling, 3) }
  if (coach.assistance === 'generous') { policy.offerHintAfter = Math.min(policy.offerHintAfter, 1); policy.hintCeiling = 5 }
  return policy
}

type Tone = 'correct' | 'wrong' | 'hint' | 'streak' | 'struggle' | 'mastered' | 'welcome'
const lines: Record<Personality, Record<Tone, string[]>> = {
  supportive: {
    correct: ['That’s it.', 'Nicely found.', 'Yes, exactly right.'],
    wrong: ['Not quite. Have another look.', 'Close. Something is still defended.', 'That one doesn’t work. Try again.'],
    hint: ['Here’s a nudge.', 'Let’s look at this together.'],
    streak: ['You’re seeing these clearly now.'],
    struggle: ['These are tough. Let’s try an easier one, or a different way of looking at it.'],
    mastered: ['You’ve proven this one. I’ll check back so it sticks.'],
    welcome: ['Good to see you.'],
  },
  analytical: {
    correct: ['Correct. The line holds.', 'Right: that’s the strongest continuation.'],
    wrong: ['Incorrect. Check the opponent’s best reply.', 'That fails. Compare forcing moves first.'],
    hint: ['Consider this.', 'One structural clue.'],
    streak: ['Your recent results are above expectation for this level.'],
    struggle: ['Your recent results here are below expectation. An easier set will give better information.'],
    mastered: ['Mastery test passed. Retention checks are scheduled.'],
    welcome: ['Ready when you are.'],
  },
  direct: {
    correct: ['Correct.', 'Yes.'],
    wrong: ['No. Try again.', 'Wrong move.'],
    hint: ['Hint.'],
    streak: ['Good run.'],
    struggle: ['Too hard right now. Dropping the level.'],
    mastered: ['Mastered.'],
    welcome: ['Let’s go.'],
  },
  challenging: {
    correct: ['Good. Now do it under pressure.', 'Right. Next one is harder.'],
    wrong: ['No. Calculate before you move.', 'That doesn’t hold up. Again.'],
    hint: ['One clue, then it’s on you.'],
    streak: ['Fine. Raising the bar.'],
    struggle: ['We’ll step back briefly. Then we push again.'],
    mastered: ['Mastered. I’ll test it again when you least expect it.'],
    welcome: ['Let’s work.'],
  },
}

/** A tone line for the personality. `seed` keeps the choice stable for one event (no flicker on re-render). */
export function say(personality: Personality, tone: Tone, seed = 0) {
  const options = lines[personality][tone]
  return options[Math.abs(seed) % options.length]
}
