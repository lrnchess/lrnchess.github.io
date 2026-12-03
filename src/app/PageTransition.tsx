import { useEffect, useRef, useState } from 'react'
import { setNavigationGate } from './router.tsx'

// Cover, swap while fully covered, fade: about 1.35 s in all. The swap happens under opaque tiles, so the old and
// new pages never show at once and nothing flickers. Keep in step with the .page-sweep timings in living.css.
const COVER = 640, REVEAL = 700

type Sweep = { id: number; phase: 'cover' | 'reveal' }

/**
 * The page change: an 8 by 8 board in the theme's frame colours grows in square by square along the diagonals,
 * the page changes underneath, then the whole board fades away.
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
      // Clicked while fading: go now; the board is already on its way out.
      if (phase.current === 'reveal') { go(); return }
      pending.current = go
      phase.current = 'cover'
      setSweep((s) => ({ id: (s?.id ?? 0) + 1, phase: 'cover' }))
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
  return <div key={sweep.id} className={'page-sweep ' + sweep.phase} aria-hidden="true">
    {Array.from({ length: 64 }, (_, i) => <i key={i} className={(Math.floor(i / 8) + i) % 2 ? 'l' : ''} style={{ ['--d' as string]: (Math.floor(i / 8) + (i % 8)) * 17 + 'ms' }} />)}
  </div>
}

const BASE = import.meta.env.BASE_URL.slice(0, -1)
const currentPath = () => { const path = location.pathname; return path.startsWith(BASE) ? path.slice(BASE.length) || '/' : path }
