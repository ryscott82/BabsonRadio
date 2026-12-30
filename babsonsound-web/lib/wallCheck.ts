/**
 * A lenient check of the club wall color against the club lights (Ryan, Dec 28: catch the ugly combinations, especially white walls).
 * The wall normally takes the cover's own background. It only changes when that clearly looks wrong:
 *  - a white or near-white wall (it glares and washes the lights out) becomes a deep tint of the cover's light color;
 *  - a pale wall becomes a darker version of itself;
 *  - a strong wall whose hue fights the main light (close to opposite on the color wheel, both saturated) is muted and darkened.
 * Everything else passes as it is.
 */

type Hsl = { h: number; s: number; l: number }

export function parseColor(c: string): Hsl | null {
  const hex = /^#?([0-9a-f]{6})$/i.exec(c.trim())
  if (hex) {
    const n = parseInt(hex[1], 16)
    return rgbToHsl((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
  }
  const hsl = /^hsl\((\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\)$/.exec(c.trim())
  if (hsl) return { h: Number(hsl[1]) % 360, s: Number(hsl[2]) / 100, l: Number(hsl[3]) / 100 }
  return null
}

function rgbToHsl(r: number, g: number, b: number): Hsl {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2
  if (d === 0) return { h: 0, s: 0, l }
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60
  return { h, s, l }
}

export function hslHex({ h, s, l }: Hsl): string {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }
  return '#' + [f(0), f(8), f(4)].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')
}

const gap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }

/** The wall color to use, as "#rrggbb". `lights` are the club LED colors (strongest first). */
export function checkWall(wall: string, lights: string[]): string {
  const w = parseColor(wall)
  if (!w) return wall
  const led = lights.map(parseColor).find((c): c is Hsl => !!c && c.s > 0.15)
  // white walls: a deep tint of the main light (or a neutral charcoal when the lights have no color)
  if (w.l > 0.86 || (w.l > 0.78 && w.s < 0.2)) return led ? hslHex({ h: led.h, s: 0.35, l: 0.22 }) : '#2a2a2e'
  // pale walls keep their hue, just darker
  if (w.l > 0.7) return hslHex({ h: w.h, s: Math.min(w.s, 0.55), l: 0.4 })
  // a loud wall against an opposite loud light
  if (led && w.s > 0.55 && w.l > 0.2 && led.s > 0.5 && gap(w.h, led.h) > 140) return hslHex({ h: w.h, s: 0.3, l: Math.min(w.l, 0.3) })
  return hslHex(w)
}
