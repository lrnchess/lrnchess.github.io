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
