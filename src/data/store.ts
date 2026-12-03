import { useMemo, useSyncExternalStore } from 'react'
import type { AttemptEvent, LearningEvent } from '../core/events.ts'
import { counts, decodeEvent, newId, stamp } from '../core/events.ts'
import { decodePrefs, defaultPrefs } from '../core/prefs.ts'
import type { Prefs } from '../core/prefs.ts'
import { buildProfile } from '../core/profile.ts'

/**
 * One local store. Events (append-only learning history) and resumable sessions live in IndexedDB; preferences live
 * in localStorage so the first paint already has the player's theme. Nothing leaves this device; there is no sync.
 */
const DB = 'lrnchess'
const PREFS_KEY = 'lrnchess:prefs'
const LOCK_KEY = 'lrnchess:reset-lock'
const PENDING_KEY = 'lrnchess:pending-rated'

let db: Promise<IDBDatabase | null> | undefined
let events: LearningEvent[] = []
let version = 0
let ready = false
let storageError: string | null = null
const listeners = new Set<() => void>()
const emit = () => { version++; listeners.forEach((listener) => listener()) }

/** Set while a reset runs, so in-flight writes cannot bring deleted data back (also checked across tabs). */
export const storageLocked = () => {
  try { return Boolean(localStorage.getItem(LOCK_KEY)) } catch { return false }
}

function open() {
  db ??= new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => {
      const database = request.result
      // Schema v1. Future versions migrate here, store by store, never by deleting data.
      if (!database.objectStoreNames.contains('events')) database.createObjectStore('events', { keyPath: 'id' }).createIndex('at', 'at')
      if (!database.objectStoreNames.contains('kv')) database.createObjectStore('kv')
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); db = undefined }
      resolve(request.result)
    }
    request.onerror = () => { storageError = 'Storage is unavailable, so progress will not be saved in this browser.'; resolve(null) }
    request.onblocked = () => resolve(null)
  })
  return db
}

const settle = <T,>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

async function tx<T>(store: 'events' | 'kv', mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T> | IDBRequest<undefined>) {
  if (mode === 'readwrite' && storageLocked()) return undefined
  const database = await open()
  if (!database) return undefined
  return settle(action(database.transaction(store, mode).objectStore(store)) as IDBRequest<T | undefined>)
}

/** Loads and validates every stored event once at startup. Invalid records are skipped and counted, never fatal. */
export async function loadStore() {
  try { localStorage.removeItem(LOCK_KEY) } catch { /* private mode */ }
  try {
    const raw = (await tx('events', 'readonly', (store) => store.getAll())) ?? []
    events = raw.map((item) => decodeEvent(item)).filter((item): item is LearningEvent => item !== null).sort((a, b) => a.at - b.at)
    const skipped = raw.length - events.length
    if (skipped) console.warn('lrnchess: skipped ' + skipped + ' unreadable saved records')
  } catch {
    storageError = 'Saved progress could not be read. New progress is kept for this visit.'
  }
  ready = true
  settlePending(readPending())
  emit()
}

// Rated items on screen --------------------------------------------------------------------------------------
// A rated or assessment item that was shown but never answered (reload, closed tab, left the page) counts as the miss
// it would have been. Otherwise skipping hard items would inflate ratings.
type Pending = Omit<AttemptEvent, 'id'>
function readPending(): Pending | null {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as Pending | null } catch { return null }
}
function settlePending(pending: Pending | null) {
  try { localStorage.removeItem(PENDING_KEY) } catch { /* private mode */ }
  if (pending && typeof pending.item === 'string' && !countedEvents().some((event) => event.type === 'attempt' && event.item === pending.item))
    record<AttemptEvent>({ ...pending, success: false, hints: 0, revealed: false })
}
/** Called when a rated item appears. A different item still waiting is settled as a miss first. */
export function markPending(pending: Pending) {
  const previous = readPending()
  if (previous && previous.item !== pending.item) settlePending(previous)
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(pending)) } catch { /* private mode */ }
}
export function clearPending(item: string) {
  if (readPending()?.item === item) try { localStorage.removeItem(PENDING_KEY) } catch { /* private mode */ }
}

export function record<T extends LearningEvent>(event: Omit<T, 'id' | 'at'> & { id?: string; at?: number }) {
  const full = stamp({ ...event, id: event.id ?? newId(), at: event.at ?? Date.now() }) as T
  const checked = decodeEvent(full)
  if (!checked) { console.error('lrnchess: refused invalid event', full); return null }
  events = [...events, checked]
  emit()
  void tx('events', 'readwrite', (store) => store.put(checked)).catch(() => { storageError = 'The last result could not be saved.'; emit() })
  return checked as T
}

/** Replaces one event in place (used to attach a review to a finished game). */
export function updateEvent(event: LearningEvent) {
  events = events.map((item) => item.id === event.id ? event : item)
  emit()
  void tx('events', 'readwrite', (store) => store.put(event))
}

