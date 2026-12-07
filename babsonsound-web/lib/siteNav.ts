// The main bar and its rules, with no React in it so the tests can read them.

export interface NavLink { href: string; label: string }

/** The bar everyone sees: Live, Events (the calendar of events and live shows), Library, Members, About. */
export const NAV_LINKS: NavLink[] = [
  { href: '/', label: 'Live' },
  { href: '/events', label: 'Events' },
  { href: '/library', label: 'Library' },
  { href: '/members', label: 'Members' },
  { href: '/about', label: 'About' },
]

/** Guests (not a Babson, Olin or Wellesley email) only have Live, Events and Members (info). */
export function linksFor(o: { isGuest: boolean; hosting: boolean; arts?: boolean }): NavLink[] {
  if (o.isGuest) return NAV_LINKS.filter(l => l.href === '/' || l.href === '/events' || l.href === '/members')
  // BabsonARTS staff (signed in) also get a BabsonARTS tab: their communications portal.
  const base = o.hosting ? [...NAV_LINKS, { href: '/host', label: 'Host' }] : NAV_LINKS
  return o.arts ? [...base, { href: '/arts', label: 'BabsonARTS' }] : base
}

/** Old addresses that still work. /shows (the list) now lives on the Library page; /shows/<name> pages are unchanged. */
export const LEGACY_REDIRECTS: { source: string; destination: string }[] = [
  { source: '/shows', destination: '/library#shows' },
  { source: '/browse', destination: '/library' },
  // Schedule and Events became one page: Events.
  { source: '/schedule', destination: '/events' },
  // The radio room training moved from /training/studio to /training (the link people are given).
  { source: '/training/studio', destination: '/training' },
  { source: '/training/host', destination: '/training' },
]

/** Which bar link is lit for a path. Show pages belong to Library. */
export function activeHref(pathname: string, href: string): boolean {
  if (href === '/arts') return pathname === '/arts' || pathname.startsWith('/arts/')
  if (href === '/eboard') return pathname === '/eboard' || pathname.startsWith('/eboard/')
  if (href === '/') return pathname === '/'
  if (href === '/library') return pathname === '/library' || pathname.startsWith('/library/') || pathname === '/shows' || pathname.startsWith('/shows/')
  if (href === '/members') return pathname === '/members' || pathname.startsWith('/members/') || pathname === '/slots' || pathname === '/training' || pathname.startsWith('/training/')
  return pathname.startsWith(href)
}

/** The profile menu: Host a show is the first thing for a student. */
export function profileMenu(o: { isStudent: boolean; isGuest: boolean; staff: boolean; staffHref?: string; staffLabel?: string }): { href: string; label: string }[] {
  const out: { href: string; label: string }[] = [{ href: '/profile', label: 'Profile' }]
  // Host a show and Members are already in the top bar and the phone menu, so the profile menu doesn't repeat them.
  if (o.staff) out.push({ href: o.staffHref ?? '/admin', label: o.staffLabel ?? 'Settings' }) // Admins: Settings. E-board: their resource pages.
  return out
}
