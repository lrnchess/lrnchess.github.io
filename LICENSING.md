# Licensing

lrnchess is free and has no ads, accounts or paid features. Every third-party asset is listed here with its licence. The full notices ship with the site and are linked from Settings → About.

| Asset | Source | Licence | Where |
| --- | --- | --- | --- |
| Stockfish 19.0.1 (lite, single-threaded WASM) | stockfish.js npm package | GPLv3; source and licence linked | `public/stockfish/NOTICE.txt`, `COPYING.txt` |
| Puzzles (6,347), opening catalogue (3,865), book moves | Lichess puzzle and chess-openings databases | CC0 | `public/data/NOTICE.txt` |
| Endgame positions (10) | Results recorded from the Lichess Syzygy tablebase API | CC0 data | `public/data/NOTICE.txt` |
| Classic pieces (default set) | react-chessboard's built-in pieces, based on Cburnett's set | MIT (react-chessboard); Cburnett set is GPLv2+/BSD/GFDL, used under GPLv3 alongside Stockfish | `src/chess/classicPieces.ts`, `public/THIRD_PARTY_NOTICES.txt` |
| Optional piece sets (8) | Lichess `public/piece` | GPLv2+, Apache 2.0, MIT, CC BY 4.0, CC0 per set | `public/pieces/NOTICE.txt` |
| Classic wood sounds | Chess_foley by Amatsuuu (freesound) | CC0 | `public/audio/NOTICE.txt` |
| Other sound packs | Synthesised by `scripts/build-chess-audio.mjs` | Original | `public/audio/NOTICE.txt` |
| Brilliant thunder and Great chime | Synthesised live in the browser by `src/chess/thunder.ts` | Original | `src/chess/thunder.ts` |
| Outfit font | Outfit project | SIL OFL 1.1 | `public/fonts/OFL.txt` |
| chess.js, React | npm | BSD-2-Clause, MIT | `public/THIRD_PARTY_NOTICES.txt` (generated at build) |
| Owl coach, icons, backgrounds, board textures | Drawn in code for lrnchess | Original | `src/ui/Owl.tsx`, `src/ui/icons.tsx`, `src/chess/boardTexture.ts` |

Not used: Lichess sound packs (AGPL or non-commercial). Display type uses the system's Palatino-style serif, so no extra web font is shipped.
