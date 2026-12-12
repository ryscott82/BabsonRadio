// The poster rules from the brand guidelines (R-3, R-3b): every poster carries the Babson Sound logo, and every print poster carries a QR code
// that opens babsonradio.com. Both live in the poster's footer, so the footer cannot be hidden, shrunk to nothing or moved off the page.
// Pure (no canvas), so the rules are tested. The poster maker refuses to download, publish or post while any of these is broken.
import type { Hit, PosterSpec } from './posterMaker.ts'

export const QR_BASE = 'https://babsonradio.com/qr1'
/** The footer may not be scaled below this (the logo would be too small to read). */
export const MIN_FOOTER_SCALE = 0.6

/** A short code for an event, used as /qr1?e=<code> so scans can be counted per poster. */
export const eventSlug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

/** Where a print poster's QR code points: the staff's own address if they typed one, otherwise /qr1 (with the event's code when known). */
export function qrTarget(sp: Pick<PosterSpec, 'qrUrl'> & { qrEvent?: string }): string {
  const own = sp.qrUrl.trim()
  if (own) return own
  return sp.qrEvent ? `${QR_BASE}?e=${encodeURIComponent(sp.qrEvent)}` : QR_BASE
}

const isOurSite = (u: string) => {
  try { const x = new URL(u); return x.protocol === 'https:' && (x.hostname === 'babsonradio.com' || x.hostname === 'www.babsonradio.com') } catch { return false }
}

/** Why this poster may not be exported or published yet. Empty means it may. `hits`, `w` and `h` come from the last drawing. */
export function exportBlockers(sp: Pick<PosterSpec, 'format' | 'hidden' | 'moves' | 'qrUrl'> & { qrEvent?: string }, hits: Hit[], w: number, h: number): string[] {
  const out: string[] = []
  if (sp.hidden?.footer) out.push('The logo is hidden. Every poster carries the Babson Sound logo: bring the footer back.')
  else {
    const f = hits.find(x => x.id === 'footer')
    if (!f) out.push('The Babson Sound logo is not on the poster yet.')
    else if (f.x < -2 || f.y < -2 || f.x + f.w > w + 2 || f.y + f.h > h + 2) out.push('The logo is partly off the page. Move the footer back onto the poster.')
  }
  if ((sp.moves?.footer?.scale ?? 1) < MIN_FOOTER_SCALE) out.push('The logo is too small. Make the footer bigger.')
  if (sp.format === 'print' && !isOurSite(qrTarget(sp))) out.push('Print posters need a QR code that opens babsonradio.com. Clear the QR address to use the standard one.')
  return out
}
