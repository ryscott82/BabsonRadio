// The Shuffle button: picks a fresh, on-brand combination of look, colors, layout, background, tint, font and small nudges.
// Pure (no canvas), so it can be tested. The page loads the background it names.
import type { Colorway, FontChoice, Layout, LayerId, LayerMove, Look, PosterSpec, TextureName, Tint } from './posterMaker.ts'

export const ONAIR_HEX = '#e8462b'
export const BRAND_GREEN = '#2fa36f'
export const BRAND_LIGHT_GREEN = '#c4fc9c'
export const BRAND_DARK_GREEN = '#173d1c'
export const BRAND_IVORY = '#f7f4ed'
export const BRAND_BLACK = '#121211'
/** The brand colors people can pick for text and accents. On Air red/orange is allowed everywhere. */
export const BRAND_COLORS: { name: string; hex: string }[] = [
  { name: 'Ivory', hex: BRAND_IVORY }, { name: 'Black', hex: BRAND_BLACK }, { name: 'Dark green', hex: BRAND_DARK_GREEN },
  { name: 'Green', hex: BRAND_GREEN }, { name: 'Light green', hex: BRAND_LIGHT_GREEN }, { name: 'On Air red', hex: ONAIR_HEX },
]

export type Background = { kind: 'none' } | { kind: 'backdrop'; id: string } | { kind: 'stock'; id: string }
export interface Shuffled { patch: Partial<PosterSpec>; background: Background }

const pick = <T,>(rng: () => number, a: readonly T[]): T => a[Math.floor(rng() * a.length) % a.length]
const weighted = <T,>(rng: () => number, a: readonly [T, number][]): T => {
  const total = a.reduce((s, x) => s + x[1], 0); let r = rng() * total
  for (const [v, w] of a) { if ((r -= w) < 0) return v }
  return a[a.length - 1][0]
}
const range = (rng: () => number, lo: number, hi: number) => lo + (hi - lo) * rng()
const round = (n: number) => Math.round(n * 1000) / 1000

const TEXTURES: TextureName[] = ['leather', 'leather-green', 'oak-dark', 'oak-light', 'metal-night', 'metal-day', 'ceramic', 'paper']
const FONTS: FontChoice[] = ['auto', 'barlow', 'casey', 'mixed']
const LAYOUTS: Layout[] = ['stack', 'centered', 'bottom']
const TINTS: Tint[] = ['green', 'dark-green', 'black', 'neon', 'onair', 'mono']

/** `backdrops` and `stock` are the ids that can be picked; `rng` is for tests. */
export function shuffleSpec(sp: PosterSpec, opts: { backdrops: string[]; stock: string[]; rng?: () => number }): Shuffled {
  const rng = opts.rng ?? Math.random
  const look: Look = pick(rng, ['sound', 'radio', 'studio'] as const)
  const colorway: Colorway = weighted<Colorway>(rng, [['dark', 6], ['white', 3], ['mono', 1.5]])
  const bgKind = weighted<'none' | 'backdrop' | 'stock'>(rng, [['none', 3], ['backdrop', 3], ['stock', opts.stock.length ? 3 : 0]])
  const background: Background = bgKind === 'none' || (bgKind === 'backdrop' && !opts.backdrops.length) ? { kind: 'none' }
    : bgKind === 'backdrop' ? { kind: 'backdrop', id: pick(rng, opts.backdrops) } : { kind: 'stock', id: pick(rng, opts.stock) }
  const hasPhoto = background.kind !== 'none'
  const canCorners = !!(sp.corners.date || sp.corners.time || sp.corners.bottomLeft || sp.corners.bottomRight)
  const layouts: Layout[] = hasPhoto && canCorners ? [...LAYOUTS, 'corners'] : LAYOUTS
  const accentChoices = colorway === 'dark' ? [null, null, ONAIR_HEX, BRAND_LIGHT_GREEN] : colorway === 'white' ? [null, null, ONAIR_HEX, BRAND_GREEN] : [null]
  const move = (maxDx: number, maxDy: number, lo: number): LayerMove => ({ dx: round(range(rng, -maxDx, maxDx)), dy: round(range(rng, -maxDy, maxDy)), scale: round(range(rng, lo, 1)) })
  const moves: Partial<Record<LayerId, LayerMove>> = {}
  if (rng() < 0.5) moves.title = move(0.03, 0.02, 0.88)
  if (rng() < 0.4) moves.subtitle = move(0.03, 0.02, 0.9)
  return {
    background,
    patch: {
      look, colorway, layout: pick(rng, layouts), font: pick(rng, FONTS),
      texture: pick(rng, TEXTURES), tint: pick(rng, TINTS), strength: round(range(rng, 0.7, 1)),
      accentColor: pick(rng, accentChoices), inkColor: null,
      tilt: rng() < 0.7, beaver: look !== 'sound' && rng() < 0.6,
      eq: look === 'radio' && rng() < 0.5,
      effects: weighted<PosterSpec['effects']>(rng, [[{ blur: 0, compress: 0, noise: 0 }, 6], [{ blur: 0.15, compress: 0.35, noise: 0.1 }, 1], [{ blur: 0.3, compress: 0.55, noise: 0.4 }, 1]]),
      moves,
    },
  }
}
