import type { Opening } from '../data/content.ts'

/**
 * A hand-picked list of openings most players meet early on, grouped by who chooses them. Names, ECO codes and moves
 * match the Lichess chess-openings catalogue exactly (tests/popularOpenings.test.ts checks this); the one-line notes are ours.
 */
export const popularOpenings: { group: string; openings: (Omit<Opening, 'id'> & { about: string })[] }[] = [
  { group: 'Good first choices for White', openings: [
    { eco: 'C50', name: 'Italian Game', pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4', about: 'Quick development, the bishop aims at the weak f7 square. A great first opening.' },
    { eco: 'C60', name: 'Ruy Lopez', pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5', about: 'Pressure on the knight that defends e5. A classic played at every level.' },
    { eco: 'C44', name: 'Scotch Game', pgn: '1. e4 e5 2. Nf3 Nc6 3. d4', about: 'White opens the centre at once for open, active play.' },
    { eco: 'C25', name: 'Vienna Game', pgn: '1. e4 e5 2. Nc3', about: 'A flexible knight move that can lead to sharp attacks on the kingside.' },
    { eco: 'C30', name: 'King\'s Gambit', pgn: '1. e4 e5 2. f4', about: 'White offers a pawn for fast development and an attack. Sharp and old-fashioned fun.' },
    { eco: 'D02', name: 'Queen\'s Pawn Game: London System', pgn: '1. d4 d5 2. Nf3 Nf6 3. Bf4', about: 'The same solid setup against almost anything, so there is little to memorise.' },
    { eco: 'D06', name: 'Queen\'s Gambit', pgn: '1. d4 d5 2. c4', about: 'White offers the c-pawn to pull Black\'s pawn away from the centre.' },
    { eco: 'A10', name: 'English Opening', pgn: '1. c4', about: 'Controls d5 from the side. Quieter, positional play.' },
  ] },
  { group: 'Answers to 1. e4', openings: [
    { eco: 'B20', name: 'Sicilian Defense', pgn: '1. e4 c5', about: 'The most fighting reply: Black unbalances the game from move one.' },
    { eco: 'C00', name: 'French Defense', pgn: '1. e4 e6', about: 'Solid: Black prepares ...d5 and fights back against the centre later.' },
    { eco: 'B10', name: 'Caro-Kann Defense', pgn: '1. e4 c6', about: 'Like the French, but the light-squared bishop stays free. Very sound.' },
    { eco: 'B01', name: 'Scandinavian Defense', pgn: '1. e4 d5', about: 'Black challenges e4 at once. Simple ideas, easy to learn.' },
    { eco: 'C42', name: 'Petrov\'s Defense', pgn: '1. e4 e5 2. Nf3 Nf6', about: 'Black counterattacks e4 instead of defending e5. Known as a safe, drawish choice.' },
    { eco: 'B00', name: 'Pirc Defense', pgn: '1. e4 d6', about: 'Black lets White take the centre, then strikes at it from the sides.' },
  ] },
  { group: 'Answers to 1. d4', openings: [
    { eco: 'D30', name: 'Queen\'s Gambit Declined', pgn: '1. d4 d5 2. c4 e6', about: 'Black keeps a firm pawn on d5. One of the most trusted defences.' },
    { eco: 'D20', name: 'Queen\'s Gambit Accepted', pgn: '1. d4 d5 2. c4 dxc4', about: 'Black takes the pawn, then usually gives it back for free development.' },
    { eco: 'D10', name: 'Slav Defense', pgn: '1. d4 d5 2. c4 c6', about: 'Supports d5 with a pawn and keeps the light-squared bishop free.' },
    { eco: 'E61', name: 'King\'s Indian Defense', pgn: '1. d4 Nf6 2. c4 g6 3. Nc3', about: 'Black castles quickly and attacks the centre later. Rich and aggressive.' },
    { eco: 'E20', name: 'Nimzo-Indian Defense', pgn: '1. d4 Nf6 2. c4 e6 3. Nc3 Bb4', about: 'The bishop pins the knight to control e4. Flexible and respected.' },
    { eco: 'A80', name: 'Dutch Defense', pgn: '1. d4 f5', about: 'Black grabs e4 with a pawn and often attacks on the kingside.' },
  ] },
]
