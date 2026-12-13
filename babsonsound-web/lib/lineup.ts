// Lineup posters (layouts A to E): the data, the seeded random parts (torn paper edges and the name scatter) and the colors. Pure, so it is tested.
// The torn-edge algorithm is the graphic design thread's torn-edges.js, ported to TypeScript (same seed, same shape).

export type LineupStyle = 'torn-paper' | 'paste-up' | 'marquee' | 'photo-strip' | 'setlist'
/** Background tint for the wood (or photo). Mono is the default; there is no warm wood on Sound posters. */
export type LineupTint = 'mono' | 'green' | 'red'
export interface LineupSpec {
  style: LineupStyle
  headliners: string[]
  headlinerTime: string
  openersLabel: string
  openers: string[]
  details: { date: string; timePlace: string; url: string }
  tint: LineupTint
  /** Seeds the name tilts and nudges. A new seed reshuffles them; the same seed redraws the same poster. */
  seed: number
  /** Seeds the torn paper edges. "Reroll tear" picks a new one; the same seed gives the same tear on reload and in the export. */
  tearSeed: number
}
export const LINEUP_STYLES: [LineupStyle, string][] = [['torn-paper', 'A  Torn paper'], ['paste-up', 'B  Paste-up strips'], ['marquee', 'C  Marquee'], ['photo-strip', 'D  Photo and strip'], ['setlist', 'E  Setlist']]
export const MAX_HEADLINERS = 6
export const MAX_OPENERS = 5

