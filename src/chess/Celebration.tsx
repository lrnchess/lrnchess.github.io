import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Square } from 'chess.js'
import { usePrefs } from '../data/store.ts'
import { decorativeMotion } from '../ui/motion.ts'
import { chime, thunder } from './thunder.ts'
import './celebration.css'

/** A jagged bolt from above the screen to the point, with two side forks. Seeded per strike so replays differ. */
function boltPath(x: number, y: number, seed: number) {
  let s = seed
  const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
  const startX = x + (rand() - 0.5) * 240, steps = 11, points: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, spread = (1 - t) * 70
    points.push([startX + (x - startX) * t + (i && i < steps ? (rand() - 0.5) * spread : 0), -40 + (y + 40) * t])
  }
  const path = (list: [number, number][]) => 'M' + list.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L')
  const forks = [3, 6].map((at) => {
    const [fx, fy] = points[at], dir = rand() > 0.5 ? 1 : -1
    return path([[fx, fy], [fx + dir * (30 + rand() * 40), fy + 40 + rand() * 30], [fx + dir * (50 + rand() * 60), fy + 90 + rand() * 40]])
  })
  return { main: path(points), forks }
}

/**
 * Brilliant: the room darkens, light gathers on the square, a turquoise thunderstrike hits it with a shockwave and
 * thunder, the square and piece shine, and "BRILLIANT!!" appears, all in about 2.7 s. Great: a short glow and chime.
 * Purely decorative: it never takes pointer input or delays the game. Calm mode (or reduced motion) keeps the glow
 * and the words without the strike, flash or shake.
 */
export function Celebration({ kind, square, orientation, run }: { kind: 'brilliant' | 'great'; square: Square; orientation: 'w' | 'b'; run: number }) {
  const { look, sound } = usePrefs()
  const anchor = useRef<HTMLDivElement>(null)
  const [point, setPoint] = useState<{ x: number; y: number; size: number; mid: number } | null>(null)
  const [live, setLive] = useState(true)
  const calm = look.celebration === 'calm' || !decorativeMotion(look.animation)
  const off = look.celebration === 'off'
  const file = square.charCodeAt(0) - 97, rank = Number(square[1])
  const col = orientation === 'w' ? file : 7 - file, row = orientation === 'w' ? 8 - rank : rank - 1
  const bolt = useMemo(() => point && boltPath(point.x, point.y, run * 7919 + file * 31 + rank), [point, run, file, rank])

  useEffect(() => {
    setLive(true)
    if (off) return
    const rect = anchor.current!.getBoundingClientRect(), size = rect.width / 8
    setPoint({ x: rect.left + (col + 0.5) * size, y: rect.top + (row + 0.5) * size, size, mid: rect.left + rect.width / 2 })
    const volume = sound.pack === 'silent' ? 0 : sound.volume * sound.celebration
    const timers: number[] = []
    if (kind === 'great') chime(volume)
    else if (calm) thunder(volume, true)
    else {
      timers.push(window.setTimeout(() => thunder(volume), 250))
      // A short board shake on impact.
      timers.push(window.setTimeout(() => { const board = anchor.current?.closest('.board'); board?.classList.add('cele-shake'); timers.push(window.setTimeout(() => board?.classList.remove('cele-shake'), 420)) }, 270))
    }
    timers.push(window.setTimeout(() => setLive(false), kind === 'great' ? 1100 : calm ? 2200 : 2900))
    return () => timers.forEach(clearTimeout)
  }, [run]) // eslint-disable-line react-hooks/exhaustive-deps

  if (off) return null
  const squareStyle = { left: col * 12.5 + '%', top: row * 12.5 + '%' }
  return <div ref={anchor} className="cele-anchor" aria-hidden="true">
    {live && <>
      <div key={'s' + run} className={'cele-square ' + kind + (calm ? ' calm' : '')} style={squareStyle} />
      {kind === 'brilliant' && point && createPortal(<div key={run} className={'cele-layer' + (calm ? ' calm' : '')} style={{ ['--x' as string]: point.x + 'px', ['--y' as string]: point.y + 'px', ['--s' as string]: point.size + 'px', ['--mid' as string]: point.mid + 'px' }}>
        <div className="cele-dim" />
        {!calm && bolt && <>
          <div className="cele-flash" />
          <svg className="cele-bolt" width="100%" height="100%">
            <path className="glow" d={bolt.main} />{bolt.forks.map((d, i) => <path key={i} className="fork" d={d} />)}
            <path className="core" d={bolt.main} />
          </svg>
          <div className="cele-wave" /><div className="cele-wave late" />
          <div className="cele-sparks">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ['--a' as string]: i * (360 / 14) + 'deg', ['--d' as string]: 50 + (i % 4) * 22 + 'px' }} />)}</div>
        </>}
        <div className="cele-title"><span>BRILLIANT</span><b>!!</b></div>
      </div>, document.body)}
    </>}
  </div>
}

const celebrated = new Set<string>()
/** True the first time a key is seen this session. */
export const firstCelebration = (key: string) => !celebrated.has(key) && Boolean(celebrated.add(key))
