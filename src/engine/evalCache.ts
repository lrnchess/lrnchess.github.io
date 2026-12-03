import { MULTI_PV } from './types.ts'
import { storageLocked } from '../data/store.ts'
import type { AnalysisResult } from './types.ts'

// Changing the engine build, network or result format must change this id so stale evaluations are never reused.
export const ENGINE_ID = 'stockfish-19.0.1-lite-v1'
export const ANALYSIS_DB = 'lrnchess-analysis'
const MAX_EVALS = 20_000

let connection: Promise<IDBDatabase | null> | undefined
let writes = 0

function settle<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
}

function database() {
  connection ??= new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    const request = indexedDB.open(ANALYSIS_DB, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('evals').createIndex('at', 'at')
    }
    request.onsuccess = () => {
      // Let a reset in another tab delete the database instead of being blocked by this connection.
      request.result.onversionchange = () => { request.result.close(); connection = undefined }
      resolve(request.result)
    }
    request.onerror = () => resolve(null)
    request.onblocked = () => resolve(null)
  })
  return connection
}

async function run<T, F>(name: 'evals', mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>, fallback: F): Promise<T | F> {
  // After a reset starts, in-flight analysis must not recreate the deleted database.
  if (mode === 'readwrite' && storageLocked()) return fallback
  const db = await database()
  return db ? settle(action(db.transaction(name, mode).objectStore(name))) : fallback
}

export const evalKey = (fen: string, depth: number, multiPv = MULTI_PV) => ENGINE_ID + '|' + depth + '|' + multiPv + '|' + fen

export async function cachedEval(key: string) {
  try { return (await run('evals', 'readonly', (evals) => evals.get(key), undefined))?.result as AnalysisResult | undefined }
  catch { return undefined }
}

async function prune() {
  let excess = await run('evals', 'readonly', (evals) => evals.count(), 0) - MAX_EVALS
  if (excess <= 0) return
  // Oldest evaluations go first.
  await run('evals', 'readwrite', (evals) => {
    const cursor = evals.index('at').openCursor()
    cursor.addEventListener('success', () => { const item = cursor.result; if (item && excess-- > 0) { item.delete(); item.continue() } })
    return cursor
  }, null)
}

export async function storeEval(key: string, result: AnalysisResult) {
  if (result.source === 'approximate') return
  try {
    await run('evals', 'readwrite', (evals) => evals.put({ result, at: Date.now() }, key), null)
    if (++writes % 500 === 0) await prune()
  } catch { /* Caching is an optimization; analysis continues without it. */ }
}

/** Wraps an engine call with the persistent cache for one depth and line count. */
export function persistentEvaluate(evaluate: (fen: string) => Promise<AnalysisResult>, depth: number, multiPv = MULTI_PV) {
  return async (fen: string) => {
    const key = evalKey(fen, depth, multiPv)
    const hit = await cachedEval(key)
    if (hit) return hit
    const result = await evaluate(fen)
    await storeEval(key, result)
    return result
  }
}

/** Closes this tab's connection and deletes all stored analysis. Resolves even if the browser blocks or lacks IndexedDB. */
export async function deleteAnalysisData() {
  const db = await database()
  db?.close()
  connection = undefined
  if (typeof indexedDB === 'undefined') return
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(ANALYSIS_DB)
    request.onsuccess = request.onerror = request.onblocked = () => resolve()
  })
}

