import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { usePrefs } from '../data/store.ts'
import { arrowPath } from './arrows.ts'
import { boardTexture } from './boardTexture.ts'
import type { Material } from './boardTexture.ts'
import { castleOntoRook, isLightSquare, premoveReach } from './rules.ts'
import { boardTheme, pieceSrc } from './themes.ts'
import './board.css'

export type Promotion = 'q' | 'r' | 'b' | 'n'
export interface BoardMove { from: Square; to: Square; promotion?: Promotion }
export type ArrowColor = 'gold' | 'green' | 'blue' | 'red'
export interface Arrow { from: Square; to: Square; color?: ArrowColor }
export interface Mark { square: Square; kind: 'good' | 'bad' | 'hint' | 'focus' | 'target' }

interface Props {
  fen: string
  orientation?: 'w' | 'b'
  /** Which side the player may move. */
  movable?: 'w' | 'b' | 'both' | false
  onMove?: (move: BoardMove) => void
  lastMove?: [string, string] | null
  arrows?: Arrow[]
  marks?: Mark[]
  label: string
  hidePieces?: boolean
  coordinates?: boolean
  /** Square clicks for exercises that are not moves (coordinate trainer, "click the threatened piece"). */
  onSquareClick?: (square: Square) => void
  /** Extra class for the piece on a square (the end-of-game effect tips a king over). */
  pieceClass?: Partial<Record<Square, string>>
  /** A move queued during the opponent's turn: drawn in red with the piece already on its target square. */
  premove?: BoardMove | null
  /** Lets the player queue (or with null, cancel) a premove while it is not their turn. */
  onPremove?: (move: BoardMove | null) => void
  children?: ReactNode
}

const files = 'abcdefgh'
const names: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const sq = (file: number, rank: number) => (files[file] + rank) as Square
interface Piece { id: string; type: string; color: 'w' | 'b'; square: Square }

function parse(fen: string) {
  const pieces: Omit<Piece, 'id'>[] = []
  fen.split(' ')[0].split('/').forEach((row, index) => {
    let file = 0
    for (const char of row) {
      if (/\d/.test(char)) { file += Number(char); continue }
      pieces.push({ type: char.toLowerCase(), color: char === char.toUpperCase() ? 'w' : 'b', square: sq(file, 8 - index) })
      file += 1
    }
  })
  return pieces
}

const distance = (a: Square, b: Square) => Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) + Math.abs(Number(a[1]) - Number(b[1]))
let nextPieceId = 0
/** Keeps a stable id for each piece between positions so moves animate instead of popping. */
function track(previous: Piece[], next: Omit<Piece, 'id'>[]): Piece[] {
  const pool = [...previous]
  const result: (Piece | null)[] = next.map((piece) => {
    const index = pool.findIndex((old) => old.square === piece.square && old.type === piece.type && old.color === piece.color)
    return index >= 0 ? { ...piece, id: pool.splice(index, 1)[0].id } : null
  })
  return next.map((piece, i) => {
    if (result[i]) return result[i]!
    const candidates = pool.filter((old) => old.color === piece.color && (old.type === piece.type || (old.type === 'p' && /[18]/.test(piece.square[1]))))
    const nearest = candidates.sort((a, b) => distance(a.square, piece.square) - distance(b.square, piece.square))[0]
    if (nearest) { pool.splice(pool.indexOf(nearest), 1); return { ...piece, id: nearest.id } }
    return { ...piece, id: 'p' + nextPieceId++ }
  })
}

function load(fen: string) {
  try { return new Chess(fen) } catch { try { return new Chess(fen, { skipValidation: true }) } catch { return null } }
}

