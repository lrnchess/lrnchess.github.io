import { useEffect, useRef, useState } from 'react'
import { setNavigationGate } from './router.tsx'

// Cover, swap while fully covered, reveal: about 0.9 s in all. The swap happens under opaque tiles, so the old and
// new pages never show at once and nothing flickers.
const COVER = 340, REVEAL = 600

type Sweep = { id: number; phase: 'cover' | 'reveal'; cols: number; rows: number }

/**
 * The page change: the screen turns into a chessboard in the player's own board colours, square by square along the
 * diagonals, then the squares turn over to reveal the new page. Real squares at any screen shape.
 * Only active when decorative motion is allowed; otherwise navigation is instant.
 */
export function PageTransition({ enabled, pageOf }: { enabled: boolean; pageOf: (to: string) => string }) {
  const [sweep, setSweep] = useState<Sweep | null>(null)
  const pending = useRef<(() => void) | null>(null)
  const phase = useRef<'idle' | 'cover' | 'reveal'>('idle')
  const timers = useRef<number[]>([])

  useEffect(() => {
    if (!enabled) return
    const later = (ms: number, run: () => void) => { timers.current.push(window.setTimeout(run, ms)) }
    setNavigationGate((to, go) => {
      const target = pageOf(to)
      // Tabs within one page (a settings section, a puzzle) change instantly.
      if (target === pageOf(currentPath())) { go(); return }
      // Clicked again while covering: the latest destination wins, the sweep carries on.
      if (phase.current === 'cover') { pending.current = go; return }
      // Clicked while revealing: go now under the tiles that are still turning.
      if (phase.current === 'reveal') { go(); return }
      pending.current = go
      phase.current = 'cover'
      const size = Math.max(innerWidth, innerHeight) / 9
      setSweep((s) => ({ id: (s?.id ?? 0) + 1, phase: 'cover', cols: Math.ceil(innerWidth / size), rows: Math.ceil(innerHeight / size) }))
      later(COVER, () => {
        const run = pending.current; pending.current = null
        run?.()
        phase.current = 'reveal'
        setSweep((s) => s && { ...s, phase: 'reveal' })
        later(REVEAL, () => { phase.current = 'idle'; setSweep(null) })
      })
    })
    return () => {
      setNavigationGate(null)
      timers.current.forEach(clearTimeout); timers.current = []
      pending.current?.(); pending.current = null // never swallow a navigation
      phase.current = 'idle'; setSweep(null)
    }
  }, [enabled, pageOf])

  if (!sweep) return null
  const last = sweep.cols + sweep.rows - 2 || 1
  return <div key={sweep.id} className={'page-sweep ' + sweep.phase} aria-hidden="true" style={{ gridTemplateColumns: 'repeat(' + sweep.cols + ', 1fr)', gridTemplateRows: 'repeat(' + sweep.rows + ', 1fr)' }}>
    {Array.from({ length: sweep.cols * sweep.rows }, (_, i) => {
      const r = Math.floor(i / sweep.cols), c = i % sweep.cols
      return <i key={i} className={(r + c) % 2 ? 'dark' : 'light'} style={{ ['--t' as string]: ((r + c) / last).toFixed(3) }} />
    })}
  </div>
}

const BASE = import.meta.env.BASE_URL.slice(0, -1)
const currentPath = () => { const path = location.pathname; return path.startsWith(BASE) ? path.slice(BASE.length) || '/' : path }
