import type { Move } from 'chess.js'
import type { BotStyle } from '../../core/events.ts'
import type { Dna } from '../../core/dna.ts'
import type { Profile } from '../../core/profile.ts'
import type { StyleBias } from '../../engine/opponent.ts'

export const styleInfo: Record<BotStyle, { title: string; detail: string }> = {
  balanced: { title: 'Balanced', detail: 'Plays the position on its merits.' },
  attacker: { title: 'Attacker', detail: 'Prefers checks, captures and pieces aimed at your king.' },
  defender: { title: 'Defender', detail: 'Keeps its king covered and neutralises threats first.' },
  strategist: { title: 'Strategist', detail: 'Quiet, central, long-term moves.' },
  endgame: { title: 'Endgame specialist', detail: 'Trades pieces and steers toward endgames.' },
  unpredictable: { title: 'Unpredictable', detail: 'Wider choice of moves; harder to read.' },
  mirror: { title: 'Your mirror', detail: 'Copies your measured tendencies from your own games.' },
  counter: { title: 'Your counter', detail: 'Steers games toward the areas your ratings say are weakest.' },
}

const near = (a: string, b?: string) => Boolean(b) && Math.max(Math.abs(a.charCodeAt(0) - b!.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b![1]))) <= 2
const kingSquare = (fen: string, color: 'w' | 'b') => {
  let index = 0
  for (const char of fen.split(' ')[0]) {
    if (char === '/') continue
    if (/\d/.test(char)) { index += Number(char); continue }
    if (char === (color === 'w' ? 'K' : 'k')) return 'abcdefgh'[index % 8] + (8 - Math.floor(index / 8))
    index += 1
  }
  return undefined
}
const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

const biases: Record<'attacker' | 'defender' | 'strategist' | 'endgame', StyleBias> = {
  attacker: (move: Move) => (move.san.includes('+') ? 28 : 0) + (move.captured ? 14 : 0) + (near(move.to, kingSquare(move.before, move.color === 'w' ? 'b' : 'w')) ? 16 : 0),
  defender: (move: Move) => (move.piece !== 'k' && near(move.to, kingSquare(move.before, move.color)) ? 16 : 0) + (move.piece === 'p' && near(move.from, kingSquare(move.before, move.color)) ? -20 : 0) + (move.isKingsideCastle() || move.isQueensideCastle() ? 20 : 0),
  strategist: (move: Move, opening: boolean) => (/^[c-f][3-6]$/.test(move.to) && move.piece !== 'q' ? 12 : 0) + (!move.captured && !move.san.includes('+') ? 8 : 0) + (opening && move.piece === 'q' ? -20 : 0),
  endgame: (move: Move) => move.captured && move.piece !== 'p' && values[move.captured] === values[move.piece] ? 30 : 0,
}

/** Mirror leans attacking or solid in proportion to the player's measured forcing-move rate. */
export function styleBias(style: BotStyle, profile: Profile, dna: Dna): { bias?: StyleBias; temperature: number; resolved: string } {
  if (style === 'unpredictable') return { temperature: 1.9, resolved: 'unpredictable' }
  if (style === 'attacker' || style === 'defender' || style === 'strategist' || style === 'endgame') return { bias: biases[style], temperature: 1, resolved: style }
  if (style === 'mirror') {
    const aggression = dna.enough ? dna.traits[0].rate : 0.3
    const weight = Math.max(0, Math.min(1, (aggression - 0.2) / 0.25))
    return { bias: (move, opening) => weight * biases.attacker(move, opening) + (1 - weight) * biases.strategist(move, opening), temperature: 1, resolved: weight > 0.5 ? 'attacking, like you' : 'patient, like you' }
  }
  if (style === 'counter') {
    const skills = profile.skills
    const rated = (['endgames', 'tactics', 'defense', 'calculation', 'positional'] as const).filter((skill) => skills[skill].rating !== null)
    const weakest = rated.sort((a, b) => skills[a].rating! - skills[b].rating!)[0]
    if (weakest === 'endgames') return { bias: biases.endgame, temperature: 1, resolved: 'toward endgames (your lowest-rated area)' }
    if (weakest === 'defense' || weakest === 'tactics' || weakest === 'calculation') return { bias: biases.attacker, temperature: 1, resolved: 'sharp and forcing (your ' + weakest + ' rating is lowest)' }
    if (weakest === 'positional') return { bias: biases.strategist, temperature: 1, resolved: 'slow and positional (your lowest-rated area)' }
    return { bias: biases.attacker, temperature: 1, resolved: 'sharp (not enough rated skills yet to target a weakness)' }
  }
  return { temperature: 1, resolved: 'balanced' }
}