export async function getKv<T>(key: string): Promise<T | undefined> {
  try { return await tx('kv', 'readonly', (store) => store.get(key)) as T | undefined } catch { return undefined }
}
export async function setKv(key: string, value: unknown) {
  try { await tx('kv', 'readwrite', (store) => value === undefined ? store.delete(key) : store.put(value, key)) } catch { /* resumable state is best effort */ }
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) }
export const useStoreVersion = () => useSyncExternalStore(subscribe, () => version)
// Everything the app reads goes through the counted list; backups and the raw store keep every record.
let countedFrom: LearningEvent[] | null = null, counted: LearningEvent[] = []
function countedEvents() {
  if (countedFrom !== events) { counted = events.filter(counts); countedFrom = events } // events is always replaced, never mutated
  return counted
}
/** Saved records that are kept but not counted (puzzle attempts from before Beta 0.1.3). */
export const uncountedCount = () => events.length - countedEvents().length
export function useEvents() {
  useStoreVersion()
  return countedEvents()
}
export const useStoreReady = () => { useStoreVersion(); return { ready, error: storageError } }
export const allEvents = () => countedEvents()

/** The player profile, rebuilt only when events change (and at most once a minute for time-based drift). */
export function useProfile() {
  const list = useEvents()
  const minute = Math.floor(Date.now() / 60_000)
  return useMemo(() => buildProfile(list, minute * 60_000 + 59_999), [list, minute])
}

// Preferences ------------------------------------------------------------------------------------------------

let prefs: Prefs = readPrefs()
function readPrefs() {
  try { return decodePrefs(JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null')) } catch { return structuredClone(defaultPrefs) }
}
const prefListeners = new Set<() => void>()
export function setPrefs(update: (current: Prefs) => Prefs) {
  prefs = decodePrefs(update(prefs))
  if (!storageLocked()) try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)) } catch { /* quota or private mode */ }
  prefListeners.forEach((listener) => listener())
}
export const getPrefs = () => prefs
export const usePrefs = () => useSyncExternalStore((listener) => { prefListeners.add(listener); return () => prefListeners.delete(listener) }, () => prefs)

// Another tab changed preferences: pick them up so two tabs never overwrite each other with stale copies.
if (typeof window !== 'undefined') window.addEventListener('storage', (event) => {
  if (event.key === PREFS_KEY) { prefs = readPrefs(); prefListeners.forEach((listener) => listener()) }
})

// Backup, restore and resets -------------------------------------------------------------------------------

export interface Backup { app: 'lrnchess'; version: 1; exportedAt: number; prefs: Prefs; events: LearningEvent[] }

export const makeBackup = (): Backup => ({ app: 'lrnchess', version: 1, exportedAt: Date.now(), prefs, events })

/** Validates a backup file. Unknown future versions are refused rather than half-read. */
export function readBackup(raw: unknown): { prefs: Prefs; events: LearningEvent[]; skipped: number } {
  if (typeof raw !== 'object' || raw === null || (raw as Backup).app !== 'lrnchess') throw new Error('This is not a lrnchess backup.')
  const backup = raw as Backup
  if (backup.version !== 1) throw new Error('This backup comes from a newer version of lrnchess.')
  const list = Array.isArray(backup.events) ? backup.events : []
  const decoded = list.map((item) => decodeEvent(item)).filter((item): item is LearningEvent => item !== null)
  return { prefs: decodePrefs(backup.prefs), events: decoded, skipped: list.length - decoded.length }
}

/** Restores a backup. Merge keeps current history and adds missing events; replace swaps everything. */
export async function restoreBackup(raw: unknown, mode: 'merge' | 'replace') {
  const backup = readBackup(raw)
  const known = new Set(events.map((event) => event.id))
  const incoming = mode === 'merge' ? backup.events.filter((event) => !known.has(event.id)) : backup.events
  if (mode === 'replace') await clearStore('events')
  const database = await open()
  if (database) await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction('events', 'readwrite')
    for (const event of incoming) transaction.objectStore('events').put(event)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  events = (mode === 'merge' ? [...events, ...incoming] : incoming).sort((a, b) => a.at - b.at)
  if (mode === 'replace') setPrefs(() => backup.prefs)
  emit()
  return { added: incoming.length, skipped: backup.skipped }
}

async function clearStore(name: 'events' | 'kv') {
  const database = await open()
  if (database) await settle(database.transaction(name, 'readwrite').objectStore(name).clear())
}

/**
 * Learning reset: deletes history, sessions and analysis, keeps every customization (coach, look, sound, goals),
 * and sends the player back to placement. Factory reset also forgets preferences and restarts onboarding.
 */
export async function resetData(scope: 'learning' | 'factory') {
  try { localStorage.setItem(LOCK_KEY, String(Date.now())) } catch { /* ignore */ }
  try {
    await clearStore('events')
    await clearStore('kv')
    const { deleteAnalysisData } = await import('../engine/evalCache')
    await deleteAnalysisData()
  } finally {
    try { localStorage.removeItem(LOCK_KEY) } catch { /* ignore */ }
  }
  events = []
  try { localStorage.removeItem(PENDING_KEY) } catch { /* ignore */ }
  if (scope === 'factory') {
    try { localStorage.removeItem(PREFS_KEY) } catch { /* ignore */ }
    prefs = structuredClone(defaultPrefs)
    prefListeners.forEach((listener) => listener())
  } else {
    setPrefs((current) => ({ ...current, onboarding: { ...current.onboarding, done: false, step: 4 } }))
  }
  emit()
}
