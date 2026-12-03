import type { Concept } from '../content/concepts.ts'
import { stages, stageTitles } from '../content/concepts.ts'
import { focusSkills } from './adaptive.ts'
import type { Prefs } from './prefs.ts'
import type { Profile } from './profile.ts'
import { ratedGames } from './profile.ts'
import { GAMES_MIN, skillNames } from './skills.ts'

/**
 * Milestones built from the player's own ambition, rating target and focus goals. Each is a measurable event in the
 * profile: reached means the data shows it happened, never "time spent". Rating steps use the measured estimate only.
 */
export interface Milestone {
  id: string
  title: string
  detail: string
  reached: boolean
  reachedAt?: number
  /** Where to go to work on it. */
  link?: 'play' | 'learn' | 'progress' | 'check'
  skill?: string
}

const round100 = (value: number) => Math.ceil(value / 100) * 100

export function milestones(profile: Profile, prefs: Prefs, all: Concept[]): { list: Milestone[]; goal?: Milestone } {
  const list: Milestone[] = []
  const rated = ratedGames(profile.games)
  const playing = profile.playing
  const measured = playing.samples >= GAMES_MIN && playing.rating !== null

  list.push({ id: 'first-rated', title: 'First rated game', detail: 'A rated game against the computer, without help.', reached: rated.length > 0, reachedAt: rated[0]?.at, link: 'play' })
  list.push({ id: 'elo-measured', title: 'Playing Elo measured', detail: 'Your estimate appears after ' + GAMES_MIN + ' rated games.', reached: measured,
    reachedAt: measured ? playing.history[GAMES_MIN - 1]?.at : undefined, link: 'play' })

  // Focus goals: first measure the skill, then lift it.
  for (const focus of prefs.goals.focus.slice(0, 2)) {
    const skill = focusSkills[focus]?.[0]
    if (!skill) continue
    const summary = profile.skills[skill]
    const shown = summary.rating !== null
    list.push({ id: 'measure-' + skill, title: skillNames[skill] + ' measured', detail: 'A skill check or 8 clean attempts give it a number.', reached: shown,
      reachedAt: shown ? summary.history[7]?.at : undefined, link: 'check', skill })
    if (shown) {
      const next = round100(summary.rating! + 1)
      list.push({ id: 'lift-' + skill + '-' + next, title: skillNames[skill] + ' ' + next, detail: 'Your ' + skillNames[skill].toLowerCase() + ' estimate reaching ' + next + '.', reached: false, link: 'check', skill })
    }
  }

  // Curriculum: the next stage still open.
  for (const stage of stages) {
    const inStage = all.filter((concept) => concept.stage === stage)
    const done = inStage.filter((concept) => profile.concepts.get(concept.id)?.mastered)
    if (done.length < inStage.length) {
      list.push({ id: 'stage-' + stage, title: stageTitles[stage] + ' mastered', detail: done.length + ' of ' + inStage.length + ' concepts mastered so far.', reached: false, link: 'learn' })
      break
    }
    const at = Math.max(...done.map((concept) => profile.concepts.get(concept.id)!.masteredAt ?? 0))
    list.push({ id: 'stage-' + stage, title: stageTitles[stage] + ' mastered', detail: 'Every concept in the stage passed its mastery test.', reached: true, reachedAt: at, link: 'learn' })
  }

  // Rating steps toward the target (or the next two hundreds when no target is set).
  const target = prefs.goals.target
  const from = measured ? playing.rating! : profile.start.rating
  let goal: Milestone | undefined
  const steps = target && target > from ? (() => {
    const gap = target - from, size = Math.max(100, round100(gap / 4))
    const values: number[] = []
    for (let value = round100(from + 1); value < target; value += size) values.push(value)
    return [...values, target]
  })() : [round100(from + 1), round100(from + 1) + 100]
  for (const value of steps) {
    const at = measured ? playing.history.slice(GAMES_MIN - 1).find((point) => point.rating >= value)?.at : undefined
    const milestone: Milestone = { id: 'elo-' + value, title: 'Playing Elo ' + value, detail: value === target ? 'Your goal.' : 'On the way to ' + (target ?? 'your next level') + '.',
      reached: at !== undefined, reachedAt: at, link: 'play' }
    list.push(milestone)
    if (value === target) goal = milestone
  }

  // Reached first (in time order), then the open ones in the order a player meets them.
  const reached = list.filter((item) => item.reached).sort((a, b) => (a.reachedAt ?? 0) - (b.reachedAt ?? 0))
  return { list: [...reached, ...list.filter((item) => !item.reached)], goal }
}
