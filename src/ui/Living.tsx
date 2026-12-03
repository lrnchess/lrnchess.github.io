import { useEffect, useState } from 'react'
import { pieceSrc } from '../chess/themes.ts'
import { usePrefs } from '../data/store.ts'
import { decorativeMotion } from './motion.ts'

/** Elements that rise into view as you scroll. Boards, exercises and dialogs are never hidden. */
const REVEAL = 'section, .panel, .tree-stage, .modes > *, .home-grid > *, .progress-grid > *, .skill-grid > *, .entry, .game-row, .family, .insight-column, .promotion > li'
const SKIP = '.stage, .sheet-backdrop, .mobile-top, .page-sweep'

/**
 * Scroll reveal for every page and tab. Only content below the fold is held back, so nothing visible on arrival ever
 * flashes or hides. Content added later (a new tab, a finished session) eases in where it appears.
 */
export function useScrollReveal(enabled: boolean, page: string) {
  useEffect(() => {
    const main = document.getElementById('main')
    if (!enabled || !main) return
    // Held-back elements are revealed once their top passes 94% of the view, including any a fast jump skipped over.
    let waiting: HTMLElement[] = [], check = 0
    const reveal = () => {
      check = 0
      const due = waiting.filter((el) => !el.isConnected || el.getBoundingClientRect().top < innerHeight * 0.94)
      if (!due.length) return
      waiting = waiting.filter((el) => !due.includes(el))
      due.forEach((el, order) => { el.style.setProperty('--rd', Math.min(order, 5) * 70 + 'ms'); el.dataset.reveal = 'in' })
    }
    const onScroll = () => { if (!check) check = requestAnimationFrame(reveal) }
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', onScroll, { passive: true })
    const seen = new WeakSet<Element>()
    let first = true, frame = 0
    const scan = () => {
      frame = 0
      let found = 0
      for (const el of main.querySelectorAll<HTMLElement>(REVEAL)) {
        if (seen.has(el)) continue
        seen.add(el)
        found++
        if (el.closest(SKIP) || el.parentElement?.closest('[data-reveal="pending"]')) continue
        const top = el.getBoundingClientRect().top
        if (top < innerHeight * 0.94) {
          // Already on screen: leave the first paint alone; later arrivals (tab switches) ease in.
          if (!first) { el.dataset.reveal = 'pending'; requestAnimationFrame(() => requestAnimationFrame(() => { el.dataset.reveal = 'in' })) }
          continue
        }
        el.dataset.reveal = 'pending'
        waiting.push(el)
      }
      if (found) first = false
      onScroll()
    }
    frame = requestAnimationFrame(scan)
    const mo = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(scan) })
    mo.observe(main, { childList: true, subtree: true })
    return () => {
      removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll)
      mo.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(check)
      main.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => { delete el.dataset.reveal })
    }
  }, [enabled, page])
}

/** Appears once the page is scrolled well down. A pawn marching back up the board. */
export function BackToTop() {
  const { look } = usePrefs()
  const [shown, setShown] = useState(false)
  useEffect(() => {
    let frame = 0
    const check = () => { frame = 0; setShown(scrollY > innerHeight * 1.1) }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check) }
    addEventListener('scroll', onScroll, { passive: true })
    check()
    return () => { removeEventListener('scroll', onScroll); cancelAnimationFrame(frame) }
  }, [])
  return <button type="button" className={'back-to-top' + (shown ? ' shown' : '')} aria-label="Back to top" tabIndex={shown ? 0 : -1} aria-hidden={!shown}
    onClick={() => {
      scrollTo({ top: 0, behavior: decorativeMotion(look.animation) ? 'smooth' : 'auto' })
      document.getElementById('main')?.focus({ preventScroll: true })
    }}>
    <img src={pieceSrc(look.pieces, 'wP')} alt="" width="26" height="26" />
  </button>
}
