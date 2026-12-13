// The universal accent color: one choice (mono, green or orange) that drives the shadows, bands, labels and the photo tints together,
// so a poster can never end up with, say, orange accents over a purple photo.
import type { Colorway, PosterSpec, Tint } from './posterMaker.ts'

export type AccentId = 'mono' | 'green' | 'orange' | `#${string}`
export const GREEN_HEX = '#1fbf7f', ORANGE_HEX = '#ee5a24', MONO_DARK = '#d4d4d4', MONO_LIGHT = '#121211'
export const ACCENTS: { id: AccentId; name: string; tint: Tint }[] = [
  { id: 'mono', name: 'Mono black', tint: 'mono' }, { id: 'green', name: 'Green', tint: 'green' }, { id: 'orange', name: 'Orange', tint: 'onair' },
]
/** The other brand colors (the Library colors) a person can pick as the accent; the id is the color itself. */
export const EXTRA_ACCENTS: { id: AccentId; name: string; tint: Tint }[] = [
  ['News pink', '#da4882'], ['Talk coral', '#dd6849'], ['Music yellow', '#c4bd3d'], ['Interview blue', '#4a97d4'], ['Podcast purple', '#ac68d1'],
].map(([name, hex]) => ({ id: hex as AccentId, name, tint: hex as Tint }))
export const accentHex = (id: AccentId, cw: Colorway) => (id.startsWith('#') ? id : id === 'green' ? GREEN_HEX : id === 'orange' ? ORANGE_HEX : cw === 'dark' ? MONO_DARK : MONO_LIGHT)

/** Everything one accent choice changes: the accent and shadow colors and both photo tints. */
export function accentPatch(id: AccentId, cw: Colorway): Pick<PosterSpec, 'accentColor' | 'shadowColor' | 'tint' | 'cardTint'> {
  const tint = [...ACCENTS, ...EXTRA_ACCENTS].find(a => a.id === id)!.tint
  return { accentColor: accentHex(id, cw), shadowColor: null, tint, cardTint: tint }
}
/** Which accent the poster uses now (from its accent color); null when it holds something else. */
export function accentOf(accent: string): AccentId | null {
  const a = accent.toLowerCase()
  if (a === ORANGE_HEX) return 'orange'
  if (a === GREEN_HEX || a === '#2fa36f') return 'green'
  const extra = EXTRA_ACCENTS.find(x => x.id === a); if (extra) return extra.id
  if (a === MONO_DARK || a === MONO_LIGHT || a === '#000000') return 'mono'
  return null
}
