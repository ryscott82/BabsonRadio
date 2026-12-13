// Gentle brand notices for the poster maker: shown as small pop-ups the person can dismiss, each with a one-click fix where there is one.
// These never block anything. The hard refusals (logo missing, QR missing on print, logo under 30 px) stay in posterRules.ts.
import { effectiveColors, type PosterSpec } from './posterMaker.ts'
import { logoSize } from './posterRules.ts'
import { contrast, luminance } from './posterSuggest.ts'

export interface Notice { id: string; text: string; fix?: { label: string; apply: Partial<PosterSpec> } }
export type AdviceInput = Pick<PosterSpec, 'look' | 'colorway' | 'format' | 'layout' | 'texture' | 'tint' | 'inkColor' | 'accentColor' | 'shadowColor' | 'fonts' | 'moves'> & { hasPhoto: boolean }
/** Brightness (0 to 1, WCAG relative luminance) of the picture behind the title and the smaller text, measured from the drawn poster. */
export interface BgLum { title?: number; subtitle?: number }

const GREENS = ['#173d1c', '#0b6b47', '#1fbf7f', '#c4fc9c', '#70ee86']
const ORANGES = ['#ee5a24', '#dd6849']
const WARM_WOOD = ['oak-dark', 'oak-light']
export const isGreen = (hex: string) => GREENS.includes(hex.toLowerCase())
export const isOrange = (hex: string) => ORANGES.includes(hex.toLowerCase())

/** WCAG contrast of the text color against the picture behind it; the need is 3 for big text and 4.5 for smaller text. Returns null when it passes or can't be measured. */
export function contrastNotice(ink: string, bg: number | undefined, key: 'title' | 'subtitle'): Notice | null {
  if (bg === undefined) return null
  const need = key === 'title' ? 3 : 4.5, ratio = contrast(luminance(ink), bg)
  if (ratio >= need) return null
  const name = key === 'title' ? 'title' : 'smaller text'
  const cand = [['#ffffff', 'white'], ['#121211', 'black']] as const
  const [hex, word] = cand[0] && contrast(luminance(cand[0][0]), bg) >= contrast(luminance(cand[1][0]), bg) ? cand[0] : cand[1]
  const best = contrast(luminance(hex), bg)
  return {
    id: `contrast-${key}`,
    text: `The ${name} is hard to read on this background (${ratio.toFixed(1)} to 1, it needs ${need} to 1).`,
    fix: best >= need ? { label: `Make the text ${word}`, apply: { inkColor: hex } } : undefined,
  }
}

export function advise(sp: AdviceInput, bgLum?: BgLum): Notice[] {
  const out: Notice[] = []
  const col = effectiveColors(sp)
  for (const key of ['title', 'subtitle'] as const) {
    if (sp.layout === 'corners' || sp.layout === 'lineup') break
    const n = contrastNotice(col.ink, bgLum?.[key], key); if (n) { out.push(n); break }
  }
  if (logoSize(sp) === 'warn') out.push({ id: 'logo-small', text: 'The logo is small (under 40 px tall). It stays readable if the footer is bigger.', fix: { label: 'Make the logo bigger', apply: { moves: { ...sp.moves, footer: { dx: 0, dy: 0, scale: 1 } } } } })
  const greenParts = [col.ink, col.accent, col.shadow].some(isGreen) || (sp.hasPhoto && (sp.tint === 'green' || sp.tint === 'dark-green' || sp.tint === 'neon'))
  const orangeParts = [col.ink, col.accent, col.shadow].some(isOrange) || (sp.hasPhoto && sp.tint === 'onair')
  if (greenParts && orangeParts) {
    const fix: Partial<PosterSpec> = {}
    if (isOrange(col.ink)) fix.inkColor = null
    if (isOrange(col.accent)) fix.accentColor = null
    if (isOrange(col.shadow)) fix.shadowColor = null
    if (sp.hasPhoto && sp.tint === 'onair') fix.tint = 'mono'
    out.push({ id: 'green-orange', text: 'This poster uses green and orange together. Pick one or the other.', fix: { label: 'Keep the green, drop the orange', apply: fix } })
  }
  if (sp.look === 'sound' && !sp.hasPhoto && WARM_WOOD.includes(sp.texture)) out.push({ id: 'warm-wood', text: 'Sound posters use black, gray, green or red tinted backgrounds. Warm wood is for Radio.', fix: { label: 'Use black leather', apply: { texture: 'leather' } } })
  if (sp.layout !== 'lineup' && sp.fonts.text === 'brush-up') out.push({ id: 'font-text', text: 'Brush Up is a headline font. It is hard to read in small text.', fix: { label: 'Use Barlow for the text', apply: { fonts: { ...sp.fonts, text: 'barlow' } } } })
  if (sp.layout !== 'lineup' && sp.fonts.subtitle === 'brush-up' && sp.look !== 'sound') out.push({ id: 'font-subtitle', text: 'Brush Up is for the Sound title. Other lines read better in Barlow.', fix: { label: 'Use Barlow here', apply: { fonts: { ...sp.fonts, subtitle: 'barlow' } } } })
  return out
}
