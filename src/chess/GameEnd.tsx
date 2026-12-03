import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Square } from 'chess.js'
import { usePrefs } from '../data/store.ts'
import { decorativeMotion } from '../ui/motion.ts'
import type { EndScene } from './gameEnd.ts'
import { pieceSrc } from './themes.ts'
import { endSound } from './thunder.ts'
import './game-end.css'

/** Board position of a square in 0–800 units, as the player sees it. */
function point(square: Square, orientation: 'w' | 'b') {
  const file = square.charCodeAt(0) - 97, rank = Number(square[1])
  const col = orientation === 'w' ? file : 7 - file, row = orientation === 'w' ? 8 - rank : rank - 1
  return { x: col * 100 + 50, y: row * 100 + 50, col, row }
}

/** Classes for the board's own pieces: the beaten king tips over, the winner stands tall, stalemated kings bow. */
export function endPieceClass(scene: EndScene, orientation: 'w' | 'b'): Partial<Record<Square, string>> {
  if (scene.kind === 'stalemate') {
    const a = point(scene.king, orientation).col, b = point(scene.otherKing, orientation).col
    return { [scene.king]: 'ge-bow ' + (b < a ? 'ge-left' : 'ge-right'), [scene.otherKing]: 'ge-bow ' + (a < b ? 'ge-left' : 'ge-right') }
  }
  return { [scene.king]: 'ge-fall-' + scene.kind, ...(scene.kind === 'win' ? { [scene.otherKing]: 'ge-stand' } : {}) }
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]

/** Branching lightning veins from the king that travel across the whole board (0–800 units). */
function veins(kx: number, ky: number) {
  const paths: { d: string; len: number; at: number; thin: boolean }[] = [], speed = 0.42
  const grow = (x: number, y: number, angle: number, steps: number, depth: number, at: number) => {
    let d = 'M' + x.toFixed(1) + ' ' + y.toFixed(1), len = 0
    for (let n = 0; n < steps; n++) {
      angle += rand(-24, 24) * Math.PI / 180
      const step = rand(30, 50)
      x += Math.cos(angle) * step; y += Math.sin(angle) * step; len += step
      d += ' L' + x.toFixed(1) + ' ' + y.toFixed(1)
      if (x < -40 || x > 840 || y < -40 || y > 840) break
      if (depth && n > 2 && Math.random() < 0.16) grow(x, y, angle + (Math.random() > 0.5 ? 1 : -1) * rand(0.45, 0.9), Math.max(4, steps - n - 2), depth - 1, at + len / speed)
    }
    paths.push({ d, len: Math.ceil(len), at: Math.round(at), thin: !depth })
  }
  // Fan out over the board, away from the side the king stands on.
  const up = ky > 400 ? -1 : 1, left = kx > 400 ? -1 : 1
  for (let deg = -4; deg <= 100; deg += 21) { const r = (deg + rand(-4, 4)) * Math.PI / 180; grow(kx, ky, Math.atan2(up * Math.sin(r), left * Math.cos(r)), 22, 1, 640) }
  return paths.map((path) => ({ ...path, dur: Math.round(path.len / speed) }))
}

/** A crimson bolt from above the screen to a point, with three side forks (viewport pixels). */
function boltPaths(x: number, y: number) {
  const startX = x + rand(-130, 130), pts: [number, number][] = []
  for (let n = 0; n <= 13; n++) { const t = n / 13; pts.push([startX + (x - startX) * t + (n && n < 13 ? rand(-45, 45) * (1 - t) : 0), -60 + (y + 60) * t]) }
  const path = (list: [number, number][]) => 'M' + list.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L')
  const forks = [3, 6, 9].map((at) => {
    const [fx, fy] = pts[at], dir = Math.random() > 0.5 ? 1 : -1
    return path([[fx, fy], [fx + dir * rand(30, 80), fy + rand(40, 80)], [fx + dir * rand(60, 130), fy + rand(90, 140)], [fx + dir * rand(70, 160), fy + rand(140, 190)]])
  })
  return { main: path(pts), forks }
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; age: number; size: number; color: string; alpha: number; drag: number; g: number; sway: number; seed: number
  rot: number; vr: number; shape: 'dot' | 'streak' | 'soft' | 'sprite'; glow?: boolean; sprite?: HTMLCanvasElement }

