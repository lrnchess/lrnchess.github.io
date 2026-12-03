import { useEffect, useState } from 'react'

// Set at build time to the deployed presence worker; without it the counter never shows.
const url = /^(https:\/\/[\w.-]+|http:\/\/(localhost|127\.0\.0\.1):\d+)(\/[\w./-]*)?$/.test(import.meta.env.VITE_PRESENCE_URL ?? '') ? import.meta.env.VITE_PRESENCE_URL as string : ''
const BEAT = 15_000 // keep in step with TTL in presence/worker.js (three beats)
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('lrnchess-presence') : null

/** One random id per browser, shared by its tabs, so several tabs count as one learner. Not linked to anything else. */
function browserId() {
  let id = localStorage.getItem('lrnchess:presence-id')
  if (!id || !/^[a-f0-9-]{36}$/.test(id)) { id = crypto.randomUUID(); localStorage.setItem('lrnchess:presence-id', id) }
  return id
}

/**
 * Live count of browsers with lrnchess open, or null when it is not configured, not reachable or not yet known.
 * Only one tab per browser reports (Web Locks); the others hear the number over a BroadcastChannel.
 */
export function useLearningNow() {
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    if (!url) return
    let stop = false, timer = 0
    const listen = (event: MessageEvent) => setCount(event.data)
    channel?.addEventListener('message', listen)
    const beat = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: browserId() }), cache: 'no-store' })
        const { count: next } = await response.json() as { count?: unknown }
        const value = response.ok && typeof next === 'number' && next >= 1 ? Math.round(next) : null
        if (!stop) { setCount(value); channel?.postMessage(value) }
      } catch { if (!stop) { setCount(null); channel?.postMessage(null) } } // outage: hide rather than show a stale number
    }
    const lead = () => { void beat(); timer = window.setInterval(() => void beat(), BEAT) }
    const visible = () => { if (document.visibilityState === 'visible' && timer) void beat() }
    document.addEventListener('visibilitychange', visible)
    let release: () => void = () => {}
    if (navigator.locks) void navigator.locks.request('lrnchess-presence', () => stop ? undefined : new Promise<void>((done) => { release = done; lead() }))
    else lead()
    return () => { stop = true; clearInterval(timer); release(); channel?.removeEventListener('message', listen); document.removeEventListener('visibilitychange', visible) }
  }, [])
  return count
}
