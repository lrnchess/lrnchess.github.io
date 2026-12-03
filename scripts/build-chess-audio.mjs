import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const output = new URL('../public/audio/', import.meta.url)
const rate = 24000
const tau = Math.PI * 2
const events = {
  move: { hits:[0], size:.85, duration:.088 },
  capture: { hits:[0,.033], size:1.16, duration:.136 },
  castle: { hits:[0,.076], size:.91, duration:.171 },
  check: { hits:[0], size:1.05, duration:.119, notes:[660] },
  promotion: { hits:[0], size:1, duration:.203, notes:[554, 831] },
  correct: { hits:[0], size:.87, duration:.165, notes:[698, 880] },
  retry: { hits:[0,.050], size:.66, duration:.147, notes:[359, 294] },
  complete: { hits:[0,.090], size:.90, duration:.289, notes:[524, 659, 784] },
  mate: { hits:[0,.086], size:1.23, duration:.257, notes:[392, 330, 262] },
  start: { hits:[0,.047], size:.76, duration:.16, notes:[440, 554] },
  finish: { hits:[0,.1], size:.93, duration:.257, notes:[659, 523, 392] },
}
const sine = (hz, t) => Math.sin(tau * hz * t)
const envelope = (t, attack, decay) => (1 - Math.exp(-t / attack)) * Math.exp(-t / decay)
function chime(notes, t, offset = .035, interval = .049, strength = .55) {
  return notes.reduce((sum, hz, i) => {
    const time = t - offset - i * interval
    return time < 0 ? sum : sum + strength * envelope(time, .004, .056) * (
      .78 * sine(hz, time) + .17 * sine(hz * 2, time) + .05 * sine(hz * 3, time))
  }, 0)
}
function solid(t, noise, weight) {
  // Dense composite: bright contact and two rapidly damped body resonances.
  // The contact uses mostly low-passed noise: a weighted wooden piece, not a bright click.
  return weight * (.3 * noise * envelope(t, .0006, .0022) +
    .38 * sine(415, t) * envelope(t, .0013, .021) +
    .31 * sine(1010, t) * envelope(t, .0009, .009) +
    .24 * sine(184, t) * envelope(t, .0016, .027))
}
function felt(t, noise, weight) {
  // Felt-covered piece: broad low body with a soft shuttle of felt fibres.
  return weight * (.55 * sine(155, t) * envelope(t, .0046, .024) +
    .31 * sine(253, t) * envelope(t, .004, .028) +
    .23 * noise * envelope(t, .0034, .011))
}
function stone(t, noise, weight) {
  // Marble on marble: a hard click and short, bright, inharmonic stone modes over a small board thud.
  return weight * (.7 * noise * envelope(t, .0003, .0016) +
    .42 * sine(1730, t) * envelope(t, .0004, .0062) +
    .33 * sine(2870, t) * envelope(t, .0003, .0041) +
    .22 * sine(4320, t) * envelope(t, .0002, .0029) +
    .13 * sine(6150, t) * envelope(t, .0002, .0019) +
    .27 * sine(212, t) * envelope(t, .0011, .0085))
}
// Band-limited square wave (odd harmonics) so 8-bit tones stay round instead of harsh.
const square = (hz, t) => sine(hz, t) + sine(hz * 3, t) / 3 + sine(hz * 5, t) / 5 + sine(hz * 7, t) / 7
function retro(t, notes, sweep) {
  return notes.reduce((sum, hz, j) => {
    const time = t - j * .062
    if (time < 0 || time > .058) return sum
    const pitch = hz * (1 + sweep * Math.exp(-time / .012))
    return sum + .5 * square(pitch, time) * (time < .05 ? 1 : (.058 - time) / .008)
  }, 0)
}
function electronic(t, notes) {
  return notes.reduce((sum, hz, j) => {
    const time = t - j * .045
    return time < 0 ? sum : sum + envelope(time, .003, .035) * (
      .77 * sine(hz, time) + .23 * sine(hz * 2, time) * Math.exp(-time / .019))
  }, 0)
}
function addRoom(samples) {
  const taps = [[.011, .2], [.017, .14], [.026, .09], [.037, .05]]
  const out = Float64Array.from(samples)
  for (const [delay, gain] of taps) {
    const offset = Math.round(delay * rate)
    let low = 0
    for (let i = offset; i < out.length; i++) { low += .35 * (samples[i - offset] - low); out[i] += gain * low }
  }
  return out
}
function writeCue(file, duration, signal, peak = .58, room = false) {
  let seed = 0x7d39b801
  let smooth = 0
  let dc = 0
  const samples = Float64Array.from({ length: Math.round(duration * rate) }, (_, i) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = seed / 0x80000000 - 1
    smooth += .085 * (noise - smooth)
    const raw = signal(i / rate, noise, smooth)
    dc += .0035 * (raw - dc)
    return (raw - dc) * Math.min(1, (duration - i / rate) / .018)
  })
  const shaped = room ? addRoom(samples) : samples
  let max = 0
  for (const sample of shaped) max = Math.max(max, Math.abs(sample))
  const wav = Buffer.alloc(44 + samples.length * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34)
  wav.write('data', 36); wav.writeUInt32LE(samples.length * 2, 40)
  for (const [i, sample] of shaped.entries()) wav.writeInt16LE(Math.round(sample * peak / max * 32767), 44 + i * 2)
  writeFileSync(new URL(file + '.wav', output), wav)
}
for (const pack of ['tournament', 'soft', 'marble', 'digital', 'retro']) {
  mkdirSync(new URL(pack + '/', output), { recursive:true })
  for (const [event, spec] of Object.entries(events)) {
    const electronicNotes = spec.notes ?? ({ move:[587], capture:[392, 294], castle:[440, 587] })[event]
    writeCue(pack + '/' + event, spec.duration, (t, noise, smooth) => {
      if (pack === 'digital') return electronic(t, electronicNotes)
      if (pack === 'retro') return retro(t, spec.notes ?? ({ move:[523], capture:[392, 262], castle:[392, 523] })[event], event === 'capture' ? -.35 : .25)
      const impact = spec.hits.reduce((sum, hit, index) => {
        if (t < hit) return sum
        const hitWeight = spec.size * (index ? .62 : 1)
        return sum + (pack === 'tournament' ? solid(t - hit, .35 * noise + 1.4 * smooth, hitWeight) : pack === 'marble' ? stone(t - hit, noise, hitWeight) : felt(t - hit, smooth, hitWeight))
      }, 0)
      const milestone = ['check','promotion','correct','retry','complete','mate','start','finish'].includes(event)
      return impact + (milestone ? chime(spec.notes, t, .030, .047, pack === 'soft' ? .19 : .25) : 0)
    }, pack === 'soft' ? .43 : pack === 'retro' ? .42 : .58, ['tournament', 'soft', 'marble'].includes(pack))
  }
}
writeCue('great', .26, (t, noise) => solid(t, noise, .66) + chime([659, 880, 1109], t), .58)
writeCue('brilliant', .91, (t, noise, smooth) => {
  const crack = .63 * noise * envelope(t, .001, .008) + .34 * (noise - smooth) * envelope(t, .0016, .028)
  const body = .82 * sine(92 - 29 * t, t) * envelope(t, .014, .155) +
    .48 * sine(137 - 33 * t, t) * envelope(t, .008, .22)
  const roll = 1.25 * smooth * envelope(t, .031, .25) * (.79 + .21 * sine(8, t))
  const air = chime([440, 659], t, .115, .085, .12)
  return crack + body + roll + air
}, .69)

