/** WCAG contrast ratio between two #rrggbb colours (1 to 21). */
export function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

export const isHex = (text: unknown): text is string => typeof text === 'string' && /^#[0-9a-f]{6}$/i.test(text)

/** #rrggbb to hue (0-360), saturation and lightness (0-1). */
export function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  if (!d) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

export function fromHsl(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
  const channel = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0')
  return '#' + channel(0) + channel(8) + channel(4)
}

/**
 * A whole owl from one colour: body, belly, face disc, outline. Lightness is held in a band so the face and belly
 * always read lighter than the body and the closed eyes (drawn in the outline colour) stay sharp on the face.
 */
export function owlPalette(main: string): [string, string, string, string] {
  const [h, s, l] = toHsl(main)
  const body = Math.min(0.7, Math.max(0.22, l))
  // Floors keep the face light enough on very dark owls; ceilings keep it from washing out on pale ones.
  const belly = Math.min(Math.max(body + 0.3, 0.6), 0.9), disc = Math.min(Math.max(body + 0.4, 0.74), 0.95)
  return [fromHsl(h, s, body), fromHsl(h, s * 0.55, belly), fromHsl(h, s * 0.4, disc), fromHsl(h, Math.min(s, 0.45), 0.11)]
}

/** Lighter and darker versions of a colour for a soft highlight and shadow. */
export const shades = (hex: string) => { const [h, s, l] = toHsl(hex); return [fromHsl(h, s, Math.min(l + 0.1, 0.92)), fromHsl(h, s, Math.max(l - 0.13, 0.06))] as const }
