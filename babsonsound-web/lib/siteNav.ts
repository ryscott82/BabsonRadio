// The main bar and its rules, with no React in it so the tests can read them.

export interface NavLink { href: string; label: string }

/** The bar everyone sees: Live, Events (the calendar of events and live shows), Library, About. Members became the profile desk (click your picture). */
export const NAV_LINKS: NavLink[] = [
  { href: '/', label: 'Live' },
  { href: '/events', label: 'Events' },
  { href: '/library', label: 'Library' },
  { href: '/about', label: 'About' },
]

export const STUDIO_LINK: NavLink = { href: '/profile', label: 'Studio' }

/** Guests (not a Babson, Olin or Wellesley email) only have Live and Events. */
export function linksFor(o: { isGuest: boolean; hosting: boolean; arts?: boolean }): NavLink[] {
  if (o.isGuest) return NAV_LINKS.filter(l => l.href === '/' || l.href === '/events')
  // Students get a Studio tab (Ryan, Dec 28): the studio computer desk (bookings, hosting, recordings), which used to open from the profile picture.
  // BabsonARTS staff (signed in) also get a BabsonARTS tab: their communications portal.
  const withStudio = [...NAV_LINKS.slice(0, 3), STUDIO_LINK, ...NAV_LINKS.slice(3)]
  const base = o.hosting ? [...withStudio, { href: '/host', label: 'Host' }] : withStudio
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
  if (href === '/profile') return pathname === '/profile' || pathname === '/studio' || pathname.startsWith('/studio/')
  if (href === '/library') return pathname === '/library' || pathname.startsWith('/library/') || pathname === '/shows' || pathname.startsWith('/shows/')
  return pathname.startsWith(href)
}

/** The profile menu (Ryan, Dec 28): Profile Settings for everyone, plus the staff portal for staff. Log Out sits under it. */
export const PROFILE_SETTINGS_HREF = '/profile?tab=account'
export function profileMenu(o: { isStudent: boolean; isGuest: boolean; staff: boolean; staffHref?: string; staffLabel?: string }): { href: string; label: string }[] {
  const out: { href: string; label: string }[] = [{ href: PROFILE_SETTINGS_HREF, label: 'Profile Settings' }]
  if (o.staff) out.push({ href: o.staffHref ?? '/admin', label: o.staffLabel ?? 'Settings' }) // Admins: Settings. E-board: their resource pages.
  return out
}