const wood = Object.fromEntries(['move-a','move-b','move-c','capture','promotion','retry'].map(name => {
  const wav = readFileSync(new URL(name + '.wav', output))
  if (wav.readUInt32LE(24) !== rate || wav.readUInt16LE(22) !== 1 || wav.toString('ascii', 36, 40) !== 'data') {
    throw new Error('Unsupported Classic Wood sample ' + name)
  }
  return [name, wav]
}))
mkdirSync(new URL('classic/', output), { recursive:true })
const woodenEvents = {
  castle:[['move-a',0,1],['move-b',.075,.62]],
  check:[['move-c',0,1],['retry',.047,.25]],
  correct:[['move-b',0,.57],['move-c',.067,.31]],
  complete:[['move-c',0,.63],['move-b',.09,.57]],
  mate:[['capture',0,.78],['promotion',.105,.43]],
  start:[['move-b',0,.71],['move-c',.072,.42]],
  finish:[['capture',0,.73],['move-b',.093,.47]],
}
for (const [name, taps] of Object.entries(woodenEvents)) {
  writeCue('classic/' + name, .25, t => taps.reduce((sum, [sample, delay, strength]) => {
    const offset = Math.floor((t - delay) * rate) * 2 + 44
    return offset < 44 || offset + 1 >= wood[sample].length ? sum : sum + strength * wood[sample].readInt16LE(offset) / 32768
  }, 0))
}
