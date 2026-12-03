/**
 * lrnchess "Learning now" presence counter: a Cloudflare Worker with one Durable Object.
 * Each browser sends a random id every 15 seconds while a tab is visible; the count is the number of ids
 * heard from in the last TTL. Nothing is stored on disk, and no IP address, cookie or user data is kept.
 * If the object restarts, the count rebuilds itself within one heartbeat.
 */
// Three missed check-ins: a closed or hidden tab drops off within 45 seconds.
export const TTL = 45_000

/** Drops ids not heard from within the TTL and returns how many remain. */
export function prune(seen, now, ttl = TTL) {
  for (const [id, at] of seen) if (now - at > ttl) seen.delete(id)
  return seen.size
}

const ID = /^[a-f0-9-]{36}$/

export class Presence {
  constructor() { this.seen = new Map() }
  async fetch(request) {
    const { id } = await request.json().catch(() => ({}))
    const now = Date.now()
    if (typeof id === 'string' && ID.test(id) && (this.seen.has(id) || this.seen.size < 50_000)) this.seen.set(id, now)
    return Response.json({ count: prune(this.seen, now) })
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? ''
    const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((item) => item.trim()).filter(Boolean)
    const cors = { 'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] ?? '', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '7200', Vary: 'Origin' }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'POST' || !allowed.includes(origin)) return new Response('Not allowed', { status: 403, headers: cors })
    const stub = env.PRESENCE.get(env.PRESENCE.idFromName('global'))
    const answer = await stub.fetch('https://presence/beat', { method: 'POST', body: await request.text() })
    return new Response(answer.body, { status: answer.status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
  },
}
