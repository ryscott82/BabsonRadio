// The suggestions engine: fixed rules, no learning. It looks at the poster and offers fixes the person can apply with one click.
import type { Colorway, Format, Layout, Look, PosterSpec, Tint } from './posterMaker.ts'

export const ONAIR = '#e8462b', IVORY = '#f7f4ed', BLACK = '#121211'
export interface Suggestion { id: string; text: string; apply?: Partial<PosterSpec> }
export interface SuggestInput {
  look: Look; colorway: Colorway; format: Format; layout: Layout; hasPhoto: boolean; tint: Tint; inkColor: string | null; accentColor: string | null
  title: string; body: string; blockType: string; infoLabels: string[]; cornersFilled: boolean; hasEvent: boolean
  /** The median brightness (0 to 1, as WCAG relative luminance) of the picture behind each piece of text, measured from the drawn poster. */
  bgLum?: { title?: number; subtitle?: number }
}

const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
export const luminance = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) }
export const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
/** The text color a look uses when no color is picked. */
export const defaultInk = (look: Look, cw: Colorway) => (cw === 'mono' ? '#000000' : cw === 'white' ? '#141513' : look === 'studio' ? '#e3e7ec' : IVORY)

export function suggest(i: SuggestInput): Suggestion[] {
  const out: Suggestion[] = []
  const ink = i.inkColor ?? defaultInk(i.look, i.colorway), inkL = luminance(ink)
  if (!i.hasEvent) out.push({ id: 'event', text: 'Pick the event this poster is for, or type a new one. The date and time on the poster come from it.' })
  // low contrast: title needs 3 to 1, smaller text 4.5 to 1
  for (const [key, need, name] of [['title', 3, 'title'], ['subtitle', 4.5, 'smaller text']] as const) {
    const bg = i.bgLum?.[key]
    if (bg === undefined || i.layout === 'corners') continue
    const ratio = contrast(inkL, bg)
    if (ratio >= need) continue
    const best = contrast(luminance(IVORY), bg) >= contrast(luminance(BLACK), bg) ? IVORY : BLACK
    const bestRatio = contrast(luminance(best), bg)
    out.push(bestRatio >= need
      ? { id: `contrast-${key}`, text: `The ${name} is hard to read on this background (${ratio.toFixed(1)} to 1). Switch the text to ${best === IVORY ? 'ivory' : 'black'} (${bestRatio.toFixed(1)} to 1).`, apply: { inkColor: best } }
      : { id: `contrast-${key}`, text: `The ${name} is hard to read on this background (${ratio.toFixed(1)} to 1). Darken or lighten the photo, or pick a stronger tint.` })
    break // one contrast note is enough
  }
  // mostly red elements: tint the photo red; red tint: make the accent match
  const picked = [i.inkColor, i.accentColor].filter((c): c is string => !!c)
  const reds = picked.filter(c => c === ONAIR).length
  if (i.hasPhoto && i.tint !== 'onair' && reds > 0 && reds === picked.length) out.push({ id: 'red-tint', text: 'The colors on this poster are mostly red. Tint the photo red to match.', apply: { tint: 'onair' } })
  if (i.hasPhoto && i.tint === 'onair' && reds === 0 && !i.accentColor) out.push({ id: 'red-accent', text: 'The photo is tinted red. Make the accent red too so it ties together.', apply: { accentColor: ONAIR } })
  const words = i.title.replace(/\n/g, ' ').split(/\s+/).filter(Boolean).length
  if (words > 4) out.push({ id: 'title-long', text: `The title is ${words} words. Four or fewer reads fastest.` })
  if (i.body.length > 120) out.push({ id: 'body-long', text: 'The extra words are long for a poster. Put the detail in the caption.' })
  if (i.layout === 'corners' && !i.cornersFilled) out.push({ id: 'corners-empty', text: 'The corners layout needs its date and time lines. Pick an event to fill them in.' })
  if (i.layout !== 'corners' && i.hasEvent && !i.infoLabels.some(l => /^(when|date|time)/i.test(l.trim())) && i.blockType !== 'info') out.push({ id: 'no-when', text: 'Add the date and time so people know when it is. Switch the boxes to Details.', apply: undefined })
  if (i.layout !== 'corners' && i.hasEvent && i.blockType === 'info' && !i.infoLabels.some(l => /^(when|date|time)/i.test(l.trim()))) out.push({ id: 'no-when', text: 'None of the detail boxes say when. Add a When or Time box.' })
  return out
}
