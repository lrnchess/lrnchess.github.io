import { audioContext } from './sound.ts'

/**
 * Original synthesised thunder for Brilliant moves (no recordings, so nothing to license): a bright crack, a sub-bass
 * thump and a long filtered rumble. `calm` plays only a soft swell. Volume 0 to 1.
 */
export function thunder(volume: number, calm = false) {
  const audio = audioContext()
  if (!audio || volume <= 0) return
  void audio.resume().then(() => {
    const t = audio.currentTime + 0.01, out = audio.createGain()
    out.gain.value = Math.min(1, volume) * 0.9
    out.connect(audio.destination)
    const noise = (seconds: number) => {
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * seconds), audio.sampleRate), data = buffer.getChannelData(0)
      let brown = 0
      for (let i = 0; i < data.length; i++) { const white = Math.random() * 2 - 1; brown = (brown + 0.02 * white) / 1.02; data[i] = calm ? brown * 3.5 : white * 0.55 + brown * 3 }
      const source = audio.createBufferSource(); source.buffer = buffer; return source
    }
    const layer = (seconds: number, type: BiquadFilterType, from: number, to: number, peak: number, attack: number) => {
      const source = noise(seconds), filter = audio.createBiquadFilter(), gain = audio.createGain()
      filter.type = type; filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
      gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(peak, t + attack); gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
      source.connect(filter).connect(gain).connect(out); source.start(t); source.stop(t + seconds)
    }
    if (calm) { layer(1.6, 'lowpass', 600, 120, 0.5, 0.35); return }
    layer(0.35, 'highpass', 2400, 900, 0.9, 0.004)   // the crack
    layer(2.8, 'lowpass', 900, 70, 0.8, 0.06)        // the rumble
    const thump = audio.createOscillator(), gain = audio.createGain()
    thump.type = 'sine'; thump.frequency.setValueAtTime(95, t); thump.frequency.exponentialRampToValueAtTime(32, t + 0.6)
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.9, t + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
    thump.connect(gain).connect(out); thump.start(t); thump.stop(t + 0.75)
  }).catch(() => { /* sound is optional */ })
}

/** A short rising two-note chime for Great moves. */
export function chime(volume: number) {
  const audio = audioContext()
  if (!audio || volume <= 0) return
  void audio.resume().then(() => {
    const t = audio.currentTime + 0.01
    ;[659.25, 987.77].forEach((frequency, index) => {
      const osc = audio.createOscillator(), gain = audio.createGain(), start = t + index * 0.09
      osc.type = 'triangle'; osc.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(0.25 * Math.min(1, volume), start + 0.015); gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6)
      osc.connect(gain).connect(audio.destination); osc.start(start); osc.stop(start + 0.62)
    })
  }).catch(() => { /* sound is optional */ })
}

/**
 * End-of-game sounds, synthesised like the thunder: a warm rising chord for a win, two soft even tones for a
 * stalemate, and for a loss a quiet thunder strike, a falling minor line and the knock of the king tipping over.
 */
export function endSound(kind: 'win' | 'lose' | 'stalemate', volume: number) {
  const audio = audioContext()
  if (!audio || volume <= 0) return
  void audio.resume().then(() => {
    const now = audio.currentTime + 0.01, level = Math.min(1, volume)
    const tone = (frequency: number, start: number, seconds: number, peak: number, type: OscillatorType = 'sine', glide?: number, attack = 0.02) => {
      const osc = audio.createOscillator(), gain = audio.createGain(), t = now + start
      osc.type = type; osc.frequency.setValueAtTime(frequency, t)
      if (glide) osc.frequency.exponentialRampToValueAtTime(glide, t + seconds)
      gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(peak * level, t + attack); gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
      osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + seconds + 0.05)
    }
    // A wooden piece knocking on the board: a short band-passed burst with a falling body tone.
    const knock = (start: number, peak: number, pitch = 1) => {
      const t = now + start, buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.09), audio.sampleRate), data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 6)
      const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain()
      source.buffer = buffer; filter.type = 'bandpass'; filter.frequency.value = 1100 * pitch; filter.Q.value = 3; gain.gain.value = peak * level
      source.connect(filter).connect(gain).connect(audio.destination); source.start(t)
      tone(210 * pitch, start, 0.12, peak * 0.35, 'sine', 140 * pitch, 0.002)
    }
    if (kind === 'win') {
      tone(110, 0.3, 0.5, 0.2, 'sine', 55)
      knock(1.63, 0.4, 0.7); knock(1.78, 0.18, 0.75)
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { tone(f, 1.6 + i * 0.11, 1.6, 0.11, 'triangle'); tone(f * 2, 1.6 + i * 0.11, 0.9, 0.025) })
      ;[523.25, 659.25, 783.99].forEach((f) => tone(f, 2.1, 2.2, 0.06))
    } else if (kind === 'stalemate') {
      tone(392, 0.9, 2.4, 0.09, 'sine', undefined, 0.3); tone(587.33, 0.9, 2.4, 0.06, 'sine', undefined, 0.3); tone(392, 1.9, 1.8, 0.04, 'sine', undefined, 0.2)
    } else {
      window.setTimeout(() => thunder(volume * 0.2), 600)
      window.setTimeout(() => thunder(volume * 0.06, true), 2200)
      ;[440, 349.23, 293.66].forEach((f, i) => tone(f, 2.4 + i * 0.38, 1.5, 0.09, 'sine', undefined, 0.06)); tone(146.83, 3.2, 2.4, 0.08, 'sine', undefined, 0.2)
      knock(3.05, 0.45, 0.6); knock(3.2, 0.18, 0.65)
    }
  }).catch(() => { /* sound is optional */ })
}
