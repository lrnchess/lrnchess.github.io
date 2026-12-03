import { useSyncExternalStore } from 'react'
import type { AnchorHTMLAttributes } from 'react'

/** A small typed history router. Paths are real URLs, so links can be opened in new tabs and shared. */
export const routes = {
  home: '/', welcome: '/welcome', play: '/play', train: '/train', puzzles: '/train/puzzles', daily: '/train/daily', lab: '/train/lab',
  learn: '/learn', review: '/review', analyze: '/analyze', progress: '/progress', library: '/library', settings: '/settings',
} as const

// The site may live under a sub-path (GitHub Pages: /repo/). Routes stay base-free; only real URLs carry the base.
const BASE = import.meta.env.BASE_URL.slice(0, -1)
export const href = (to: string) => BASE + to

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())
window.addEventListener('popstate', notify)

// A page transition may hold a navigation briefly while it covers the screen, then let it through. Redirects
// (replace) and the browser's own back and forward buttons never wait.
type Gate = (to: string, go: () => void) => void
let gate: Gate | null = null
export const setNavigationGate = (next: Gate | null) => { gate = next }

export function navigate(to: string, options: { replace?: boolean } = {}) {
  if (to === snapshot()) return
  const go = () => {
    if (to === snapshot()) return
    history[options.replace ? 'replaceState' : 'pushState'](null, '', href(to))
    window.scrollTo({ top: 0 })
    notify()
  }
  if (gate && !options.replace) gate(to, go); else go()
}

function snapshot() { const path = location.pathname; return (path.startsWith(BASE) ? path.slice(BASE.length) || '/' : path) + location.search }
export function useLocation() {
  const href = useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener) }, snapshot)
  const url = new URL(href, location.origin)
  return { path: url.pathname.replace(/\/+$/, '') || '/', query: url.searchParams }
}

export function Link({ to, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return <a href={href(to)} {...rest} onClick={(event) => {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(to)
  }} />
}
