import type { Prefs } from '../core/prefs.ts'

// Classic Wood is CC0 (Amatsuuu); the other packs are original lrnchess/Chess Mastery syntheses. See public/audio/NOTICE.txt.
export type BoardSound = 'move' | 'capture' | 'castle' | 'check' | 'promotion' | 'correct' | 'retry' | 'complete' | 'mate' | 'start' | 'finish' | 'great' | 'brilliant'
export const soundEvents: BoardSound[] = ['move', 'capture', 'castle', 'check', 'promotion', 'mate', 'start', 'finish', 'correct', 'retry', 'complete', 'great', 'brilliant']
const educational = new Set<BoardSound>(['correct', 'retry', 'complete', 'great', 'brilliant'])
const woodMoves = ['move-a', 'move-b', 'move-c']
let woodIndex = 0
let context: AudioContext | undefined
const decoded = new Map<string, Promise<AudioBuffer>>()

function sample(kind: BoardSound, pack: string) {
  if (kind === 'great' || kind === 'brilliant') return kind
  if (pack !== 'classic') return pack + '/' + kind
  if (kind === 'move') return woodMoves[woodIndex++ % woodMoves.length]
  if (kind === 'capture' || kind === 'promotion' || kind === 'retry') return kind
  return 'classic/' + kind
}

function decode(name: string, audio: AudioContext) {
  let request = decoded.get(name)
  if (!request) {
    request = fetch(import.meta.env.BASE_URL + 'audio/' + name + '.wav').then((response) => {
      if (!response.ok) throw new Error('Audio unavailable')
      return response.arrayBuffer()
    }).then((data) => audio.decodeAudioData(data)).catch((error: unknown) => { decoded.delete(name); throw error })
    decoded.set(name, request)
  }
  return request
}

/** Which sound a move makes, from its SAN and flags. */
export function soundForMove(move: { san: string; flags: string; captured?: string; promotion?: string }): BoardSound {
  if (move.san.endsWith('#')) return 'mate'
  if (move.flags.includes('k') || move.flags.includes('q')) return 'castle'
  if (move.promotion) return 'promotion'
  if (move.san.endsWith('+')) return 'check'
  return move.captured ? 'capture' : 'move'
}

/** The shared audio context, created on first use (browsers allow it after a user gesture). */
export function audioContext() {
  if (typeof window === 'undefined' || !window.AudioContext) return undefined
  return context ??= new AudioContext()
}

export function playSound(kind: BoardSound, sound: Prefs['sound']) {
  if (sound.pack === 'silent' || sound.volume <= 0 || sound.muted.includes(kind) || (educational.has(kind) && !sound.lessons)) return
  if (typeof window === 'undefined' || !window.AudioContext) return
  const audio = context ??= new AudioContext()
  void (async () => {
    if (audio.state === 'suspended') await audio.resume()
    const buffer = await decode(sample(kind, sound.pack), audio)
    const source = audio.createBufferSource(), gain = audio.createGain()
    gain.gain.value = Math.min(1, sound.volume) * (kind === 'brilliant' ? 0.74 : 0.86)
    source.buffer = buffer
    source.connect(gain).connect(audio.destination)
    source.start()
  })().catch(() => { /* sound is optional */ })
}
