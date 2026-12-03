import type { Skill } from '../core/events.ts'

export const stages = ['fundamentals', 'tactics', 'checkmates', 'endgames', 'strategy'] as const
export type Stage = typeof stages[number]
export const stageTitles: Record<Stage, string> = {
  fundamentals: 'Fundamentals', tactics: 'Tactics', checkmates: 'Checkmates', endgames: 'Endgames', strategy: 'Strategy',
}

/** Practice source for a concept: Lichess puzzle themes (CC0) or an exercise generator that makes fresh, verified positions. */
export type Practice = { themes: string[]; maxRating?: number } | { generator: 'coordinates' | 'piece-moves' | 'best-capture' | 'mate-in-one' | 'endgame' ; endgames?: string[] }

export interface Concept {
  id: string
  title: string
  stage: Stage
  /** Rating band where this concept usually matters most; nothing is ever locked. */
  band: [number, number]
  prereqs: string[]
  skills: Skill[]
  practice: Practice
  summary: string
  /** How to recognize it at the board. */
  spot: string
  mistakes: string[]
}

const c = (id: string, title: string, stage: Stage, band: [number, number], prereqs: string[], skills: Skill[], practice: Practice,
  summary: string, spot: string, mistakes: string[]): Concept => ({ id, title, stage, band, prereqs, skills, practice, summary, spot, mistakes })

