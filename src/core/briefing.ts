import { insights } from './insights.ts'
import type { Profile } from './profile.ts'
import { ratedGames } from './profile.ts'

/**
 * The coach's pre-game briefing: only facts measured from the player's own games, plus one thing to watch for.
 * With no evidence it says so instead of inventing advice.
 */
export function briefing(profile: Profile, opponent: number): string[] {
  const lines: string[] = []
  const rated = ratedGames(profile.games)
  const recent = rated.slice(-5)
  if (recent.length >= 2) {
    const wins = recent.filter((game) => game.result === 1).length, draws = recent.filter((game) => game.result === 0.5).length
    lines.push('Your last ' + recent.length + ' rated games: ' + wins + ' win' + (wins === 1 ? '' : 's') + ', ' + draws + ' draw' + (draws === 1 ? '' : 's') + ', ' + (recent.length - wins - draws) + ' loss' + (recent.length - wins - draws === 1 ? '' : 'es') + '.')
  }

  const playing = profile.playing
  if (playing.rating !== null && playing.low !== null && playing.high !== null) {
    const gap = opponent - playing.rating
    lines.push('This opponent plays at about ' + opponent + '; your estimate is ' + playing.rating + ' (' + playing.low + '–' + playing.high + ')'
      + (Math.abs(gap) < 75 ? ', an even match.' : gap > 0 ? ', so expect a harder game.' : ', so play for a clean win.'))
  }

  // Where mistakes cluster, by move number. Stated in move numbers because the phase split is only approximate.
  const reviewed = profile.games.filter((game) => game.review)
  const mistakes = reviewed.flatMap((game) => game.review!.mistakes.filter((mistake) => mistake.grade !== 'inaccuracy'))
  if (reviewed.length >= 3 && mistakes.length >= 6) {
    const bands = [{ label: 'moves 1–10', test: (ply: number) => ply < 20 }, { label: 'moves 11–30', test: (ply: number) => ply >= 20 && ply < 60 }, { label: 'after move 30', test: (ply: number) => ply >= 60 }]
    const counts = bands.map((band) => ({ ...band, count: mistakes.filter((mistake) => band.test(mistake.ply)).length })).sort((a, b) => b.count - a.count)
    if (counts[0].count / mistakes.length >= 0.5) lines.push(counts[0].count + ' of your ' + mistakes.length + ' mistakes in reviewed games came ' + counts[0].label + '. Slow down there.')
  }

  const weakness = insights(profile).found.find((item) => item.kind === 'weakness' && item.concept)
  if (weakness) lines.push('Watch for: ' + weakness.title.toLowerCase() + '. ' + weakness.evidence)

  const unreviewed = profile.games.filter((game) => !game.review && game.moves.length >= 10).length
  if (!lines.length) lines.push('I don’t know your games yet. After this one, review it and I’ll know what to watch for next time.')
  else if (unreviewed >= 2) lines.push(unreviewed + ' of your games aren’t reviewed yet. Reviewing them makes this briefing sharper.')
  return lines
}
