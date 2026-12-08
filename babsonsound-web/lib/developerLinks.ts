// The Developer settings group in the E-board menu, for Admins only: every page E-board cannot open, taken from the admin menu so nothing is listed twice.
import { SECTIONS } from './adminMenu.ts'

export interface DevLink { href: string; title: string }

export function developerLinks(): DevLink[] {
  const seen = new Set<string>()
  const out: DevLink[] = []
  for (const s of SECTIONS) {
    const tiles = s.href ? [{ href: s.href, title: s.title, admin: s.admin ?? false, eboard: false }] : s.tiles
    for (const t of tiles) {
      if (!(t.admin || s.admin) || ('eboard' in t && t.eboard)) continue
      const href = t.href.split('?')[0]
      if (seen.has(href)) continue
      seen.add(href); out.push({ href, title: t.title })
    }
  }
  return out
}
