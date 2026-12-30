// The three backend portals and who may do what in them. Pure (no React, no server code) so the rules are tested.
// Stored levels: guest < student < arts (BabsonARTS) < director (shown as E-board) < admin. Nothing is renamed in storage.
// Not called "settings" for E-board and BabsonARTS: they are backend or resource pages.

export type Portal = 'admin' | 'eboard' | 'arts'
export type StoredLevel = 'guest' | 'student' | 'arts' | 'director' | 'admin'

const LEVELS: StoredLevel[] = ['guest', 'student', 'arts', 'director', 'admin']
export const asLevel = (v: unknown): StoredLevel => (LEVELS.includes(v as StoredLevel) ? (v as StoredLevel) : 'guest')

/** Which portals a person may open. Admins open all three; E-board and BabsonARTS open their own. */
export function portalsFor(level: unknown): Portal[] {
  const l = asLevel(level)
  return l === 'admin' ? ['admin', 'eboard', 'arts'] : l === 'director' ? ['eboard'] : l === 'arts' ? ['arts'] : []
}
export const canOpenPortal = (level: unknown, p: Portal) => portalsFor(level).includes(p)
/** Where a person lands when they open their backend. Admins land on the E-board pages too; Developer settings (/admin) is one link away. */
export const homeOf = (level: unknown): string | null => {
  const l = asLevel(level)
  return l === 'admin' ? '/eboard' : l === 'director' ? '/eboard' : l === 'arts' ? '/arts' : null
}
export const PORTAL_NAME: Record<Portal, string> = { admin: 'Developer settings', eboard: 'E-board', arts: 'BabsonARTS' }
/** The full title shown at the top of each portal. */
export const PORTAL_TITLE: Record<Portal, string> = { admin: 'Developer settings', eboard: 'E-board', arts: 'BabsonARTS Radio Portal' }
export const PORTAL_HREF: Record<Portal, string> = { admin: '/admin', eboard: '/eboard', arts: '/arts' }

// ── what each role may do ──
export type Power =
  | 'permissions'      // set studio and radio training badges
  | 'grantStaff'       // make someone BabsonARTS, E-board or Admin
  | 'trainings' | 'strikes' | 'histories' | 'quietHours' | 'notes'
  | 'banStudio'        // ban one person from the studio (or for the semester)
  | 'excuseStrike'
  | 'approveShows' | 'instantApprove' | 'posters' | 'events' | 'instagram'
  | 'server' | 'passwords' | 'expert'

const SHARED: Power[] = ['permissions', 'trainings', 'strikes', 'histories', 'quietHours', 'notes']
const POWERS: Record<StoredLevel, Power[]> = {
  guest: [], student: [],
  arts: [...SHARED, 'grantStaff', 'banStudio', 'posters'],
  director: [...SHARED, 'approveShows', 'instantApprove', 'posters', 'events', 'instagram'],
  admin: [...SHARED, 'grantStaff', 'banStudio', 'excuseStrike', 'approveShows', 'instantApprove', 'posters', 'events', 'instagram', 'server', 'passwords', 'expert'],
}
export const can = (level: unknown, p: Power) => POWERS[asLevel(level)].includes(p)

/** Staff who may open the shared people tools (permissions, training, strikes, histories, quiet hours, notes). */
export const isPeopleStaff = (level: unknown) => can(level, 'permissions')

/** Giving someone a role. Only Admin and BabsonARTS grant staff roles; E-board never makes anyone arts, e-board or admin. Nobody changes themselves. */
export function canGrant(actor: unknown, target: unknown): boolean {
  const a = asLevel(actor), t = asLevel(target)
  if (t === 'guest' || t === 'student') return false // not a staff role: nothing to grant here
  return can(a, 'grantStaff') && (t === 'arts' || t === 'director' || t === 'admin')
}

/** Which kinds of strike or ban a person may issue by hand. Bans are for BabsonARTS and Admins only. */
export function strikeKindsFor(level: unknown): ('strike' | 'ban-studio' | 'ban-semester')[] {
  return can(level, 'banStudio') ? ['strike', 'ban-studio', 'ban-semester'] : can(level, 'strikes') ? ['strike'] : []
}

// ── menus ──
export interface PortalLink { href: string; title: string; text: string }
export interface PortalGroup { title: string; links: PortalLink[] }

const PEOPLE = (base: string): PortalGroup => ({ title: 'People', links: [
  { href: `${base}/people`, title: 'People and permissions', text: 'Find a member, see their history and set studio and radio training' },
  { href: '/admin/training', title: 'Training', text: 'Check people in and certify them' },
  { href: '/admin/quiz', title: 'Training quiz', text: 'Questions for the studio and radio quizzes' },
  { href: '/admin/strikes', title: 'Strikes', text: 'Missed shows to confirm, and who is in good standing' },
  { href: `${base}/quiet-hours`, title: 'Quiet hours', text: 'When members get the keep-it-low warning' },
  { href: `${base}/notes`, title: 'Notes for the e-board', text: 'Leave a note or an important notice for the board' },
] })

