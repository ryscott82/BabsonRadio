// Babson Sound's own posters: events and announcements the E-board publishes from Settings > Content > Poster maker.
// They hang in the top left shelf of every listener's home page (a slot nobody can move or remove). Stored in `stationPosters` (server only);
// the public list comes from GET /api/posters. Pure (no server imports) so it is tested.

export interface StationPoster {
  id: string; title: string; imageUrl: string
  /** height / width of the picture */ ar: number
  /** ms since 1970, when it was published */ createdAt: number
  /** ms since 1970 after which it comes down by itself; 0 = stays until taken down */ expiresAt: number
  active: boolean
}

export const MAX_STATION_POSTERS = 6
export const POSTER_AR_MIN = 0.5, POSTER_AR_MAX = 2.2

/** The posters to show right now: active and not expired, newest first, at most MAX_STATION_POSTERS. */
export function visibleStationPosters(all: StationPoster[], now = Date.now()): StationPoster[] {
  return all
    .filter(p => p.active && p.imageUrl && (p.expiresAt === 0 || p.expiresAt > now))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_STATION_POSTERS)
}

/** Checks the numbers a client sends for a poster. Returns the clean values, or the message to show. */
export function cleanPosterInput(b: { title?: unknown; ar?: unknown; expiresAt?: unknown }, now = Date.now()): { title: string; ar: number; expiresAt: number } | { error: string } {
  const title = typeof b.title === 'string' ? b.title.trim().slice(0, 80) : ''
  if (!title) return { error: 'Give the poster a name so you can find it later.' }
  const ar = Number(b.ar)
  if (!Number.isFinite(ar) || ar < POSTER_AR_MIN || ar > POSTER_AR_MAX) return { error: 'That poster has an odd shape. Use the Post or Print size.' }
  const ex = b.expiresAt === undefined || b.expiresAt === null || b.expiresAt === 0 ? 0 : Number(b.expiresAt)
  if (!Number.isFinite(ex) || ex < 0) return { error: 'That take-down date is not valid.' }
  if (ex !== 0 && ex <= now) return { error: 'That take-down date has already passed.' }
  return { title, ar: Math.round(ar * 1000) / 1000, expiresAt: Math.round(ex) }
}
