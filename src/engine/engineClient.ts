import { DEFAULT_DEPTH, INIT_TIMEOUT_MS, MAX_DEPTH, MAX_MULTI_PV, MULTI_PV } from './types.ts'
import type { AnalysisResult, EngineRequest, EngineResponse, EvaluateOptions } from './types.ts'

const CACHE_LIMIT = 64
const IDLE_RELEASE_MS = 30_000

interface PendingRequest {
  id: number
  resolve: (result: AnalysisResult) => void
  reject: (error: Error) => void
  timer: number
  signal?: AbortSignal
  abort: () => void
  onProgress?: EvaluateOptions['onProgress']
  key: string
  fen: string
}

export class EngineClient {
  private worker: Worker | null = null
  private pending: PendingRequest | null = null
  private nextId = 0
  private idleTimer?: number
  private readonly cache = new Map<string, AnalysisResult>()

  /** A new request supersedes the current one. Use an AbortSignal for explicit cancellation. */
  async evaluatePosition(fen: string, depth = DEFAULT_DEPTH, options: EvaluateOptions = {}): Promise<AnalysisResult> {
    if (!Number.isInteger(depth) || depth < 1 || depth > MAX_DEPTH) {
      throw new RangeError('Analysis depth must be between 1 and ' + MAX_DEPTH + '.')
    }
    const timeoutMs = options.timeoutMs ?? (depth > 14 ? 20_000 : 12_000)
    const multiPv = options.multiPv ?? MULTI_PV
    if (!Number.isInteger(multiPv) || multiPv < 1 || multiPv > MAX_MULTI_PV) throw new RangeError('Choose between 1 and ' + MAX_MULTI_PV + ' engine lines.')
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
      throw new RangeError('Analysis timeout must be between 1 and 60000 milliseconds.')
    }
    if (options.signal?.aborted) throw new DOMException('Analysis cancelled.', 'AbortError')

    const id = ++this.nextId
    this.pending?.abort()
    this.scheduleIdleRelease()
    const key = depth + ':' + multiPv + ':' + fen
    const cached = this.cache.get(key)
    if (cached) {
      this.cache.delete(key)
      this.cache.set(key, cached)
      return structuredClone(cached)
    }

    const worker = this.getWorker()
    window.clearTimeout(this.idleTimer)
    return new Promise<AnalysisResult>((resolve, reject) => {
      const abort = () => {
        if (this.pending?.id !== id) return
        this.takePending()
        const message: EngineRequest = { type: 'cancel', id }
        if (worker === this.worker) worker.postMessage(message)
        this.scheduleIdleRelease()
        reject(new DOMException('Analysis cancelled.', 'AbortError'))
      }
      const timer = window.setTimeout(() => {
        if (this.pending?.id === id) this.resetWorker(new Error('The analysis worker timed out.'))
      }, INIT_TIMEOUT_MS + timeoutMs + 2_000)

      this.pending = { id, resolve, reject, timer, abort, key, fen, signal: options.signal, onProgress: options.onProgress }
      options.signal?.addEventListener('abort', abort, { once: true })
      const engineUrl = new URL(import.meta.env.BASE_URL + 'stockfish/stockfish-19-lite-single.js', document.baseURI)
      const request: EngineRequest = { type: 'evaluate', id, fen, depth, timeoutMs, multiPv, engineUrl: engineUrl.href }
      try {
        worker.postMessage(request)
      } catch {
        this.resetWorker(new Error('The analysis worker is unavailable.'))
      }
    })
  }

  /** Drop WASM and its hash table while retaining the bounded result cache. */
  releaseWorker() {
    this.resetWorker(new DOMException('Analysis cancelled.', 'AbortError'))
  }

  dispose() {
    this.releaseWorker()
    this.cache.clear()
  }

  private scheduleIdleRelease() {
    window.clearTimeout(this.idleTimer)
    if (this.worker && !this.pending) this.idleTimer = window.setTimeout(() => this.releaseWorker(), IDLE_RELEASE_MS)
  }

  private getWorker() {
    if (this.worker) return this.worker
    const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
    this.worker = worker
    worker.onmessage = ({ data }: MessageEvent<EngineResponse>) => {
      const pending = this.pending
      if (worker !== this.worker || !pending || data.id !== pending.id) return
      if (data.type === 'progress') {
        pending.onProgress?.(data.phase)
        return
      }

      this.takePending()
      this.scheduleIdleRelease()
      if (data.type === 'error') {
        pending.reject(new Error(data.message))
      } else if (data.result.fen !== pending.fen) {
        pending.reject(new Error('Stale analysis was rejected.'))
      } else {
        if (data.result.source !== 'approximate') {
          this.cache.set(pending.key, structuredClone(data.result))
          if (this.cache.size > CACHE_LIMIT) {
            const oldest = this.cache.keys().next().value
            if (oldest !== undefined) this.cache.delete(oldest)
          }
        }
        pending.resolve(data.result)
      }
    }
    worker.onerror = (event) => {
      event.preventDefault()
      if (worker === this.worker) this.resetWorker(new Error('The analysis worker stopped unexpectedly.'))
    }
    worker.onmessageerror = () => {
      if (worker === this.worker) this.resetWorker(new Error('The analysis worker returned unreadable data.'))
    }
    return worker
  }

  private resetWorker(error: Error) {
    window.clearTimeout(this.idleTimer)
    this.worker?.terminate()
    this.worker = null
    this.takePending()?.reject(error)
  }

  private takePending() {
    const pending = this.pending
    if (!pending) return null
    this.pending = null
    window.clearTimeout(pending.timer)
    pending.signal?.removeEventListener('abort', pending.abort)
    return pending
  }
}
