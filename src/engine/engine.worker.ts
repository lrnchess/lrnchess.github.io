/// <reference lib="webworker" />

import type { Chess } from 'chess.js'
import { loadPosition } from '../chess/rules.ts'
import { approximateEvaluation, replayVariation, terminalScore } from './position.ts'
import { INIT_TIMEOUT_MS, MULTI_PV } from './types.ts'
import type { AnalysisResult, EngineRequest, EngineResponse, SearchRequest } from './types.ts'
import { parseBestMove, parseInfo, Variations } from './uci.ts'

const scope = self as unknown as DedicatedWorkerGlobalScope
const STOP_TIMEOUT_MS = 750
const HASH_MB = 32

type Job = { request: SearchRequest; game: Chess }
type Search = Job & { expectedLines: number; variations: Variations }
type Phase = 'idle' | 'uci' | 'ready' | 'searching' | 'stopping'

let engine: Worker | null = null
let phase: Phase = 'idle'
let queued: Job | null = null
let active: Search | null = null
let timer: number | undefined
let configuredMultiPv = MULTI_PV

function send(message: EngineResponse) {
  scope.postMessage(message)
}

function report(job: Job, result: AnalysisResult) {
  send({ type: 'result', id: job.request.id, result })
}

function resetEngine() {
  scope.clearTimeout(timer)
  engine?.terminate()
  engine = null
  active = null
  phase = 'idle'
  configuredMultiPv = MULTI_PV
}

function engineFailed(warning: string) {
  const job = phase === 'stopping' ? null : active ?? queued
  if (job === queued) queued = null
  resetEngine()
  if (job) report(job, approximateEvaluation(job.request.fen, job.game, warning))
  startQueued()
}

function startQueued() {
  if (!queued || phase !== 'idle') return
  const job = queued
  const { request, game } = job
  const score = terminalScore(game)
  if (score) {
    queued = null
    report(job, { fen: request.fen, source: 'rules', score, lines: [], bestMove: null, reachedDepth: 0 })
    return
  }

  if (!engine) {
    phase = 'uci'
    send({ type: 'progress', id: request.id, phase: 'loading' })
    try {
      const worker = new Worker(request.engineUrl)
      engine = worker
      worker.onmessage = (event: MessageEvent<unknown>) => {
        if (engine !== worker || typeof event.data !== 'string') return
        for (const line of event.data.split(/\r?\n/)) {
          if (engine !== worker) break
          handleUci(line.trim())
        }
      }
      worker.onerror = (event) => {
        event.preventDefault()
        if (engine === worker) engineFailed('Stockfish failed to load or stopped unexpectedly.')
      }
      worker.onmessageerror = () => {
        if (engine === worker) engineFailed('Stockfish returned unreadable data.')
      }
      timer = scope.setTimeout(() => engineFailed('Stockfish initialization timed out.'), INIT_TIMEOUT_MS)
      worker.postMessage('uci')
    } catch {
      engineFailed('Stockfish could not start in this browser.')
    }
    return
  }

  queued = null
  active = {
    ...job,
    expectedLines: Math.min(request.multiPv, game.moves().length),
    variations: new Variations(),
  }
  phase = 'searching'
  send({ type: 'progress', id: request.id, phase: 'searching' })
  timer = scope.setTimeout(() => engineFailed('Stockfish search timed out. Try a lower depth.'), request.timeoutMs)
  if (configuredMultiPv !== request.multiPv) {
    configuredMultiPv = request.multiPv
    engine.postMessage('setoption name MultiPV value ' + configuredMultiPv)
  }
  engine.postMessage('position fen ' + game.fen())
  engine.postMessage('go depth ' + request.depth)
}

function handleUci(line: string) {
  if (line.startsWith('info string CRITICAL ERROR')) {
    engineFailed('Stockfish could not analyze this position.')
    return
  }
  if (phase === 'uci' && line === 'uciok') {
    phase = 'ready'
    engine?.postMessage('setoption name Hash value ' + HASH_MB)
    engine?.postMessage('setoption name MultiPV value ' + MULTI_PV)
    engine?.postMessage('isready')
    return
  }
  if (phase === 'ready' && line === 'readyok') {
    scope.clearTimeout(timer)
    phase = 'idle'
    startQueued()
    return
  }
  if (!active) return

  const bestMove = parseBestMove(line)
  if (phase === 'stopping') {
    // Only bestmove drains a stopped search. readyok can arrive while it is still running.
    if (bestMove !== undefined) finishSearch()
    return
  }
  if (bestMove === undefined) {
    const info = parseInfo(line, active.game.turn() === 'w' ? 'white' : 'black')
    if (info) active.variations.add(info)
    return
  }

  const search = active
  const { fen } = search.request
  try {
    const variations = bestMove ? search.variations.getBest(bestMove, search.expectedLines) : []
    if (!variations.length) throw new Error('No complete Stockfish result')
    report(search, {
      fen, bestMove, source: 'stockfish',
      score: variations[0].score, reachedDepth: variations[0].depth,
      lines: variations.map((line) => ({ rank: line.rank, score: line.score, steps: replayVariation(fen, line.moves) })),
    })
  } catch {
    report(search, approximateEvaluation(fen, search.game, 'Stockfish returned incomplete analysis.'))
  }
  finishSearch()
}

function finishSearch() {
  scope.clearTimeout(timer)
  active = null
  phase = 'idle'
  startQueued()
}

function stopSearch() {
  if (phase !== 'searching') return
  phase = 'stopping'
  scope.clearTimeout(timer)
  timer = scope.setTimeout(() => {
    resetEngine()
    startQueued()
  }, STOP_TIMEOUT_MS)
  engine?.postMessage('stop')
}

scope.onmessage = ({ data }: MessageEvent<EngineRequest>) => {
  if (data.type === 'cancel') {
    if (queued?.request.id === data.id) queued = null
    if (active?.request.id === data.id) stopSearch()
    return
  }

  try {
    queued = { request: data, game: loadPosition(data.fen) }
  } catch {
    send({ type: 'error', id: data.id, message: 'The position is invalid.' })
    return
  }
  if (phase === 'searching') stopSearch()
  if (phase === 'uci' || phase === 'ready') send({ type: 'progress', id: data.id, phase: 'loading' })
  startQueued()
}
