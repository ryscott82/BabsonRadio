// The search box on the E-board and BabsonARTS homes: every page in the person's own menu, and for Admins also every admin page and
// every setting (each setting opens Advanced settings at that field). Pure, so it is tested without a browser.
import { searchEntries } from './adminMenu.ts'
import { EBOARD_NAV, ARTS_NAV, menuOf, type Portal } from './portals.ts'
import { SETTING_UI } from './settingsDefs.ts'

export interface Hit { href: string; title: string; text: string; where: string }

export function portalEntries(portal: Exclude<Portal, 'admin'>, isAdmin: boolean): (Hit & { keywords: string })[] {
  const out: (Hit & { keywords: string })[] = []
  const nav = portal === 'arts' ? ARTS_NAV : EBOARD_NAV
  for (const n of nav) out.push({ href: n.href, title: n.title, text: '', where: 'Menu', keywords: '' })
  for (const g of menuOf(portal)) for (const l of g.links) out.push({ href: l.href, title: l.title, text: l.text, where: g.title, keywords: '' })
  if (isAdmin) {
    for (const e of searchEntries('admin')) out.push({ href: e.href, title: e.title, text: e.text, where: e.where, keywords: '' })
    for (const [key, ui] of Object.entries(SETTING_UI)) {
      out.push({ href: `/admin/expert?focus=${encodeURIComponent(key)}`, title: ui.label ?? key, text: ui.help, where: `Setting: ${ui.group}`, keywords: `${key} ${ui.keywords ?? ''}` })
    }
  } else if (portal === 'eboard') {
    for (const e of searchEntries('director')) out.push({ href: e.href, title: e.title, text: e.text, where: e.where, keywords: '' })
  }
  const seen = new Set<string>()
  return out.filter(h => (seen.has(h.href) ? false : (seen.add(h.href), true)))
}

/** Every word typed must appear somewhere in the entry. Title matches come first. At most `max` results. */
export function portalSearch(portal: Exclude<Portal, 'admin'>, isAdmin: boolean, query: string, max = 8): Hit[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const hits = portalEntries(portal, isAdmin).filter(e => {
    const hay = `${e.title} ${e.text} ${e.where} ${e.keywords}`.toLowerCase()
    return words.every(w => hay.includes(w))
  })
  const inTitle = (h: Hit) => words.every(w => h.title.toLowerCase().includes(w)) ? 0 : 1
  return hits.sort((a, b) => inTitle(a) - inTitle(b)).slice(0, max).map(({ href, title, text, where }) => ({ href, title, text, where }))
}