export const concepts: Concept[] = [
  c('coordinates', 'Board coordinates', 'fundamentals', [0, 600], [], ['visualization'], { generator: 'coordinates' },
    'Every square has a name: a file letter (a–h) and a rank number (1–8). Naming squares quickly lets you read and follow any chess explanation.',
    'Files run from a on White’s left to h on White’s right. Rank 1 is White’s back rank.',
    ['Reading the board from Black’s side without flipping the letters', 'Mixing up files and ranks']),
  c('piece-moves', 'How the pieces move', 'fundamentals', [0, 600], ['coordinates'], ['visualization'], { generator: 'piece-moves' },
    'Rooks move along ranks and files, bishops along diagonals, the queen does both, the knight jumps in an L, the king steps one square and pawns move forward and capture diagonally.',
    'Before moving, picture every square the piece could reach and what stands in the way.',
    ['Moving a bishop off its colour', 'Forgetting that pawns capture diagonally, not straight ahead', 'Thinking a knight can be blocked']),
  c('piece-values', 'Piece values and good trades', 'fundamentals', [200, 900], ['piece-moves'], ['tactics'], { generator: 'best-capture' },
    'A pawn is worth about 1, a knight or bishop about 3, a rook 5 and a queen 9. Capture when you win more than you give back.',
    'Count attackers and defenders before you capture, and compare what you take with what you might lose.',
    ['Taking a defended pawn with the queen', 'Trading a rook for a knight without a reason']),
  c('check-and-mate', 'Check and checkmate', 'fundamentals', [0, 900], ['piece-moves'], ['checkmates'], { generator: 'mate-in-one' },
    'Check attacks the king. Checkmate is a check the king cannot escape by moving, blocking or capturing. Stalemate, with no legal move and no check, is a draw.',
    'For every check, ask: can the king move, can something block, can the checker be captured?',
    ['Giving a check that lets the king walk away', 'Stalemating when a mate was one move away']),
  c('special-moves', 'Castling, en passant and promotion', 'fundamentals', [200, 1000], ['piece-moves'], ['openings'], { themes: ['castling', 'enPassant', 'promotion'] },
    'Castling moves the king two squares toward a rook, which jumps over. En passant captures a pawn that just moved two squares past yours. A pawn reaching the last rank becomes any piece.',
    'You may not castle out of, through or into check, and en passant is only allowed on the very next move.',
    ['Castling after the king has moved', 'Forgetting that promotion can choose a knight']),
  c('opening-principles', 'Opening principles', 'fundamentals', [300, 1200], ['piece-moves'], ['openings'], { themes: ['opening'], maxRating: 1500 },
    'In the opening, control the centre, develop knights and bishops quickly, castle early, and avoid moving the same piece twice without a reason.',
    'Ask what your move does for the centre, your development and your king’s safety.',
    ['Bringing the queen out early', 'Grabbing pawns while undeveloped', 'Leaving the king in the centre']),

  c('hanging-pieces', 'Hanging pieces', 'tactics', [400, 1300], ['piece-values'], ['tactics'], { themes: ['hangingPiece'] },
    'A hanging piece is attacked and not defended enough. Taking free material is the most common way games are won and lost.',
    'After every move, scan for pieces that are attacked and undefended: yours and your opponent’s.',
    ['Missing that the opponent’s last move left a piece en prise', 'Moving a defender away from a piece']),
  c('forks', 'Forks', 'tactics', [500, 1600], ['hanging-pieces'], ['tactics'], { themes: ['fork'] },
    'A fork attacks two or more targets at once. The opponent can usually save only one.',
    'Look for squares where one of your pieces would attack the king, queen or an undefended piece at the same time.',
    ['Forking pieces that defend each other', 'Ignoring that the forking piece can be captured']),
  c('pins', 'Pins', 'tactics', [600, 1700], ['hanging-pieces'], ['tactics'], { themes: ['pin'] },
    'A pin attacks a piece that cannot move without exposing something more valuable behind it. Pinned pieces are poor defenders.',
    'Line up a bishop, rook or queen with two enemy pieces, the more valuable one behind.',
    ['Counting a pinned piece as a defender', 'Breaking a pin by moving the wrong piece']),
  c('skewers', 'Skewers', 'tactics', [700, 1800], ['pins'], ['tactics'], { themes: ['skewer'] },
    'A skewer is a reversed pin: the more valuable piece is in front, must move, and exposes the piece behind it.',
    'Look for a king or queen on the same line as another piece with nothing between them.',
    ['Leaving the king and queen on one diagonal']),
  c('discovered-attacks', 'Discovered attacks', 'tactics', [800, 1900], ['pins'], ['tactics'], { themes: ['discoveredAttack', 'discoveredCheck'] },
    'Moving one piece uncovers an attack by another behind it. The moving piece is free to make a second threat.',
    'Find your pieces that stand in front of your own rook, bishop or queen pointing at a target.',
    ['Missing the opponent’s discovered check']),
  c('double-check', 'Double check', 'tactics', [1000, 2100], ['discovered-attacks'], ['tactics', 'checkmates'], { themes: ['doubleCheck'] },
    'Two pieces give check at once. The only defence is to move the king, which often leads to mate.',
    'A discovered check where the moving piece also checks.',
    ['Trying to block a double check']),
  c('removing-defender', 'Removing the defender', 'tactics', [900, 2000], ['hanging-pieces'], ['tactics'], { themes: ['capturingDefender', 'deflection'] },
    'Capture or lure away the piece that guards a key square or piece, then win what it was protecting.',
    'Ask which enemy piece holds the position together, then attack it.',
    ['Capturing the protected piece first instead of its defender']),
  c('attraction', 'Attraction and decoys', 'tactics', [1100, 2200], ['removing-defender'], ['tactics', 'calculation'], { themes: ['attraction'] },
    'A sacrifice drags a piece, often the king, onto a square where it can be forked, mated or pinned.',
    'If only the king stood on a different square, would a tactic work? Then lure it there.',
    ['Stopping the calculation after the sacrifice is accepted']),
  c('trapped-pieces', 'Trapped pieces', 'tactics', [800, 1900], ['hanging-pieces'], ['tactics', 'positional'], { themes: ['trappedPiece'] },
    'A piece with no safe squares can be attacked and won, even when it is not attacked yet.',
    'Look for enemy pieces on the rim or deep in your camp with few escape squares.',
    ['Sending a bishop to grab a pawn on a2 or h7 with no way back']),
  c('intermezzo', 'In-between moves', 'tactics', [1200, 2300], ['forks'], ['tactics', 'calculation'], { themes: ['intermezzo'] },
    'Before recapturing, an intermediate threat (often a check) forces a reply and changes the outcome.',
    'Before an automatic recapture, ask whether a stronger forcing move exists first.',
    ['Recapturing on autopilot']),
  c('clearance-interference', 'Clearance and interference', 'tactics', [1400, 2500], ['discovered-attacks'], ['tactics', 'calculation'], { themes: ['clearance', 'interference', 'xRayAttack'] },
    'Clearance vacates a square or line for another piece; interference blocks the line between an enemy piece and what it defends.',
    'Notice when one of your own pieces is in the way, or an enemy defence runs along a single line.',
    ['Overlooking that a defended square is only defended along one line']),
  c('sacrifices', 'Sound sacrifices', 'tactics', [1300, 2600], ['attraction'], ['tactics', 'calculation'], { themes: ['sacrifice'] },
    'Giving material is good when the forced follow-up wins more or mates. It must be calculated, not hoped for.',
    'Count forcing replies: checks, captures and threats after the sacrifice.',
    ['Sacrificing without seeing the defence', 'Declining a sacrifice that loses nothing for you']),

  c('mate-in-one', 'Mate in one', 'checkmates', [300, 1100], ['check-and-mate'], ['checkmates'], { themes: ['mateIn1'] },
    'Find the single move that checks the king and leaves no escape.',
    'List every check. For each, verify the king has no flight square, block or capture.',
    ['Checking with a piece that can be captured']),
  c('back-rank', 'Back-rank mate', 'checkmates', [500, 1500], ['mate-in-one'], ['checkmates', 'defense'], { themes: ['backRankMate'] },
    'A king trapped behind its own pawns on the back rank is mated by a rook or queen on that rank.',
    'Is the enemy king boxed in by its own pawns with the back rank weakly defended?',
    ['Forgetting to make luft (an escape square) for your own king']),
  c('mate-in-two', 'Mate in two', 'checkmates', [700, 1700], ['mate-in-one'], ['checkmates', 'calculation'], { themes: ['mateIn2'] },
    'A forcing first move, often a check or sacrifice, leaves only replies that allow mate.',
    'Try forcing moves first and check every legal reply.',
    ['Missing one defensive reply']),
  c('smothered-mate', 'Smothered mate', 'checkmates', [900, 1900], ['mate-in-two'], ['checkmates'], { themes: ['smotheredMate'] },
    'A knight mates a king surrounded by its own pieces, often after a queen sacrifice forces a rook to block.',
    'King in the corner, surrounded by its own pieces, and a knight nearby.',
    ['Not seeing the queen sacrifice that sets it up']),
  c('mating-nets', 'Classic mating patterns', 'checkmates', [900, 2100], ['mate-in-two'], ['checkmates'], { themes: ['anastasiaMate', 'arabianMate', 'hookMate', 'bodenMate', 'doubleBishopMate', 'operaMate', 'pillsburysMate', 'epauletteMate', 'dovetailMate'] },
    'Recurring piece setups (Anastasia’s, Arabian, Boden’s, the hook and others) that mate a king. Recognizing them saves calculation.',
    'Match the pieces around the king to a pattern you know, then check it move by move.',
    ['Forcing a pattern that does not quite fit']),
  c('long-mates', 'Longer forced mates', 'checkmates', [1300, 2600], ['mate-in-two'], ['checkmates', 'calculation'], { themes: ['mateIn3', 'mateIn4', 'mateIn5'] },
    'Mates in three or more need a chain of forcing moves, each leaving the defender no good choice.',
    'Keep the king in a shrinking box with checks and calculate every defence.',
    ['Allowing an escape square in the middle of the sequence']),

  c('basic-mates', 'Basic checkmates', 'endgames', [300, 1200], ['check-and-mate'], ['endgames', 'checkmates'], { generator: 'endgame', endgames: ['Queen and king', 'Rook and king', 'Two rooks against king', 'Queen and rook against king'] },
    'With a queen or rook, push the lone king to the edge, bring your own king closer, then mate. Watch out for stalemate.',
    'Restrict the king’s box move by move; the box should never grow.',
    ['Stalemating the lone king', 'Chasing the king with checks instead of restricting it']),
  c('opposition', 'Opposition and key squares', 'endgames', [700, 1700], ['basic-mates'], ['endgames'], { generator: 'endgame', endgames: ['Opposition'] },
    'In king and pawn endings, the king that does not have to move often wins. Taking the opposition lets your king reach key squares.',
    'Kings facing each other with one square between: the side to move must give way.',
    ['Pushing the pawn before the king reaches the key squares']),
  c('pawn-endgames', 'Pawn endgames', 'endgames', [800, 2000], ['opposition'], ['endgames', 'calculation'], { themes: ['pawnEndgame'] },
    'King activity and pawn races decide pawn endings. Count moves exactly; one tempo is everything.',
    'Count: how many moves for each pawn to promote, and can the king catch it (the square rule)?',
    ['Miscounting a race by one move']),
  c('rook-endgames', 'Rook endgames', 'endgames', [1000, 2300], ['opposition'], ['endgames'], { themes: ['rookEndgame'] },
    'The most common endings. Active rooks, rooks behind passed pawns, and knowing Lucena and Philidor positions win and save points.',
    'Is your rook active, and is it behind the passed pawn?',
    ['Passive rook defence', 'Cutting the king off on the wrong side']),
  c('lucena-philidor', 'Lucena and Philidor', 'endgames', [1300, 2400], ['rook-endgames'], ['endgames'], { generator: 'endgame', endgames: ['Lucena bridge', 'Philidor defense'] },
    'Lucena wins rook and pawn against rook by building a bridge; Philidor draws by keeping the rook on the third rank until the pawn advances.',
    'Attacking: can the king shelter behind a rook bridge? Defending: is my rook on the sixth (third) rank?',
    ['Letting the attacking king reach the sixth rank before the pawn']),
  c('minor-endgames', 'Minor-piece endgames', 'endgames', [1100, 2300], ['pawn-endgames'], ['endgames'], { themes: ['bishopEndgame', 'knightEndgame'] },
    'Bishops love open boards and pawns on both wings; knights love blocked positions and outposts. The wrong-coloured bishop can fail to win.',
    'Which piece is better here, and where are the pawns?',
    ['Putting pawns on the same colour as your bishop']),
  c('promotion-races', 'Passed pawns and promotion', 'endgames', [700, 1900], ['opposition'], ['endgames'], { themes: ['promotion', 'advancedPawn'] },
    'Passed pawns must be pushed, and stopped. A far-advanced pawn can tie down whole armies.',
    'Can anything stop the pawn? If not, push. If yours is threatened, blockade it.',
    ['Promoting into a stalemate or a skewer']),
  c('zugzwang', 'Zugzwang', 'endgames', [1300, 2500], ['opposition'], ['endgames', 'positional'], { themes: ['zugzwang'] },
    'Sometimes every move makes things worse. Putting the opponent to move in such a position wins.',
    'If the opponent could pass, would they be fine? Then find a waiting move.',
    ['Making a committal move when a waiting move wins']),

  c('defensive-moves', 'Finding the defence', 'strategy', [700, 2000], ['hanging-pieces'], ['defense'], { themes: ['defensiveMove', 'equality'] },
    'When the opponent threatens something, the best move is often a quiet defence: guard, block, escape or counter-attack.',
    'Ask first: what does my opponent want to do next?',
    ['Attacking while ignoring the opponent’s threat']),
  c('quiet-moves', 'Quiet moves', 'strategy', [1100, 2300], ['forks'], ['positional', 'calculation'], { themes: ['quietMove'] },
    'A move without check or capture that creates an unstoppable threat or removes a defence.',
    'When forcing moves fail, look for the quiet move that adds a second threat.',
    ['Only looking at checks and captures']),
  c('king-attack', 'Attacking the king', 'strategy', [900, 2200], ['mate-in-two'], ['middlegame', 'checkmates'], { themes: ['kingsideAttack', 'exposedKing', 'attackingF2F7'] },
    'Open lines toward a weakened king, bring more attackers than there are defenders, then break through.',
    'Count attackers and defenders near the king. Weak squares and open files point the way.',
    ['Attacking with too few pieces', 'Opening lines toward your own king']),
  c('queenside-play', 'Queenside play', 'strategy', [1100, 2300], ['king-attack'], ['middlegame', 'positional'], { themes: ['queensideAttack'] },
    'When kings castle on opposite sides, or the centre is closed, play on the wing where you are stronger.',
    'Where are your pieces pointing, and which pawn breaks open lines there?',
    ['Playing on both wings without a plan']),
  c('advanced-pawns', 'Advanced pawns', 'strategy', [1000, 2300], ['promotion-races'], ['positional', 'middlegame'], { themes: ['advancedPawn'] },
    'A pawn deep in enemy territory cramps the opponent and can become decisive. Support it, and use the threat of promotion.',
    'Is there a pawn close to promotion that changes every calculation?',
    ['Forgetting promotion tactics in the middlegame']),
]

export const conceptById = new Map(concepts.map((concept) => [concept.id, concept]))
export const conceptsByStage = (stage: Stage) => concepts.filter((concept) => concept.stage === stage)

/** Prerequisites must exist and the graph must be acyclic and in order; checked by tests and the content validator. */
export function validateConceptGraph() {
  const problems: string[] = []
  const seen = new Set<string>()
  for (const concept of concepts) {
    if (seen.has(concept.id)) problems.push('Duplicate concept ' + concept.id)
    for (const prereq of concept.prereqs) if (!seen.has(prereq)) problems.push(concept.id + ' needs ' + prereq + ' defined earlier')
    seen.add(concept.id)
  }
  return problems
}