export const EBOARD_MENU: PortalGroup[] = [
  { title: 'Shows and events', links: [
    { href: '/admin/slots', title: 'Show requests', text: 'Approve or decline shows one by one' },
    { href: '/admin/schedule', title: 'On-air schedule', text: 'Add and edit shows and one-time events' },
    { href: '/admin/show-updates', title: 'Show changes', text: 'Review edits hosts made' },
    { href: '/admin/recording-deletions', title: 'Recording deletions', text: 'Approve or decline requests to delete a recorded show' },
    { href: '/admin/studio-list', title: 'Studio list', text: 'Who is coming to the studio, with a CSV' },
    { href: '/admin/club-events', title: 'Club events', text: 'Add and edit events shown on the Studio page' },
  ] },
  { title: 'Marketing', links: [
    { href: '/admin/poster-maker', title: 'Poster maker', text: 'Make posters, posts and stories, publish to the home page or Instagram' },
  ] },
  { title: 'Music and content', links: [
    { href: '/admin/library', title: 'Episodes', text: 'Add and remove episodes' },
    { href: '/admin/requests', title: 'Song requests', text: 'What listeners asked to hear' },
    { href: '/admin/blocked-words', title: 'Blocked words', text: 'Add words to the filter' },
    { href: '/admin/autoschedule', title: 'Auto DJ', text: 'Rules and playlists for the music between shows' },
    { href: '/admin/stats', title: 'Stats', text: 'Listeners, hours and logs' },
  ] },
  PEOPLE('/eboard'),
  { title: 'Studio', links: [{ href: '/admin/booth', title: 'Studio PC log', text: 'Who signed in at the studio and went live' }] },
]

export const ARTS_MENU: PortalGroup[] = [
  PEOPLE('/arts'),
  { title: 'Posters', links: [{ href: '/admin/poster-maker', title: 'Poster maker', text: 'Make a poster and publish it to the home page' }] },
  { title: 'Studio access', links: [
    { href: '/arts/bans', title: 'Bans', text: 'Ban someone from the studio, or for the semester' },
    { href: '/arts/staff', title: 'Staff', text: 'Add BabsonARTS, E-board and Admin members' },
    { href: '/arts/studio-form', title: 'Studio form', text: 'The training form link people open from /studioaccess' },
  ] },
]

export const menuOf = (p: Portal): PortalGroup[] => (p === 'eboard' ? EBOARD_MENU : p === 'arts' ? ARTS_MENU : [])

/** The portal a page under /admin, /eboard or /arts is shown in for this person (sub-pages under /admin are shared). */
export function shellFor(level: unknown): Portal | null {
  const l = asLevel(level)
  return l === 'admin' ? 'admin' : l === 'director' ? 'eboard' : l === 'arts' ? 'arts' : null
}
/** Where Back goes from a shared page. */
export const backHome = (level: unknown) => homeOf(level) ?? '/'

// ── the simple menus: one short list per portal. A page that lives under another address still lights its section (`also`). ──
export interface NavItem { href: string; title: string; also?: string[] }

export const EBOARD_NAV: NavItem[] = [
  { href: '/eboard', title: 'Today' },
  { href: '/eboard/shows', title: 'Shows', also: ['/admin/slots', '/admin/schedule', '/admin/show-updates', '/admin/recording-deletions', '/admin/studio-list'] },
  { href: '/admin/poster-maker', title: 'Posters and posts', also: ['/eboard/posters', '/eboard/instagram'] },
  { href: '/eboard/events', title: 'Events', also: ['/admin/club-events'] },
  { href: '/eboard/music', title: 'Music', also: ['/admin/library', '/admin/requests', '/admin/blocked-words', '/admin/autoschedule', '/admin/stats', '/admin/booth'] },
  { href: '/eboard/people', title: 'People', also: ['/admin/training', '/admin/quiz', '/admin/strikes', '/admin/users/', '/eboard/quiet-hours', '/eboard/notes'] },
  { href: '/eboard/invites', title: 'Invites' },
  { href: '/eboard/brand', title: 'Brand guidelines' },
  { href: '/eboard/resources', title: 'E-board resources' },
]
/** Admins only: one more item, with every developer page behind it. */
export const DEVELOPER_NAV: NavItem = { href: '/eboard/developer', title: 'Developer settings', also: ['/admin/'] }

export const ARTS_NAV: NavItem[] = [
  { href: '/arts', title: 'Home' },
  { href: '/arts/people', title: 'People', also: ['/admin/training', '/admin/quiz', '/admin/users/'] },
  { href: '/arts/bans', title: 'Strikes and bans', also: ['/admin/strikes'] },
  { href: '/arts/quiet-hours', title: 'Quiet hours' },
  { href: '/arts/notes', title: 'Notes for the e-board' },
  { href: '/admin/poster-maker', title: 'Poster maker' },
  { href: '/arts/staff', title: 'Staff', also: ['/arts/studio-form'] },
]

/** Is this menu item the one for the current page? The most specific item wins, so Developer settings does not light up for pages E-board items own. */
export function activeNav(items: NavItem[], path: string): string | null {
  let best: { href: string; len: number } | null = null
  for (const it of items) for (const h of [it.href, ...(it.also ?? [])]) {
    const exact = path === h || (h.endsWith('/') ? path.startsWith(h) : path.startsWith(`${h}/`))
    if (exact && (!best || h.length > best.len)) best = { href: it.href, len: h.length }
  }
  return best?.href ?? null
}

/** What each section page of the E-board shows: cards into the pages that used to be separate menu items. */
export const SECTION_CARDS: Record<'shows' | 'posters' | 'events' | 'music' | 'people', PortalLink[]> = {
  shows: EBOARD_MENU[0].links.filter(l => ['/admin/slots', '/admin/schedule', '/admin/show-updates', '/admin/recording-deletions', '/admin/studio-list'].includes(l.href)),
  posters: EBOARD_MENU[1].links,
  events: [EBOARD_MENU[0].links.find(l => l.href === '/admin/club-events')!, EBOARD_MENU[0].links.find(l => l.href === '/admin/schedule')!],
  music: [...EBOARD_MENU[2].links, EBOARD_MENU[4].links[0]],
  people: EBOARD_MENU[3].links.filter(l => !l.href.endsWith('/people')),
}
