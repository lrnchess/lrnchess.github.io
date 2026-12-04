# Changelog

## Beta 0.1.3 (2026-12-03)

**Meet the pieces**
- New players learn how each piece moves through mini games: a short intro, then two games per piece against black pawns, from the rook to the pawn.
- The second game of each piece adds a guard piece. Nothing marks which squares are guarded: you work it out, and a move onto one is refused with the piece that would capture you named.
- Stars for the fewest moves (worked out by search, not guessed). Your best stars are saved with your preferences and included in backups.
- Moves are written in chess notation as you play, and captured pawns tip over and land in a tray.
- It is the "I'm new to chess" path in the welcome tour, and the Learn stage of "How the pieces move".

**Page transition**
- A new chessboard transition: a fully opaque board lays itself down column by column from left to right, then collapses from right to left like a falling bridge, each square tipping and dropping away to show the new page. It takes about nine tenths of a second.
- The new page is swapped in only while the board fully covers the screen, so nothing flickers. If you click twice quickly, the last click wins. Back and forward stay instant.
- Reduced motion, animations off and performance mode still skip the sweep entirely.

**Sidebar**
- Rank numbers are gone. Each page keeps its chess piece, now set on a small board square: white pieces on dark squares, black pieces on light ones, so Analyze and Library are clearly visible on every theme.
- One size and spacing for every item. The current page gets a gold ring.
- On phones, Home sits in the middle of the tab bar: Play, Train, Home, Learn, Progress.
- On phones, a new More tab at the end of the tab bar opens Review, Analyze, Library and Search, which had no button on phones before.
- On phones, tapping the logo or a tab no longer flashes a highlight or selects its text.

**Game endings**
- Checkmate and stalemate in Play now end with an effect that also teaches. The mating line is drawn, each square the king could flee to is crossed off, and its own pieces that blocked it are boxed. The result card reads like a scoresheet: 1–0, ½–½ or 0–1, the final move, and the pattern's name when it is certain (back-rank or smothered mate).
- Giving checkmate: a gold burst from the mating piece, a wave across the squares, the beaten king tips over, and gold chess pieces rain down.
- Stalemate: calm and silver. The kings bow to each other and a small scale settles level.
- Being checkmated: the room darkens, a dark red bolt strikes your king with soft thunder, cracks spread across the board and slowly fade, and your king tips over. It never uses a white flash.
- All the sounds are made in the browser, so there is nothing to license. The Celebration setting (full, calm or off) and reduced motion are respected: calm shows the marks and the card without movement.
- Fixed: the computer's "thinking" dots no longer keep spinning after the game is over.
- Fixed: on phones, tapping the board no longer flashes a highlight over the whole board.
- Fixed: on phones, swiping on a board you cannot move on (like the famous game on Home) now scrolls the page instead of getting stuck.

**Play**
- On computer screens the board and side panel are now centred on the page, top to bottom as well as side to side.

**Premoves**
- In Play you can move while the computer is thinking. Drag or tap a piece to any square it could reach: both squares turn red and the piece already stands on its new square, even on top of one of your own pieces (useful when you expect it to be captured). When the computer has moved, your premove is played at once if it is legal; if not, it is cancelled and the piece goes back. Click anywhere on the board, right-click or press Escape to cancel. A pawn premoved to the last rank becomes a queen.

**Library**
- A new Popular openings tab: 20 well-known openings in three groups (good first choices for White, answers to 1. e4, answers to 1. d4), each with its moves, a one-line idea and a button to open it in Analyze. The full catalogue is still there under All openings.

**Training**
- Fixed puzzles in daily training, lessons and skill checks: they started one move too late, with the answer already played and the wrong side to move (sometimes a position that was already checkmate). Puzzles now start where they should, with you to move.
- "Mate in N" now gives the real number of moves. Puzzles with a mate in 6 or more were all labelled "mate in 5".
- Puzzles you have already seen in a lesson no longer come back as "fresh" in rated puzzles, and ones you missed in a lesson now come back in Repetition.
- Lessons now practise what their title says. "Opening principles", "Hanging pieces", "Pins" and other lessons that are not about mating no longer show mate puzzles (Lichess tags a puzzle "opening" just because it happens early in a game). The opening lesson also keeps to its intended level (puzzles up to 1500).
- Practice in daily training and in Learn now ends when the counter says it should. Before, a solved puzzle was swapped for a new one before you could press Next, so a session could sit at "2 / 2" forever.
- Puzzle attempts made before this fix are no longer counted in your ratings and statistics, because those puzzles could not measure anything. They stay in your saved history and backups, and Progress says how many were set aside.

