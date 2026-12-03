// Original procedural board materials, generated once per session in the browser: no image files to download or license.
export type Material = 'wood' | 'marble' | 'granite'

function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function noise(x: number, y: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function fbm(x: number, y: number, seed: number, octaves = 4) {
  let sum = 0, amplitude = 0.5, frequency = 1
  for (let i = 0; i < octaves; i++) { sum += amplitude * noise(x * frequency, y * frequency, seed + i); frequency *= 2; amplitude *= 0.5 }
  return sum / (1 - 0.5 ** octaves)
}

// Each square is shaded independently (offset by its index) so neighbouring squares look like separately cut pieces.
// Shaders return relief from -1 (darker) to 1 (lighter) only: the player's board colours stay theirs, the material adds grain.
const shaders: Record<Material, (u: number, v: number, square: number) => number> = {
  wood(u, v, square) {
    const warp = fbm(u * 2 + square, v * 9, 11) * 2.4
    const rings = 0.5 + 0.5 * Math.sin((u * 7 + warp + square * 0.73) * Math.PI * 2)
    const fibre = fbm(u * 60, v * 5 + square, 23, 3)
    return 0.55 - Math.min(1, rings * 0.65 + fibre * 0.45) * 1.1
  },
  marble(u, v, square) {
    const flow = Math.sin((u * 2.2 + v * 1.4 + fbm(u * 3 + square, v * 3, 31) * 4.5) * Math.PI)
    const vein = (1 - Math.abs(flow)) ** 14
    return (fbm(u * 4 + square, v * 4, 47) - 0.5) * 0.5 + vein * 0.9
  },
  granite(u, v, square) {
    const grain = hash(Math.floor(u * 160) + square * 997, Math.floor(v * 160), 61)
    return (fbm(u * 10 + square, v * 10, 59, 3) - 0.5) * 0.6 + (grain > 0.93 ? 0.9 : grain < 0.07 ? -0.9 : 0)
  },
}

const cache = new Map<Material, Promise<string>>()
const SIZE = 512

/** Object URL of a grey 8×8 relief map, blended over the board colours with mix-blend-mode: overlay. */
export function boardTexture(material: Material) {
  if (!cache.has(material)) cache.set(material, new Promise<string>((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const context = canvas.getContext('2d')
    if (!context) return reject(new Error('Canvas is unavailable.'))
    const image = context.createImageData(SIZE, SIZE)
    const cell = SIZE / 8
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const file = Math.floor(x / cell), row = Math.floor(y / cell)
      const grey = 128 + Math.max(-1, Math.min(1, shaders[material]((x % cell) / cell, (y % cell) / cell, row * 8 + file))) * 72
      const i = (y * SIZE + x) * 4
      image.data[i] = image.data[i + 1] = image.data[i + 2] = grey; image.data[i + 3] = 255
    }
    context.putImageData(image, 0, 0)
    canvas.toBlob((blob) => blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('Texture encoding failed.')), 'image/webp', 0.88)
  }))
  return cache.get(material)!
}