/** A small canvas particle system over the page, sized to the viewport; it stops itself when nothing is left. */
function runParticles(canvas: HTMLCanvasElement, board: DOMRect, scene: EndScene, orientation: 'w' | 'b', pieces: string) {
  const dpr = Math.min(2, devicePixelRatio || 1), ctx = canvas.getContext('2d')
  if (!ctx) return () => {}
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr
  let parts: Particle[] = [], raf = 0
  const timers: number[] = []
  const at = (square: Square) => { const p = point(square, orientation); return { x: (board.left + p.x / 800 * board.width) * dpr, y: (board.top + p.y / 800 * board.height) * dpr } }
  const onBoard = (fx: number, fy: number) => ({ x: (board.left + fx * board.width) * dpr, y: (board.top + fy * board.height) * dpr })
  const add = (p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'life' | 'size' | 'color'>) => parts.push({ vx: 0, vy: 0, age: 0, alpha: 1, drag: 1, g: 0, sway: 0, seed: Math.random() * 100, rot: 0, vr: 0, shape: 'dot', ...p })
  const scale = board.width / 560
  const sparks = (square: Square, colors: string[], n: number, speed: number) => { const o = at(square)
    for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), v = rand(speed * 0.35, speed) * dpr * scale
      add({ x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.93, g: 0.09 * dpr, life: rand(40, 80), size: rand(1.4, 2.8), color: pick(colors), shape: 'streak', glow: true }) } }
  const dust = (square: Square, color: string) => { const o = at(square)
    for (let i = 0; i < 22; i++) add({ x: o.x + rand(-14, 14) * dpr, y: o.y + 20 * dpr * scale, vx: rand(-1.4, 1.4) * dpr, vy: rand(-0.9, -0.1) * dpr, drag: 0.96, life: rand(50, 90), size: rand(5, 11), color, alpha: 0.45, shape: 'soft' }) }
  const sprites = ['wQ', 'wK', 'wR', 'wB', 'wN', 'wP', 'wP'].map((id) => {
    const img = new Image(), c = document.createElement('canvas'); c.width = c.height = 96
    img.onload = () => { const g = c.getContext('2d')!; g.drawImage(img, 0, 0, 96, 96); g.globalCompositeOperation = 'source-atop'
      const gr = g.createLinearGradient(0, 0, 96, 96); gr.addColorStop(0, 'rgba(255,236,170,.75)'); gr.addColorStop(0.5, 'rgba(243,190,80,.7)'); gr.addColorStop(1, 'rgba(185,130,40,.75)')
      g.fillStyle = gr; g.fillRect(0, 0, 96, 96) }
    img.src = pieceSrc(pieces, id); return c
  })
  const rain = (n: number) => { for (let i = 0; i < n; i++) { const o = onBoard(rand(-0.15, 1.15), rand(-0.4, -0.05))
    add({ x: o.x, y: o.y, vx: rand(-0.5, 0.5) * dpr, vy: rand(0.6, 2) * dpr, g: 0.022 * dpr, drag: 0.995, life: rand(190, 280), size: rand(20, 34) * scale, color: '', shape: 'sprite', sprite: pick(sprites), rot: rand(-0.6, 0.6), vr: rand(-0.05, 0.05), sway: rand(0.3, 0.9) * dpr }) } }
  const embers = (n: number) => { for (let i = 0; i < n; i++) { const o = onBoard(rand(0, 1), rand(0.85, 1.2))
    add({ x: o.x, y: o.y, vx: rand(-0.2, 0.2) * dpr, vy: rand(-1.3, -0.5) * dpr, life: rand(120, 220), size: rand(1, 2.4), color: pick(['#ffd47a', '#ffb347', '#fff0c4']), alpha: 0.9, glow: true, sway: 0.5 * dpr }) } }
  const mist = (n: number) => { for (let i = 0; i < n; i++) { const o = onBoard(rand(-0.2, 1.2), rand(0, 1))
    add({ x: o.x, y: o.y, vx: rand(0.15, 0.5) * dpr, vy: rand(-0.08, 0.08) * dpr, life: rand(220, 320), size: rand(40, 90) * scale, color: 'rgba(200,215,235,0.16)', shape: 'soft' }) } }
  const ash = (n: number) => { for (let i = 0; i < n; i++) { const o = onBoard(rand(-0.1, 1.1), rand(-0.35, 0.3))
    add({ x: o.x, y: o.y, vx: rand(-0.2, 0.2) * dpr, vy: rand(0.3, 0.9) * dpr, life: rand(200, 320), size: rand(1, 2.6), color: pick(['#6d6363', '#8b5a55', '#4a4040', '#a0706a']), alpha: 0.75, sway: rand(0.3, 0.8) * dpr }) } }

  const tick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    parts = parts.filter((p) => p.age < p.life)
    for (const p of parts) {
      p.age++; p.vx *= p.drag; p.vy = p.vy * p.drag + p.g; p.x += p.vx + Math.sin((p.age + p.seed) * 0.05) * p.sway; p.y += p.vy; p.rot += p.vr
      const t = p.age / p.life
      ctx.globalAlpha = Math.max(0, p.alpha * (t < 0.08 ? t / 0.08 : 1 - Math.max(0, (t - 0.6) / 0.4)))
      ctx.globalCompositeOperation = p.glow ? 'lighter' : 'source-over'; ctx.fillStyle = p.color; ctx.strokeStyle = p.color
      if (p.shape === 'streak') { ctx.lineWidth = p.size * dpr; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 3, p.y - p.vy * 3); ctx.stroke() }
      else if (p.shape === 'sprite' && p.sprite) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(Math.cos(p.age * 0.06 + p.seed) * 0.35 + 0.75, 1)
        ctx.shadowColor = 'rgba(243,190,80,.8)'; ctx.shadowBlur = 10 * dpr; const w = p.size * dpr; ctx.drawImage(p.sprite, -w / 2, -w / 2, w, w); ctx.restore() }
      else if (p.shape === 'soft') { const r = p.size * dpr, gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); gr.addColorStop(0, p.color); gr.addColorStop(1, 'transparent'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill() }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * dpr, 0, 7); ctx.fill() }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'
    raf = parts.length ? requestAnimationFrame(tick) : 0
  }
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(() => { fn(); if (!raf) raf = requestAnimationFrame(tick) }, ms))

  if (scene.kind === 'win') {
    if (scene.last) later(0, () => sparks(scene.last!, ['#fff6d6', '#ffd978', '#f3b340', '#ffffff'], 70, 8))
    later(1600, () => { dust(scene.king, 'rgba(255,220,150,0.5)'); sparks(scene.king, ['#ffd978', '#fff0c4'], 20, 3.5) })
    later(1700, () => rain(60)); later(1900, () => embers(50)); later(2800, () => embers(30))
  } else if (scene.kind === 'stalemate') {
    later(100, () => mist(22)); later(1500, () => mist(14))
  } else {
    later(620, () => sparks(scene.king, ['#ff6a50', '#ffb09e', '#c0281e', '#ffd6cc'], 80, 8))
    later(900, () => ash(80)); later(2400, () => ash(50)); later(3050, () => dust(scene.king, 'rgba(120,90,85,0.55)'))
  }
  return () => { timers.forEach(clearTimeout); cancelAnimationFrame(raf) }
}