**Board**
- Fixed the board colours: a1 is now a dark square and h1 a light one ("light on the right"), as on a real board. Every square was the wrong colour before.
- Knight arrows draw cleanly again: the bent shaft was being filled in as a wide wedge.
- Castling is easier on phones: tap or drag your king onto its own rook to castle, as well as onto the castling square.
- While a piece is picked up, arrows fade so the legal-move dots underneath stay visible.
- Right-clicking a square now colours the whole square red instead of drawing a ring. Right-click it again to clear it.
- Fixed the Progress page after visiting a board: the milestones list could collapse into a narrow strip running underneath the cards below it.
- Fixed other places where a page looked different depending on which pages you had opened before: the search box (Ctrl K) after visiting Analyze, the progress bars on Home and Review, green and red result text on the welcome screens, in Library and in the feedback form, and the choice cards on the welcome screens.

**Learning now counter**
- The number updates every 15 seconds instead of every minute, and people who leave drop off within 45 seconds instead of 2.5 minutes.

**Feedback**
- Reports are sent only by private email (Web3Forms). The "Open as a GitHub issue" option and the screenshot option are removed.
- Clearer states: a spinner while sending, a thank-you only after delivery is confirmed, and a plain message if it fails or you are offline. Your report stays in the form so you can try again.

**Your coach**
- In coach games the coach warns less often and says what is actually wrong, for example "Careful: your opponent can win your queen with Qxd4." Small slips pass, a game that is already won or lost is not nagged, and after a warning it waits a couple of moves before mentioning a smaller mistake. Blunders and moves that allow checkmate are always flagged.
- The expression picker is removed. Your owl still reacts on its own during lessons and games.
- New plumage colours: eleven presets (the original five plus Walnut, Ebony, Claret, Royal, Teal and Lavender), any custom colour, and a reset to Gold. Shading, belly and face colours are worked out automatically, so the owl stays readable in any colour. The eyes stay closed.
- A tidier coach panel: the preview owl stands on a small board, with appearance and teaching style in separate groups.

**Speed on slower devices**
- The gold shimmer on the logo and page titles plays twice and then stops, instead of repainting the text on every frame forever.
- Performance mode now also stops the owl's idle movement, the title shimmer and the other endless loops, and drops the blur behind the navigation bar. With it on, nothing on Home keeps animating.
- New visitors on devices with four processor cores or fewer, or very little memory, start with performance mode on. It can be switched off in Customize. Existing settings are not changed.
- Removed unused code.

Saves from earlier versions load normally. Your progress, ratings, preferences and coach are kept.

## Beta 0.1.2 (2026-12-03)

- The owl coach is back to its original look: eyes peacefully closed. Eye colours, eye tracking and blinking are removed.
- Expressions stay: pleased, proud (stars), thinking (tilt and dots), surprised (raised brows), concerned (tilted brows), plus breathing and hopping, and the expression preview in the coach editor.
- Saves from 0.1.1 that include an eye colour load normally; the unused setting is simply dropped. Everything else about your coach is kept.

## Beta 0.1.1 (2026-12-03)

**Faster customization**
- The custom background colour picker is smooth again. While you drag, only the page background is repainted (about 1.5 ms a step, down from 12–15 ms), and your choice is saved once you pause or close the picker instead of on every step.
- Volume sliders and the "in your own words" goal box no longer re-render the whole site on every movement or keystroke.
- Changing one look setting no longer rewrites all the others.

**Your coach**
- An expression preview in the coach editor. (0.1.1 also added eye colours and blinking; 0.1.2 removed them.)

**More backgrounds**
- Three new backdrops: Bishop's diagonals, Quiet squares and Score sheet. All are static and faint, so they cost nothing once drawn.
- Backdrops are now picked from miniature previews.
- Seven more background colours, all deep or softened tones (no bright ones): Graphite, Espresso, Plum, Slate, Deep teal, Olive and Parchment.

**Other**
- Bug reports from Settings show the real version and only the browser name, not the full browser string.

Your saved progress, ratings, preferences and coach are unchanged by this update.

## Beta 0.1 (2026-12-03)

First public beta.
