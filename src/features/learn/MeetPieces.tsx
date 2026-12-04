import { useEffect, useRef, useState } from 'react'
import { playSound } from '../../chess/sound.ts'
import { boardTheme, pieceSrc } from '../../chess/themes.ts'
import { setPrefs, usePrefs } from '../../data/store.ts'
import { decorativeMotion } from '../../ui/motion.ts'
import { fewest, fr, fresh, guarded, guardedBy, introSquare, levels, moves, occupied, pieceName, pieces, play, sq, stars, won } from './pieceGames.ts'
import type { PieceId, State } from './pieceGames.ts'
import './meet-pieces.css'

type Mode = 'intro' | 0 | 1
const letter = (t: string) => t === 'p' ? '' : t.toUpperCase()
const pos = (square: string) => { const [f, r] = fr(square); return `translate(${f * 100}%, ${(7 - r) * 100}%)` }

/**
 * Meet the pieces: for each piece, see how it moves, then two mini games: capture every pawn, then capture without
 * stepping onto a square an enemy piece guards (the player has to work those out; nothing marks them). Stars compare
 * the player's moves with the fewest possible, found by search. Nothing here touches a rating.
 */
export default function MeetPieces({ onDone, doneLabel = 'Finish' }: { onDone?: () => void; doneLabel?: string }) {
  const prefs = usePrefs()
  const { look } = prefs
  const theme = boardTheme(look.board)
  const motion = decorativeMotion(look.animation) && !look.performance
  const record = prefs.pieceGames
  const firstOpen = pieces.find((p) => !record[p.id + '1']) ?? pieces[0]
  const [piece, setPiece] = useState<PieceId>(firstOpen.id)
  const [mode, setMode] = useState<Mode>('intro')
  const [state, setState] = useState<State>(() => introState(firstOpen.id))
  const [count, setCount] = useState(0)
  const [last, setLast] = useState<[string, string] | null>(null)
  const [sheet, setSheet] = useState<string[]>([])
  const [captured, setCaptured] = useState<string[]>([])
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null)
  const [result, setResult] = useState<{ stars: number; best: number } | null>(null)
  const [fallen, setFallen] = useState<{ id: number; img: string; at: string }[]>([])
  const [hit, setHit] = useState<{ square: string; id: number } | null>(null)
  const [landed, setLanded] = useState(0)
  const ids = useRef(0)
  const info = pieces.find((p) => p.id === piece)!
  const level = mode === 'intro' ? null : levels[piece][mode]

  function introState(id: PieceId): State { return { w: introSquare[id], t: new Set(), g: null, type: id, queen: false } }
  function start(id: PieceId, next: Mode) {
    setPiece(id); setMode(next); setCount(0); setLast(null); setSheet([]); setCaptured([]); setMessage(null); setResult(null); setFallen([]); setHit(null)
    setState(next === 'intro' ? introState(id) : fresh(levels[id][next], id))
  }
  useEffect(() => { if (!fallen.length) return; const t = window.setTimeout(() => setFallen([]), 700); return () => window.clearTimeout(t) }, [fallen])

  function moveTo(to: string) {
    if (result || !moves(state).includes(to)) return
    if (mode !== 'intro' && guarded(state, mode).has(to)) {
      setHit({ square: to, id: ++ids.current })
      setMessage({ text: `The ${guardedBy(state, to)} would take your ${pieceName[piece]} on ${to}. Pick a safe square.`, good: false })
      playSound('retry', prefs.sound)
      return
    }
    const took = state.t.has(to) || state.g?.sq === to
    const from = state.w, mover = state.queen ? 'q' : state.type
    const next = play(state, to)
    if (took) {
      const img = state.g?.sq === to ? 'b' + state.g.type.toUpperCase() : 'bP'
      setCaptured((list) => [...list, img])
      setFallen((list) => [...list, { id: ++ids.current, img, at: to }])
    }
    const promoted = next.queen && !state.queen
    playSound(promoted ? 'promotion' : took ? 'capture' : 'move', prefs.sound)
    setSheet((list) => [...list, (mover === 'p' && took ? from[0] : letter(mover)) + (took ? 'x' : '') + to + (promoted ? '=Q' : '')])
    setState(next); setLast([from, to]); setLanded((n) => n + 1)
    const moved = count + 1
    setCount(moved)
    if (mode === 'intro') { setMessage({ text: moved >= 3 ? 'You have got it. Ready to play?' : `Nice. ${3 - moved} more to try.`, good: true }); return }
    if (won(next, level!)) {
      const best = fewest(level!, mode, piece) ?? moved, earned = stars(moved, best), key = piece + mode
      setResult({ stars: earned, best })
      playSound('complete', prefs.sound)
      if (earned > (record[key] ?? 0)) setPrefs((p) => ({ ...p, pieceGames: { ...p.pieceGames, [key]: earned } }))
      return
    }
    setMessage(took ? { text: next.t.size ? `Captured. ${next.t.size} to go.` : 'All captured. Now reach the far side.', good: true } : null)
  }

  const legal = new Set(result ? [] : moves(state))
  const occ = occupied(state)
  const index = pieces.indexOf(info), nextPiece = pieces[index + 1]
  const allDone = pieces.every((p) => record[p.id + '0'] && record[p.id + '1'])
  const rows: string[][] = []
  for (let i = 0; i < sheet.length; i += 2) rows.push(sheet.slice(i, i + 2))
  const notes = <>
    <ol className="mp-sheet" aria-label="Your moves">{rows.map((row, i) => <li key={i}><span className="n">{i + 1}.</span><span>{row[0]}</span><span>{row[1] ?? ''}</span></li>)}</ol>
    {mode !== 'intro' && <div className="mp-tray"><span>Captured</span>{captured.map((img, i) => <img key={i} src={pieceSrc(look.pieces, img)} alt={pieceName[img[1].toLowerCase() as PieceId]} />)}</div>}
  </>
  const steps = <div className="mp-steps" aria-hidden="true"><i className="on" /><i className={mode !== 'intro' ? 'on' : ''} /><i className={mode === 1 ? 'on' : ''} /></div>

  return <div className={'meet-pieces' + (motion ? '' : ' still')}>
    <ol className="mp-trail" aria-label="Pieces">
      {pieces.map((p) => {
        const got = (record[p.id + '0'] ?? 0) + (record[p.id + '1'] ?? 0)
        return <li key={p.id}><button className={'mp-stop' + (p.id === piece ? ' on' : '') + (record[p.id + '1'] ? ' done' : '')} aria-current={p.id === piece ? 'step' : undefined}
          aria-label={p.name + ', ' + got + ' of 6 stars'} onClick={() => start(p.id, 'intro')}>
          <span className="coin"><img src={pieceSrc(look.pieces, 'w' + p.id.toUpperCase())} alt="" /></span>{p.name}
          <span className="stars" aria-hidden="true">{'★'.repeat(got)}<s>{'★'.repeat(6 - got)}</s></span>
        </button></li>
      })}
    </ol>
    <div className="mp-stage">
      <div className="mp-frame"><div className="mp-board" style={{ ['--light' as string]: theme.light, ['--dark' as string]: theme.dark }}>
        <div className="mp-cells" role="grid" aria-label="Chessboard">
          {Array.from({ length: 64 }, (_, i) => {
            const r = 7 - Math.floor(i / 8), f = i % 8, s = sq(f, r), can = legal.has(s)
            const cls = 'mp-cell ' + ((f + r) % 2 ? 'l' : 'd') + (can ? ' can' : '') + (level?.promote && r === 7 ? ' goal' : '') + (last?.includes(s) ? ' last' : '')
            return <button key={s} type="button" role="gridcell" className={cls} tabIndex={can ? 0 : -1} onClick={() => moveTo(s)}
              aria-label={s + (s === state.w ? ', your ' + pieceName[state.queen ? 'q' : piece] : occ.has(s) ? ', black piece' : '') + (can ? ', you can move here' : '')}>
              {f === 0 && <span className="coord rank">{r + 1}</span>}{r === 0 && <span className="coord file">{'abcdefgh'[f]}</span>}
              {can && <span className={occ.has(s) ? 'ring' : 'dot'} />}
              {hit?.square === s && <span key={hit.id} className="flash" />}
            </button>
          })}
        </div>
        <div className="mp-pieces" aria-hidden="true">
          {fallen.map((p) => <div key={p.id} className="mp-pc gone" style={{ transform: pos(p.at) }}><img src={pieceSrc(look.pieces, p.img)} alt="" /></div>)}
          {[...state.t].map((t) => <div key={'t' + t} className={'mp-pc' + (mode !== 'intro' ? ' target' : '')} style={{ transform: pos(t) }}><img src={pieceSrc(look.pieces, 'bP')} alt="" /></div>)}
          {state.g && <div key="g" className="mp-pc" style={{ transform: pos(state.g.sq) }}><img src={pieceSrc(look.pieces, 'b' + state.g.type.toUpperCase())} alt="" /></div>}
          <div key={piece + String(mode)} className="mp-pc me" style={{ transform: pos(state.w) }}>
            <img key={landed} className={landed ? 'land' : ''} src={pieceSrc(look.pieces, 'w' + (state.queen ? 'Q' : piece.toUpperCase()))} alt="" />
          </div>
        </div>
      </div></div>
      <div className="mp-card panel" aria-live="polite">
        {mode === 'intro' ? <>
          <span className="mp-kicker">Step 1 of 3 · meet the {pieceName[piece]}</span>{steps}
          <h2>How the {pieceName[piece]} moves</h2>
          <div className="mp-rule"><img src={pieceSrc(look.pieces, 'w' + piece.toUpperCase())} alt="" /><span>{info.how}</span></div>
          <p className="muted">{info.tip}</p>
          <p className="muted">Tap any dot to move it there. Try three moves.</p>
          {notes}
          {message && <p className={message.good ? 'good-text' : 'bad-text'}>{message.text}</p>}
          <div className="row"><button className={'btn' + (count >= 3 ? ' primary' : '')} onClick={() => start(piece, 0)}>Play mini game 1</button></div>
        </> : result ? <>
          <span className="mp-kicker">{info.name} · mini game {mode + 1} of 2</span>{steps}
          <div className="mp-win">
            <div className="big" role="img" aria-label={result.stars + ' of 3 stars'}>{[0, 1, 2].map((i) => <span key={i} className={i < result.stars ? '' : 'off'}>★</span>)}</div>
            <h2>{result.stars === 3 ? 'Perfect!' : result.stars === 2 ? 'Well done!' : 'Cleared!'}</h2>
            <p className="muted">You used {count} move{count === 1 ? '' : 's'}. The fewest possible is {result.best}.{result.stars < 3 ? ' Try again for three stars?' : ''}</p>
          </div>
          {notes}
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn" onClick={() => start(piece, mode)}>Play again</button>
            {mode === 0 ? <button className="btn primary" onClick={() => start(piece, 1)}>Mini game 2</button>
              : nextPiece ? <button className="btn primary" onClick={() => start(nextPiece.id, 'intro')}>Meet the {pieceName[nextPiece.id]}</button>
              : onDone && <button className="btn primary" onClick={onDone}>{doneLabel}</button>}
          </div>
        </> : <>
          <span className="mp-kicker">Step {mode + 2} of 3 · {info.name} mini game {mode + 1}</span>{steps}
          <h2>{level!.promote ? 'Capture, then promote' : mode ? 'Capture safely' : 'Capture them all'}</h2>
          <p className="muted">{level!.promote
            ? 'Capture the black pawns, then reach the far side to become a queen. A pawn straight ahead blocks you: pawns only capture diagonally.' + (mode ? ' Careful: black pawns guard the two squares diagonally in front of them.' : '')
            : mode ? `Capture every pawn without stepping onto a square the ${pieceName[levels[piece][1].g!.type]} or a black pawn guards. Black pawns guard the two squares diagonally in front of them. Work out which squares are safe before you move.`
            : 'Capture every black pawn in as few moves as you can. In chess notation an x means a capture: Rxe5 is "rook takes on e5".'}</p>
          <div className="mp-meter"><div><b>{count}</b><span>moves</span></div><div><b>{state.t.size}</b><span>pawns left</span></div></div>
          {notes}
          {message && <p className={message.good ? 'good-text' : 'bad-text'}>{message.text}</p>}
          <div className="row"><button className="btn" onClick={() => start(piece, mode)}>Start again</button></div>
        </>}
        {allDone && onDone && !result && <p className="good-text">All six pieces met. <button className="btn small" onClick={onDone}>{doneLabel}</button></p>}
      </div>
    </div>
  </div>
}