export const newSeed = () => Math.floor(Math.random() * 2 ** 31)
export function mulberry32(a: number): () => number {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function defaultLineup(): LineupSpec {
  return {
    style: 'torn-paper',
    headliners: ['Ryan Scott', 'Harry Luo', 'Noah Clark', 'Almir Hajdarevic'], headlinerTime: '9:30pm',
    openersLabel: '8:30pm  With opening acts by', openers: ['Charlie Jennings', 'Mya Kelleher', 'Aditi Lagisetty & Riley Gonzalez'],
    details: { date: 'Wednesday, Dec 2nd', timePlace: "8:30–11pm, Rodger's Pub", url: 'babsonradio.com/events' },
    tint: 'mono', seed: 1, tearSeed: 1,
  }
}

/** Cleans what the editor typed: trims, drops empties, caps the counts. Never returns a non-array or an unknown style or tint. */
export function normalizeLineup(l: Partial<LineupSpec> | undefined): LineupSpec {
  const d = defaultLineup(), clean = (a: unknown, max: number) => (Array.isArray(a) ? a.map(x => String(x ?? '').trim()).filter(Boolean).slice(0, max) : [])
  return {
    style: LINEUP_STYLES.some(([k]) => k === l?.style) ? l!.style! : d.style,
    headliners: clean(l?.headliners ?? d.headliners, MAX_HEADLINERS), headlinerTime: (l?.headlinerTime ?? '').trim(),
    openersLabel: (l?.openersLabel ?? '').trim(), openers: clean(l?.openers ?? [], MAX_OPENERS),
    details: { date: (l?.details?.date ?? '').trim(), timePlace: (l?.details?.timePlace ?? '').trim(), url: (l?.details?.url ?? '').trim() },
    tint: l?.tint === 'green' || l?.tint === 'red' ? l.tint : 'mono',
    seed: Number.isFinite(l?.seed) ? (l!.seed as number) : d.seed, tearSeed: Number.isFinite(l?.tearSeed) ? (l!.tearSeed as number) : d.tearSeed,
  }
}

/** Colors by tint. Red tint: white kicker, near-black red names, dark red stars, off-white band. Never green with orange: the title shadow is black. */
export interface LineupColors { kicker: string; names: string; stars: string; band: string; bandInk: string; tintOverlay: string | null; photoTint: 'mono' | 'green' | 'onair' }
export function lineupColors(t: LineupTint): LineupColors {
  if (t === 'red') return { kicker: '#ffffff', names: '#3b0d06', stars: '#7a1a0e', band: '#f7f4ed', bandInk: '#2a0a05', tintOverlay: '#b52a14', photoTint: 'onair' }
  return { kicker: '#1FBF7F', names: '#0E3D1F', stars: '#0E5A2B', band: '#1FBF7F', bandInk: '#0b1a10', tintOverlay: t === 'green' ? '#0f8a4e' : null, photoTint: t === 'green' ? 'green' : 'mono' }
}

/** "Ryan Scott" becomes ['Ryan', 'Scott']; an entry with "&" wraps after the "&"; one word stays on one line. */
export function wrapName(name: string): string[] {
  const n = name.trim().replace(/\s+/g, ' ')
  const amp = n.indexOf('&')
  if (amp > 0 && amp < n.length - 1) return [n.slice(0, amp + 1).trim(), n.slice(amp + 1).trim()]
  const sp = n.indexOf(' ')
  return sp < 0 ? [n] : [n.slice(0, sp), n.slice(sp + 1)]
}

/** Per-name tilt (-4 to +4 degrees) and nudge (fractions of a name's size), seeded. */
export interface Scatter { deg: number; dx: number; dy: number }
export function scatter(count: number, seed: number): Scatter[] {
  const r = mulberry32(seed ^ 0x5bd1e995), out: Scatter[] = []
  for (let i = 0; i < count; i++) out.push({ deg: (r() * 2 - 1) * 4, dx: (r() * 2 - 1) * 0.06, dy: (r() * 2 - 1) * 0.06 })
  return out
}

/** Greedy flow of items with the given widths into rows no wider than maxW (items are separated by gap). Returns the indices in each row. */
export function flowRows(widths: number[], maxW: number, gap: number): number[][] {
  const rows: number[][] = []; let row: number[] = [], used = 0
  widths.forEach((w, i) => {
    const need = row.length ? gap + w : w
    if (row.length && used + need > maxW) { rows.push(row); row = []; used = 0 }
    used += row.length ? gap + w : w; row.push(i)
  })
  if (row.length) rows.push(row)
  return rows
}

// ---- torn edges
export interface TearOpts { seed?: number; amp?: number; top?: boolean; bottom?: boolean; left?: boolean; right?: boolean }
function edge(len: number, amp: number, r: () => number): [number, number][] {
  const pts: [number, number][] = []; let x = 0
  while (x < len) {
    const bite = r() < 0.12 ? 1.8 : 1, flat = r() < 0.15
    pts.push([x, flat && pts.length ? pts[pts.length - 1][1] : amp * (0.2 + 0.9 * r()) * bite])
    x += 14 + 20 * r()
  }
  pts.push([len, amp * (0.2 + 0.9 * r())])
  return pts
}
/** The outline of a torn piece of paper w x h, as points. Default: top and bottom torn, sides straight. The same seed gives the same shape. */
export function tornPoints(w: number, h: number, o: TearOpts = {}): [number, number][] {
  const r = mulberry32(o.seed ?? newSeed()), amp = o.amp ?? 26, on = (k: 'top' | 'bottom' | 'left' | 'right') => o[k] ?? (k === 'top' || k === 'bottom')
  const T = on('top') ? edge(w, amp, r) : [[0, 0], [w, 0]] as [number, number][]
  const R = on('right') ? edge(h, amp, r) : [[0, 0], [h, 0]] as [number, number][]
  const B = on('bottom') ? edge(w, amp, r) : [[0, 0], [w, 0]] as [number, number][]
  const L = on('left') ? edge(h, amp, r) : [[0, 0], [h, 0]] as [number, number][]
  const P: [number, number][] = []
  T.forEach(([x, d]) => P.push([x, d]))
  R.forEach(([y, d]) => P.push([w - d, y]))
  B.slice().reverse().forEach(([x, d]) => P.push([x, h - d]))
  L.slice().reverse().forEach(([y, d]) => P.push([d, y]))
  return P
}
export const tornCss = (w: number, h: number, o: TearOpts = {}) => `polygon(${tornPoints(w, h, o).map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`
