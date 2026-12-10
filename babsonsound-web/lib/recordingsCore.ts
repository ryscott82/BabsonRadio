// Pure recording rules (no server imports) so the tests can run them.
/** Only plain relative file paths inside AzuraCast's media folder. */
export const cleanPath = (v: unknown): string => {
  const p = typeof v === 'string' ? v.trim() : ''
  return p && p.length <= 300 && !p.startsWith('/') && !p.includes('..') && !p.includes('\\') && !/[\u0000-\u001f]/.test(p) ? p : ''
}

/** What is wrong with attaching this recording to this show, as a sentence; null when it is fine. Pure so the tests cover it. */
export function attachProblem(i: { cleanConfirmed: unknown; recOwner: string; reqOwner: string; uid: string; recStatus: string; reqType: string; reqStatus: string; reqStart: number; now: number }): { message: string; code: string; status: number } | null {
  if (i.cleanConfirmed !== true) return { message: 'Listen to the whole recording and tick the box to confirm it is clean.', code: 'BR-REC-002', status: 400 }
  if (i.recOwner !== i.uid) return { message: 'Recording not found.', code: 'BR-REC-001', status: 404 }
  if (i.recStatus !== 'uploaded' && i.recStatus !== 'attached') return { message: 'This recording is not ready yet. Wait until it has finished uploading.', code: 'BR-REC-001', status: 409 }
  if (i.reqOwner !== i.uid || i.reqType !== 'prerecorded' || (i.reqStatus !== 'pending' && i.reqStatus !== 'approved') || i.reqStart <= i.now) {
    return { message: 'Attach recordings to an upcoming pre-recorded show of yours.', code: 'BR-REC-003', status: 409 }
  }
  return null
}

/** A recording sent by the studio PC on behalf of whoever made it (they may have signed out, or the site was down for a while).
 *  The PC proves itself with a fresh signed nonce; the person is the one in the control token this site signed for them, which must
 *  allow recording (r: the Studio badge at that time) and may be up to maxAgeMs past its end. Returns the uid, or a problem. */
export function pcRecorderProblem(c: { u: string; r?: boolean; l?: boolean; exp: number } | null, now: number, maxAgeMs: number, live = false): { message: string; code: string; status: number } | null {
  if (!c || !c.u) return { message: 'Sign in again on the studio PC.', code: 'BR-BTH-002', status: 401 }
  if (c.r !== true && !(live && c.l === true)) return { message: 'Take the training at babsonradio.com/training to record in the studio.', code: 'BR-BKG-007', status: 403 }
  if (c.exp < now - maxAgeMs) return { message: 'This recording is too old to add. Ask an admin to add it from AzuraCast.', code: 'BR-BTH-002', status: 401 }
  return null
}

/** The id the studio PC gives a recording, used as the document id so a retried call never makes a second one. */
export const cleanRecordingId = (v: unknown): string => (typeof v === 'string' && /^[A-Za-z0-9]{12,40}$/.test(v) ? v : '')

// ── Live shows archived by the studio PC ──
export const SHOW_CATEGORIES = ['Music', 'Interview', 'Podcast', 'Talk', 'News'] as const
export interface LiveShowInfo { hosts: string[]; description: string; category: string; rating: ShowRating; startedAt: number; endedAt: number }
/** The host's mark for the show before going live or recording: Clean show or Explicit show ('' on older recordings). */
export type ShowRating = 'clean' | 'explicit' | ''
export const cleanRating = (v: unknown): ShowRating => (v === 'clean' || v === 'explicit' ? v : '')
const oneLine = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)

/** The show info the PC sends with a live recording, made safe. Null when it is not a live show. */
export function cleanLiveShow(v: unknown): LiveShowInfo | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const hosts: string[] = []
  for (const h of Array.isArray(o.hosts) ? o.hosts : []) {
    const n = oneLine(h, 60)
    if (n && !hosts.some(x => x.toLowerCase() === n.toLowerCase())) hosts.push(n)
    if (hosts.length >= 12) break
  }
  const cat = SHOW_CATEGORIES.find(c => c.toLowerCase() === oneLine(o.category, 30).toLowerCase()) ?? ''
  const t = (x: unknown) => { const n = Math.round(Number(x)); return Number.isFinite(n) && n > 1_000_000_000_000 && n < 4_000_000_000_000 ? n : 0 }
  return { hosts, description: oneLine(o.description, 500), category: cat, rating: cleanRating(o.rating), startedAt: t(o.startedAt), endedAt: t(o.endedAt) }
}

/** The library episode for a finished live recording. Pure so the tests cover it. Private (Babson students only) until an admin makes it public. */
export function liveEpisodeDoc(r: { title: string; uid: string; durationSec: number; azuracastPath: string; mediaId: number; uniqueId: string; live: LiveShowInfo; recordingId: string; crewUids?: string[]; source?: 'live' | 'recording' }) {
  const slug = r.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
  return {
    title: r.title, showName: r.title, showSlug: slug, category: r.live.category, description: r.live.description, ...(r.live.rating ? { rating: r.live.rating } : {}),
    youtubeID: '', thumbnailURL: '', duration: r.durationSec, isNew: true, visibility: 'private' as const,
    hostUids: [...new Set([r.uid, ...(r.crewUids ?? [])].filter(Boolean))].slice(0, 9), contributors: r.live.hosts, source: r.source ?? 'live', recordingId: r.recordingId,
    audioPath: r.azuracastPath, azMediaId: r.mediaId, azUniqueId: r.uniqueId,
  }
}

/** The Shows-collection doc a live or recorded show needs so its episodes appear on the Library shelves (which read `shows` and find episodes by showId). */
export function liveShowDoc(r: { name: string; slug: string; category: string; description: string; hostNames: string[] }) {
  return {
    name: r.name, slug: r.slug, category: r.category, description: r.description.slice(0, 600), longDescription: '',
    isActive: true, isFeatured: false, hostNames: r.hostNames.slice(0, 9), artworkURL: '', totalEpisodes: 0,
  }
}

/** The id of the "your show is ready" email claim: one per person per episode. */
export const episodeNoticeId = (episodeId: string, uid: string) => `${episodeId}_${uid}`

/** What a host may change on a recorded show, made safe: a title (required), a short description and one of the show types. Pure so the tests cover it. */
export function cleanEpisodeEdit(b: Record<string, unknown>): { title: string; description: string; category: string } | { error: string } {
  const title = oneLine(b.title, 80)
  if (!title) return { error: 'Give the show a title.' }
  const cat = SHOW_CATEGORIES.find(c => c.toLowerCase() === oneLine(b.category, 30).toLowerCase()) ?? ''
  return { title, description: oneLine(b.description, 500), category: cat }
}

/** The recordings the members page heals: finished, from the last 30 days, not in the library yet. Older ones are left alone. */
export const HEAL_WINDOW_MS = 30 * 86_400_000
export const needsEpisode = (r: { status: string; azuracastPath: string; episodeId: string; createdAt: number }, now: number) =>
  (r.status === 'uploaded' || r.status === 'attached' || r.status === 'aired') && !!r.azuracastPath && !r.episodeId && r.createdAt > now - HEAL_WINDOW_MS