export const Board = memo(function Board(props: Props) {
  const { fen, orientation = 'w', movable = false, onMove, lastMove, arrows = [], marks = [], label, hidePieces, onSquareClick, pieceClass, premove, onPremove, children } = props
  const { look } = usePrefs()
  const theme = boardTheme(look.board)
  const coordinates = props.coordinates ?? look.coordinates
  const game = useMemo(() => load(fen), [fen])
  const svg = useRef<SVGSVGElement>(null)
  const pieces = useRef<Piece[]>([])
  const dropped = useRef<string | null>(null)
  const [selected, setSelected] = useState<Square | null>(null)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [pending, setPending] = useState<BoardMove | null>(null)
  const [drawn, setDrawn] = useState<{ arrows: Arrow[]; circles: Square[] }>({ arrows: [], circles: [] })
  const [cursor, setCursor] = useState<Square | null>(null)
  const [announce, setAnnounce] = useState('')
  const [texture, setTexture] = useState<string>()
  const press = useRef<{ square: Square; button: number; x: number; y: number; pointer: number; dragging: boolean; wasSelected: boolean } | null>(null)

  const tracked = useMemo(() => (pieces.current = track(pieces.current, parse(fen))), [fen])
  useEffect(() => { setSelected(null); setPending(null); setDrawn({ arrows: [], circles: [] }) }, [fen])
  useEffect(() => { const id = requestAnimationFrame(() => { dropped.current = null }); return () => cancelAnimationFrame(id) }, [fen])
  useEffect(() => {
    let live = true
    if (look.material !== 'flat') boardTexture(look.material as Material).then((url) => live && setTexture(url)).catch(() => setTexture(undefined))
    else setTexture(undefined)
    return () => { live = false }
  }, [look.material])

  const xy = (square: Square) => {
    const file = square.charCodeAt(0) - 97, rank = Number(square[1])
    return orientation === 'w' ? [file * 100, (8 - rank) * 100] : [(7 - file) * 100, (rank - 1) * 100]
  }
  const toSquare = (clientX: number, clientY: number): Square | null => {
    const rect = svg.current?.getBoundingClientRect()
    if (!rect) return null
    const col = Math.floor((clientX - rect.left) / rect.width * 8), row = Math.floor((clientY - rect.top) / rect.height * 8)
    if (col < 0 || col > 7 || row < 0 || row > 7) return null
    return orientation === 'w' ? sq(col, 8 - row) : sq(7 - col, row + 1)
  }
  const canMove = (color: 'w' | 'b') => Boolean(game && onMove && movable && (movable === 'both' || movable === color) && game.turn() === color)
  const canPremove = (color: 'w' | 'b') => Boolean(game && onPremove && movable === color && game.turn() !== color)
  const legal = useMemo(() => selected && game ? game.moves({ square: selected, verbose: true }) : [], [game, selected])
  const pieceAt = (square: Square) => tracked.find((piece) => piece.square === square)
  // With a premove queued, its piece is drawn on the target square, covering whatever stands there.
  const shown = premove ? tracked.filter((piece) => piece.square !== premove.to || piece.square === premove.from)
    .map((piece) => piece.square === premove.from ? { ...piece, square: premove.to } : piece) : tracked

  function attempt(from: Square, to: Square) {
    const mover = pieceAt(from)
    if (mover && canPremove(mover.color)) {
      if (!premoveReach(mover.type, mover.color, from, to)) return false
      setSelected(null)
      const promotion = mover.type === 'p' && /[18]/.test(to[1]) ? 'q' : undefined
      setAnnounce('Premove ' + names[mover.type] + ' ' + from + ' to ' + to + ', played after your opponent moves if it is legal')
      onPremove?.({ from, to, promotion })
      return true
    }
    const castle = castleOntoRook(legal, from, to)
    const options = castle ? [castle] : legal.filter((move) => move.from === from && move.to === to)
    if (!options.length) return false
    to = options[0].to
    if (options.length > 1 && options[0].promotion) { setPending({ from, to }); return true }
    finish({ from, to, promotion: options[0].promotion as Promotion | undefined })
    return true
  }
  function finish(move: BoardMove) {
    setSelected(null); setPending(null)
    const piece = pieceAt(move.from)
    setAnnounce((piece ? names[piece.type] + ' ' : '') + move.from + ' to ' + move.to + (move.promotion ? ', promotes to ' + names[move.promotion] : ''))
    onMove?.(move)
  }
  function select(square: Square) {
    const piece = pieceAt(square)
    if (piece && (canMove(piece.color) || canPremove(piece.color))) {
      setSelected(square)
      const count = game?.moves({ square }).length ?? 0
      setAnnounce(names[piece.type] + ' on ' + square + ' selected, ' + count + ' legal move' + (count === 1 ? '' : 's'))
      return true
    }
    return false
  }
  function activate(square: Square) {
    onSquareClick?.(square)
    if (selected && selected !== square && attempt(selected, square)) return
    if (selected === square) { setSelected(null); return }
    if (!select(square)) setSelected(null)
  }

  function onPointerDown(event: React.PointerEvent) {
    const square = toSquare(event.clientX, event.clientY)
    if (!square) return
    if (premove && event.button !== 1) onPremove?.(null)
    if (event.button === 2) { press.current = { square, button: 2, x: event.clientX, y: event.clientY, pointer: event.pointerId, dragging: false, wasSelected: false }; return }
    if (event.button !== 0) return
    if (drawn.arrows.length || drawn.circles.length) setDrawn({ arrows: [], circles: [] })
    setCursor(null)
    const wasSelected = selected === square
    if (selected && selected !== square && attempt(selected, square)) return
    onSquareClick?.(square)
    if (!select(square)) { setSelected(null); return }
    press.current = { square, button: 0, x: event.clientX, y: event.clientY, pointer: event.pointerId, dragging: false, wasSelected }
    svg.current?.setPointerCapture(event.pointerId)
  }
  function onPointerMove(event: React.PointerEvent) {
    const current = press.current
    if (!current || current.button !== 0 || current.pointer !== event.pointerId) return
    if (!current.dragging && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 5) return
    current.dragging = true
    const rect = svg.current!.getBoundingClientRect()
    const piece = pieceAt(current.square)
    if (piece) setDrag({ id: piece.id, x: (event.clientX - rect.left) / rect.width * 800, y: (event.clientY - rect.top) / rect.height * 800 })
  }
  function onPointerUp(event: React.PointerEvent) {
    const current = press.current
    press.current = null
    if (!current) return
    const square = toSquare(event.clientX, event.clientY)
    if (current.button === 2) {
      if (!square) return
      const color: ArrowColor = event.shiftKey ? 'green' : event.altKey ? 'red' : event.ctrlKey || event.metaKey ? 'blue' : 'gold'
      setDrawn((state) => square === current.square
        ? { ...state, circles: state.circles.includes(square) ? state.circles.filter((item) => item !== square) : [...state.circles, square] }
        : { ...state, arrows: state.arrows.some((a) => a.from === current.square && a.to === square)
          ? state.arrows.filter((a) => !(a.from === current.square && a.to === square)) : [...state.arrows, { from: current.square, to: square, color }] })
      return
    }
    const wasDragging = current.dragging
    const dragId = drag?.id
    setDrag(null)
    if (wasDragging && square && square !== current.square) {
      dropped.current = dragId ?? null
      if (!attempt(current.square, square)) setSelected(null)
    } else if (!wasDragging && current.wasSelected) setSelected(null)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const start = cursor ?? selected ?? (orientation === 'w' ? 'e2' : 'e7')
    const flip = orientation === 'w' ? 1 : -1
    const step: Record<string, [number, number]> = { ArrowUp: [0, flip], ArrowDown: [0, -flip], ArrowLeft: [-flip, 0], ArrowRight: [flip, 0] }
    if (step[event.key]) {
      event.preventDefault()
      const file = Math.min(7, Math.max(0, start.charCodeAt(0) - 97 + step[event.key][0])), rank = Math.min(8, Math.max(1, Number(start[1]) + step[event.key][1]))
      const next = sq(file, rank)
      setCursor(next)
      const piece = pieceAt(next)
      setAnnounce(next + (piece ? ', ' + (piece.color === 'w' ? 'white ' : 'black ') + names[piece.type] : ', empty'))
    } else if ((event.key === 'Enter' || event.key === ' ') && (cursor || selected)) {
      event.preventDefault()
      activate(cursor ?? selected!)
    } else if (event.key === 'Escape') { setSelected(null); setPending(null); if (premove) onPremove?.(null) }
  }

  const check = game?.inCheck() ? tracked.find((piece) => piece.type === 'k' && piece.color === game.turn())?.square : undefined
  const allArrows = [...arrows, ...drawn.arrows]
  const animate = look.animation !== 'off'
  const colorblind = look.colorblind
  return <div className={'board' + (colorblind ? ' colorblind' : '') + (selected ? ' selecting' : '') + (movable || onSquareClick ? '' : ' still')} style={{ ['--light' as string]: theme.light, ['--dark' as string]: theme.dark }}>
    <svg ref={svg} viewBox="0 0 800 800" role="application" aria-roledescription="chessboard" aria-label={label + '. Use arrow keys to move between squares and Enter to select or move.'}
      tabIndex={0} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { press.current = null; setDrag(null) }}
      onContextMenu={(event) => event.preventDefault()} onKeyDown={onKeyDown} onBlur={() => setCursor(null)}>
      {Array.from({ length: 64 }, (_, index) => {
        const file = index % 8, rank = 8 - Math.floor(index / 8)
        const square = sq(file, rank)
        const [x, y] = xy(square)
        const light = isLightSquare(square)
        return <rect key={square} x={x} y={y} width="100" height="100" className="sq" fill={light ? 'var(--light)' : 'var(--dark)'} />
      })}
      {texture ? <image className="board-grain" href={texture} x="0" y="0" width="800" height="800" preserveAspectRatio="none" /> : null}
      {coordinates && Array.from({ length: 8 }, (_, i) => {
        const fileSquare = orientation === 'w' ? sq(i, 1) : sq(7 - i, 8)
        const rankSquare = orientation === 'w' ? sq(0, 8 - i) : sq(7, i + 1)
        const [fx, fy] = xy(fileSquare), [rx, ry] = xy(rankSquare)
        const fileLight = isLightSquare(fileSquare), rankLight = isLightSquare(rankSquare)
        return <g key={i} className="coord" aria-hidden="true">
          <text x={fx + 92} y={fy + 93} textAnchor="end" fill={fileLight ? 'var(--dark)' : 'var(--light)'}>{fileSquare[0]}</text>
          <text x={rx + 7} y={ry + 22} fill={rankLight ? 'var(--dark)' : 'var(--light)'}>{rankSquare[1]}</text>
        </g>
      })}
      {lastMove && lastMove.map((square) => { const [x, y] = xy(square as Square); return <rect key={'l' + square} className="hl last" x={x} y={y} width="100" height="100" /> })}
      {premove && [premove.from, premove.to].map((square) => { const [x, y] = xy(square); return <rect key={'p' + square} className="hl premove" x={x} y={y} width="100" height="100" /> })}
      {selected && (() => { const [x, y] = xy(selected); return <rect className="hl selected" x={x} y={y} width="100" height="100" /> })()}
      {check && (() => { const [x, y] = xy(check); return <circle className="hl check" cx={x + 50} cy={y + 50} r="56" /> })()}
      {marks.map((mark) => { const [x, y] = xy(mark.square); return <g key={'m' + mark.square + mark.kind} className={'mark ' + mark.kind}>
        <rect x={x + 3} y={y + 3} width="94" height="94" rx="6" />
        {colorblind && (mark.kind === 'good' || mark.kind === 'bad') && <text x={x + 86} y={y + 22} textAnchor="end">{mark.kind === 'good' ? '✓' : '✗'}</text>}
      </g> })}
      {look.legalDots && legal.map((move) => {
        const [x, y] = xy(move.to)
        return move.captured || move.flags.includes('e') ? <circle key={'d' + move.to + (move.promotion ?? '')} className="target capture" cx={x + 50} cy={y + 50} r="44" />
          : <circle key={'d' + move.to + (move.promotion ?? '')} className="target" cx={x + 50} cy={y + 50} r="15" />
      })}
      {drawn.circles.map((square) => { const [x, y] = xy(square); return <rect key={'c' + square} className="drawn-square" x={x} y={y} width="100" height="100" /> })}
      {!hidePieces && <g className={'pieces' + (animate ? ' animate' : '')}>
        {shown.map((piece) => {
          if (drag?.id === piece.id) return null
          const [x, y] = xy(piece.square)
          // The piece that just arrived gets a short lift-and-settle; its key changes per move so the animation replays.
          const landed = animate && lastMove?.[1] === piece.square && dropped.current !== piece.id
          return <g key={piece.id} className="piece" style={{ transform: 'translate(' + x + 'px,' + y + 'px)', transition: dropped.current === piece.id ? 'none' : undefined }}>
            <g key={landed ? lastMove!.join('') : 'still'} className={(landed ? 'lift landed' : 'lift') + (pieceClass?.[piece.square] ? ' ' + pieceClass[piece.square] : '')}>
              <image href={pieceSrc(look.pieces, piece.color + piece.type.toUpperCase())} width="100" height="100" />
            </g>
          </g>
        })}
      </g>}
      {cursor && (() => { const [x, y] = xy(cursor); return <rect className="cursor" x={x + 3} y={y + 3} width="94" height="94" rx="4" /> })()}
      <g className="arrows">{allArrows.map((arrow, index) => <ArrowShape key={index + arrow.from + arrow.to} arrow={arrow} xy={xy} />)}</g>
      {drag && (() => { const piece = tracked.find((item) => item.id === drag.id); return piece ? <image className="dragging" href={pieceSrc(look.pieces, piece.color + piece.type.toUpperCase())} x={drag.x - 55} y={drag.y - 60} width="110" height="110" /> : null })()}
    </svg>
    {pending && <div className="promotion" role="dialog" aria-label="Choose a promotion piece"
      style={{ left: xy(pending.to)[0] / 8 + '%', top: (xy(pending.to)[1] < 400 ? xy(pending.to)[1] : xy(pending.to)[1] - 300) / 8 + '%', flexDirection: xy(pending.to)[1] < 400 ? 'column' : 'column-reverse' }}>
      {(['q', 'r', 'b', 'n'] as Promotion[]).map((type) => <button key={type} autoFocus={type === 'q'} aria-label={'Promote to ' + names[type]} onClick={() => finish({ ...pending, promotion: type })}>
        <img src={pieceSrc(look.pieces, (game?.turn() ?? 'w') + type.toUpperCase())} alt="" />
      </button>)}
      <button className="cancel" aria-label="Cancel promotion" onClick={() => setPending(null)}>×</button>
    </div>}
    <div className="sr-only" aria-live="polite">{announce}</div>
    {children}
  </div>
})

function ArrowShape({ arrow, xy }: { arrow: Arrow; xy: (square: Square) => number[] }) {
  const from = xy(arrow.from).map((value) => value + 50) as [number, number], to = xy(arrow.to).map((value) => value + 50) as [number, number]
  const df = Math.abs(arrow.from.charCodeAt(0) - arrow.to.charCodeAt(0)), dr = Math.abs(Number(arrow.from[1]) - Number(arrow.to[1]))
  const { shaft, head } = arrowPath(from, to, (df === 1 && dr === 2) || (df === 2 && dr === 1))
  return <g className={'arrow ' + (arrow.color ?? 'gold')}>
    <path d={shaft} fill="none" stroke="currentColor" strokeWidth="14" strokeLinecap="butt" strokeLinejoin="round" />
    <path d={head} fill="currentColor" stroke="none" />
  </g>
}