/**
 * The end of a game you played, made to feel like it: gold for a checkmate you gave, calm silver for a stalemate, a
 * dark red storm for a mate against you. It also teaches: the mating line, every escape square crossed off, the
 * king's own blockers boxed, and the result written like a scoresheet. Decorative only (aria-hidden, no pointer
 * input); the result panel beside the board says the same in words. Calm mode or reduced motion keeps the marks,
 * colours and card without particles, lightning or shaking. It clears itself after about eight seconds.
 */
export function GameEnd({ scene, orientation }: { scene: EndScene; orientation: 'w' | 'b' }) {
  const { look, sound } = usePrefs()
  const anchor = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [phase, setPhase] = useState<'wait' | 'run' | 'leaving' | 'done'>('wait')
  const [board, setBoard] = useState<DOMRect | null>(null)
  const off = look.celebration === 'off'
  const calm = look.celebration === 'calm' || !decorativeMotion(look.animation)
  const kingAt = point(scene.king, orientation)
  const vein = useMemo(() => scene.kind === 'lose' && !calm ? veins(kingAt.x, kingAt.y) : [], [scene, calm]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (off) return
    const volume = sound.pack === 'silent' ? 0 : sound.volume * sound.celebration
    // Start once the final move has landed on the board.
    const timers = [window.setTimeout(() => { setBoard(anchor.current?.getBoundingClientRect() ?? null); setPhase('run'); endSound(scene.kind, volume) }, 300),
      window.setTimeout(() => setPhase('leaving'), 8200), window.setTimeout(() => setPhase('done'), 8800)]
    return () => timers.forEach(clearTimeout)
  }, [scene]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase !== 'run' || calm || !board || !canvas.current) return
    let stop = runParticles(canvas.current, board, scene, orientation, look.pieces)
    if (scene.kind === 'lose') {
      const shake = window.setTimeout(() => { const el = anchor.current?.closest('.board'); el?.classList.add('ge-quake'); window.setTimeout(() => el?.classList.remove('ge-quake'), 500) }, 620)
      const previous = stop; stop = () => { previous(); clearTimeout(shake) }
    }
    return () => stop()
  }, [phase === 'run', board]) // eslint-disable-line react-hooks/exhaustive-deps

  const bolt = useMemo(() => board && scene.kind === 'lose' && !calm ? boltPaths(board.left + kingAt.x / 800 * board.width, board.top + kingAt.y / 800 * board.height) : null, [board]) // eslint-disable-line react-hooks/exhaustive-deps
  if (off) return null
  const live = phase === 'run' || phase === 'leaving'
  const origin = scene.kind === 'win' && scene.last ? point(scene.last, orientation) : kingAt
  const sq = (square: Square) => { const p = point(square, orientation); return { left: p.col * 12.5 + '%', top: p.row * 12.5 + '%' } }
  const word = scene.kind === 'win' ? 'Checkmate' : scene.kind === 'lose' ? 'Checkmated' : 'Stalemate'
  const detail = scene.kind === 'stalemate' ? 'No legal moves, and no check' : scene.pattern
  const sub = scene.kind === 'win' ? 'You win' : scene.kind === 'stalemate' ? 'A draw: nobody wins'
    : scene.pattern === 'Back-rank mate' ? 'Your own pawns boxed your king in.' : scene.pattern === 'Smothered mate' ? 'Your own pieces left your king no square.' : 'The review shows how it happened.'
  const lines = scene.attackers.map((from) => {
    const a = point(from, orientation), len = Math.hypot(kingAt.x - a.x, kingAt.y - a.y), ux = (kingAt.x - a.x) / len, uy = (kingAt.y - a.y) / len
    const ex = kingAt.x - ux * 46, ey = kingAt.y - uy * 46, hx = ex + ux * 22, hy = ey + uy * 22
    return <g key={from}><line className="ge-line" x1={a.x} y1={a.y} x2={ex} y2={ey} /><polygon className="ge-head" points={hx + ',' + hy + ' ' + (ex - uy * 18) + ',' + (ey + ux * 18) + ' ' + (ex + uy * 18) + ',' + (ey - ux * 18)} /></g>
  })
  const stormVars = board ? { ['--x' as string]: board.left + kingAt.x / 800 * board.width + 'px', ['--y' as string]: board.top + kingAt.y / 800 * board.height + 'px', ['--s' as string]: board.width / 8 + 'px',
    ['--cx' as string]: board.left + board.width / 2 + 'px', ['--cy' as string]: board.top + board.height / 2 + 'px', ['--r' as string]: board.width * 0.62 + 'px' } : {}

  return <div ref={anchor} className={'ge ge-' + scene.kind + (calm ? ' calm' : '') + (phase === 'leaving' ? ' leaving' : '')} aria-hidden="true">
    {live && <>
      <div className="ge-grid">{Array.from({ length: 64 }, (_, i) => <i key={i} style={{ ['--dist' as string]: Math.max(Math.abs(i % 8 - origin.col), Math.abs(Math.floor(i / 8) - origin.row)) }} />)}</div>
      {scene.kind === 'win' && scene.last && <>
        <div className="ge-sq ge-rays" style={sq(scene.last)} /><div className="ge-sq ge-flash" style={sq(scene.last)} />
        <div className="ge-sq ge-ring" style={sq(scene.last)} /><div className="ge-sq ge-ring late" style={sq(scene.last)} />
        <div className="ge-sq ge-crown" style={sq(scene.otherKing)} />
      </>}
      {scene.kind === 'stalemate' && <><div className="ge-sq ge-pulse" style={sq(scene.king)} /><div className="ge-sq ge-pulse" style={sq(scene.otherKing)} /></>}
      {scene.kind === 'lose' && <><div className="ge-vignette" style={{ ['--kx' as string]: kingAt.x / 8 + '%', ['--ky' as string]: kingAt.y / 8 + '%' }} /><div className="ge-sq ge-kingsq" style={sq(scene.king)} /></>}
      <svg className="ge-marks" viewBox="0 0 800 800">
        <g className="ge-teach">
          {lines}
          {scene.kind === 'stalemate' && <circle className="ge-safe" cx={kingAt.x} cy={kingAt.y} r="44" />}
          {scene.blocked.map((square) => { const p = point(square, orientation); return <rect key={square} className="ge-blocked" x={p.x - 44} y={p.y - 44} width="88" height="88" rx="8" /> })}
          {scene.covered.map((square, k) => { const p = point(square, orientation)
            return <g key={square} className="ge-x" style={{ ['--k' as string]: k }}><circle cx={p.x} cy={p.y} r="24" />
              <line x1={p.x - 12} y1={p.y - 12} x2={p.x + 12} y2={p.y + 12} /><line x1={p.x + 12} y1={p.y - 12} x2={p.x - 12} y2={p.y + 12} /></g> })}
        </g>
        {vein.length > 0 && <><clipPath id="ge-board"><rect width="800" height="800" /></clipPath><g clipPath="url(#ge-board)">
          {vein.map((path, i) => ['glow', 'core'].map((layer) => <path key={i + layer} className={'ge-vein ' + layer + (path.thin ? ' thin' : '')} d={path.d}
            style={{ ['--len' as string]: path.len, ['--dur' as string]: path.dur + 'ms', ['--at' as string]: path.at + 'ms' }} />))}
        </g></>}
      </svg>
      <div className="ge-card">
        {scene.kind === 'stalemate' && <svg className="ge-scale" viewBox="0 0 74 32"><path d="M37 10 V28 M27 29 H47" /><g className="ge-beam"><path d="M6 10 H68" /><path d="M6 10 L1 21 H11 Z M68 10 L63 21 H73 Z" /></g><circle cx="37" cy="10" r="3" /></svg>}
        <span className="ge-score">{scene.score}</span>
        <span className="ge-word">{[...word].map((ch, i) => <i key={i} style={{ ['--i' as string]: i }}>{ch}</i>)}</span>
        <span className="ge-rule" />
        {(scene.move || detail) && <span className="ge-move">{scene.move}{scene.move && detail ? ' ' : ''}{detail && <small>{scene.move ? '· ' : ''}{detail}</small>}</span>}
        <span className="ge-sub">{sub}</span>
      </div>
      {!calm && createPortal(<canvas ref={canvas} className="ge-canvas" />, document.body)}
      {bolt && createPortal(<>
        <div className="ge-storm-dark" style={stormVars} />
        <div className="ge-storm" style={stormVars}>
          <div className="ge-flash-strike" /><div className="ge-flash-strike far" /><div className="ge-flash-strike far2" />
          <svg className="ge-bolt"><path className="glow" d={bolt.main} />{bolt.forks.map((d, i) => <path key={i} className="fork" d={d} />)}<path className="core" d={bolt.main} /></svg>
          <div className="ge-shock" /><div className="ge-shock late" />
        </div>
      </>, document.body)}
    </>}
  </div>
}
