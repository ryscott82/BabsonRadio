import 'server-only'
import { isProtectedPlaylist } from '../protectedPlaylists'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import { azuraTarget, azuraTargets, localParts, splitAtCleanHours, type AutoConfig } from '../autoschedule'

// Pushes the planned genre blocks into AzuraCast, one playlist per genre.
//
// Setup (Vercel env vars):
//   AZURACAST_URL         e.g. https://a12.asurahosting.com   (the panel's address, no trailing slash)
//   AZURACAST_API_KEY     "<id>:<secret>" from your AzuraCast profile → API Keys
//   AZURACAST_STATION_ID  station id or short name (default 1)
// In AzuraCast, create one playlist per genre, named exactly like the filler (or map names in the admin page).
// Station timezone in AzuraCast must match the scheduler's time zone.

export const azuraConfigured = () => !!(process.env.AZURACAST_URL && process.env.AZURACAST_API_KEY)

interface ScheduleItem {
  start_time: number; end_time: number; start_date: string; end_date: string; days: number[]; loop_once: boolean
}
interface Playlist { id: number; name: string; is_enabled?: boolean; schedule_items?: ScheduleItem[] }

export async function az<T>(path: string, init?: RequestInit): Promise<T> {
  const base = (process.env.AZURACAST_URL ?? '').replace(/\/+$/, '')
  const res = await fetch(`${base}/api${path}`, {
    ...init,
    headers: { 'X-API-Key': process.env.AZURACAST_API_KEY ?? '', 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`AzuraCast ${res.status} on ${path}: ${text.slice(0, 200)}`)
  }
  const body = await res.text()
  return (body ? JSON.parse(body) : {}) as T
}

export const station = () => encodeURIComponent(process.env.AZURACAST_STATION_ID || '1')

/**
 * The station's own time zone. AzuraCast reads schedule times in it, so every schedule item must be written in it, not in the Auto DJ's
 * time zone (Dec 28: the station is on UTC, and items written in Eastern time played five hours late). Cached for 10 minutes.
 */
let tzCache: { tz: string; at: number } | null = null
export async function stationTimezone(): Promise<string> {
  if (tzCache && Date.now() - tzCache.at < 600_000) return tzCache.tz
  const s = await az<{ timezone?: string }>(`/station/${station()}`)
  const tz = s?.timezone || 'UTC'
  tzCache = { tz, at: Date.now() }
  return tz
}
const norm = (s: string) => s.trim().toLowerCase()

/** Station-local date "YYYY-MM-DD" and HHMM for a timestamp. */
function localDateTime(ms: number, tz: string) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
  const { minutes } = localParts(ms, tz)
  return { date, hhmm: Math.floor(minutes / 60) * 100 + (minutes % 60) }
}

/** One planned block → one dated schedule item per local day it touches (split at local midnight, so a long merged block is fine). */
export function blockToItems(startMs: number, endMs: number, tz: string): ScheduleItem[] {
  const item = (s: number, e: number, date: string): ScheduleItem =>
    ({ start_time: s, end_time: e, start_date: date, end_date: date, days: [], loop_once: false })
  const out: ScheduleItem[] = []
  let cur = startMs
  for (let guard = 0; cur < endMs && guard < 60; guard++) {
    const a = localDateTime(cur, tz)
    const midnight = cur + (1440 - localParts(cur, tz).minutes) * 60_000 // the next local midnight
    if (endMs <= midnight) {
      // Ends today. A block ending exactly at midnight is written as ending 23:59 so AzuraCast doesn't read it as overnight.
      out.push(item(a.hhmm, endMs === midnight ? 2359 : localDateTime(endMs, tz).hhmm, a.date))
      break
    }
    out.push(item(a.hhmm, 2359, a.date))
    cur = midnight
  }
  return out
}

export interface Status {
  configured: boolean
  ok: boolean
  error?: string
  playlists: { name: string; enabled: boolean }[]
  genres: { genre: string; playlist: string; found: boolean }[]
}

/** The playlists the Auto DJ manages: the playlist list (on or excluded). Without a list (an older config), the names used by the rules. */
function genresOf(cfg: AutoConfig, extra: string[] = []): string[] {
  if (cfg.playlists) return cfg.playlists.map(p => p.name)
  return [...new Set([...cfg.rules.flatMap(r => r.fillers), ...cfg.defaultFillers, ...extra])]
}

export async function azuraStatus(cfg: AutoConfig): Promise<Status> {
  if (!azuraConfigured()) return { configured: false, ok: false, playlists: [], genres: [] }
  try {
    const lists = await az<Playlist[]>(`/station/${station()}/playlists`)
    const byName = new Map(lists.map(p => [norm(p.name), p]))
    return {
      configured: true, ok: true,
      playlists: lists.map(p => ({ name: p.name, enabled: p.is_enabled !== false })),
      // One line per AzuraCast playlist behind each Auto DJ playlist (a playlist with clean and explicit versions has two).
      genres: genresOf(cfg).flatMap(g => azuraTargets(cfg, g).map(target => ({ genre: g, playlist: target, found: byName.has(norm(target)) }))),
    }
  } catch (e) {
    return { configured: true, ok: false, error: e instanceof Error ? e.message : String(e), playlists: [], genres: [] }
  }
}

export interface SyncResult { updated: { playlist: string; blocks: number }[]; missing: string[]; error?: string }

/** Replace the schedule of every genre playlist with the upcoming blocks from autoBlocks. */
export async function syncToAzuraCast(db: Firestore, cfg: AutoConfig, now = Date.now()): Promise<SyncResult> {
  if (!azuraConfigured()) return { updated: [], missing: [], error: 'AzuraCast is not set up (missing AZURACAST_URL / AZURACAST_API_KEY).' }
  try {
    const snap = await db.collection('autoBlocks').where('endAt', '>', Timestamp.fromMillis(now)).get()
    const blocks = snap.docs.map(d => ({
      label: d.get('label') as string, startMs: d.get('startAt').toMillis() as number, endMs: d.get('endAt').toMillis() as number,
    }))
    const lists = await az<Playlist[]>(`/station/${station()}/playlists`)
    const stationTz = await stationTimezone()
    const byName = new Map(lists.map(p => [norm(p.name), p]))

    const genres = genresOf(cfg, blocks.map(b => b.label))
    const off = new Set((cfg.playlists ?? []).filter(p => p.enabled === false).map(p => norm(p.name)))
    // Every AzuraCast playlist the Auto DJ manages, with the times it should play. A block of a playlist with clean and explicit versions is cut
    // where the clean hours start or end: the clean version gets the clean part, the explicit version the rest.
    const plan = new Map<string, { target: string; items: ScheduleItem[]; blocks: number }>()
    const slot = (target: string) => { const k = norm(target); const e = plan.get(k) ?? { target, items: [], blocks: 0 }; plan.set(k, e); return e }
    for (const genre of genres) {
      for (const t of azuraTargets(cfg, genre)) slot(t)
      if (off.has(norm(genre))) continue // left out: its playlists are switched off
      for (const b of blocks.filter(x => x.label === genre)) {
        for (const piece of splitAtCleanHours(cfg, b.startMs, b.endMs)) {
          const target = azuraTarget(cfg, genre, piece.clean)
          if (!target) continue // an explicit-only playlist in the clean hours: nothing of it plays (should not be planned anyway)
          const e = slot(target)
          e.items.push(...blockToItems(piece.startMs, piece.endMs, stationTz)); e.blocks++
        }
      }
    }
    const updated: SyncResult['updated'] = []
    const missing: string[] = []
    for (const e of plan.values()) {
      const pl = byName.get(norm(e.target))
      if (!pl) { if (e.items.length) missing.push(e.target); continue }
      if (isProtectedPlaylist(pl.name)) continue // the always-on safety net is never scheduled or switched off
      // A playlist with nothing coming up is switched off in AzuraCast: a playlist that is on with no schedule plays all day.
      await az(`/station/${station()}/playlist/${pl.id}`, {
        method: 'PUT', body: JSON.stringify({ is_enabled: e.items.length > 0, schedule_items: e.items }),
      })
      updated.push({ playlist: pl.name, blocks: e.blocks })
    }
    return { updated, missing }
  } catch (e) {
    return { updated: [], missing: [], error: e instanceof Error ? e.message : String(e) }
  }
}

// ── Live controls for the host panel ─────────────────────────────────────────

export interface NowPlaying {
  song: string; artist: string; title: string; elapsed: number; duration: number
  isLive: boolean; streamer: string; listeners: number
}

/** What is on air right now (public AzuraCast endpoint). */
export async function azNowPlaying(): Promise<NowPlaying | null> {
  if (!azuraConfigured()) return null
  type Raw = {
    now_playing?: { song?: { text?: string; artist?: string; title?: string }; elapsed?: number; duration?: number }
    live?: { is_live?: boolean; streamer_name?: string }
    listeners?: { current?: number }
  }
  const r = await az<Raw>(`/nowplaying/${station()}`)
  return {
    song: r.now_playing?.song?.text ?? '', artist: r.now_playing?.song?.artist ?? '', title: r.now_playing?.song?.title ?? '',
    elapsed: r.now_playing?.elapsed ?? 0, duration: r.now_playing?.duration ?? 0,
    isLive: r.live?.is_live === true, streamer: r.live?.streamer_name ?? '', listeners: r.listeners?.current ?? 0,
  }
}

/** Skip to the next song. The API key needs the "Manage station broadcasting" permission. */
export async function azSkip(): Promise<string> {
  if (!azuraConfigured()) throw new Error('AzuraCast is not configured')
  // AzuraCast answers { success, message }. A plain "200 OK" is not enough: success:false means it did not skip.
  const r = await az<{ success?: boolean; message?: string }>(`/station/${station()}/backend/skip`, { method: 'POST' })
  if (r && r.success === false) throw new Error(`AzuraCast refused the skip: ${r.message ?? 'no reason given'}`)
  return r?.message ?? ''
}

/** Skips, then looks for up to about 6 seconds for the now-playing info to change. AzuraCast's "now playing" can lag and the stream itself is delayed,
 *  so "not changed yet" is not a failure: it returns false and the caller says so. Real refusals still throw (see azSkip). */
export async function azSkipVerified(): Promise<boolean> {
  const before = await azNowPlaying().catch(() => null)
  await azSkip()
  if (!before) return false
  for (const wait of [1500, 2000, 2500]) {
    await new Promise(r => setTimeout(r, wait))
    const now = await azNowPlaying().catch(() => null)
    if (now && (now.song !== before.song || now.elapsed < before.elapsed - 3)) return true
  }
  return false
}

/** Start/stop the broadcast engine (backend = AutoDJ, frontend = the stream server). Needs "Manage station broadcasting". */
export async function azControl(part: 'backend' | 'frontend', action: 'start' | 'stop' | 'restart'): Promise<void> {
  if (!azuraConfigured()) throw new Error('AzuraCast is not configured')
  await az(`/station/${station()}/${part}/${action}`, { method: 'POST' })
}

// ── Admin "play next" ────────────────────────────────────────────────────────

export interface Requestable { requestId: string; title: string; artist: string }

/** Songs the station can queue on request. AzuraCast only lists songs in playlists that allow requests. */
export async function azSearchSongs(q: string): Promise<Requestable[]> {
  if (!azuraConfigured()) throw new Error('AzuraCast is not configured')
  type Row = { request_id?: string; song?: { title?: string; artist?: string } }
  const r = await az<Row[] | { rows?: Row[] }>(`/station/${station()}/requests?searchPhrase=${encodeURIComponent(q)}&rowCount=15&current=1`)
  const rows = Array.isArray(r) ? r : (r.rows ?? [])
  return rows.filter(x => x.request_id).slice(0, 15).map(x => ({ requestId: String(x.request_id), title: x.song?.title ?? '', artist: x.song?.artist ?? '' }))
}

/** Put one song at the front of the line: clear what is already queued, then queue the request. */
export async function azPlayNext(requestId: string): Promise<void> {
  if (!azuraConfigured()) throw new Error('AzuraCast is not configured')
  try {
    const queue = await az<{ id: number }[]>(`/station/${station()}/queue`)
    for (const item of queue) await az(`/station/${station()}/queue/${item.id}`, { method: 'DELETE' }).catch(() => null)
  } catch { /* older AzuraCast has no queue endpoint; the request still goes in */ }
  await az(`/station/${station()}/request/${encodeURIComponent(requestId)}`, { method: 'POST' })
}

let plCache: { at: number; names: string[] } | null = null

/** Names of the station's enabled playlists, for the "add to a playlist" request menu. Empty when AzuraCast can't be reached. */
export async function azPlaylistNames(): Promise<string[]> {
  if (!azuraConfigured()) return []
  if (plCache && Date.now() - plCache.at < 300_000) return plCache.names
  try {
    const lists = await az<Playlist[]>(`/station/${station()}/playlists`)
    const names = lists.filter(p => p.is_enabled !== false && !/jingle|promo|sweeper|station id|\bads?\b/i.test(p.name)).map(p => p.name).sort((a, b) => a.localeCompare(b))
    plCache = { at: Date.now(), names }
    return names
  } catch { return plCache?.names ?? [] }
}

// ── Play log (for royalty reporting and charts) ──────────────────────────────

export interface PlayRow {
  playedAt: number; title: string; artist: string; album: string; isrc: string
  durationSec: number; playlist: string; streamer: string; isRequest: boolean
}

type HistRow = {
  played_at?: number; duration?: number; playlist?: string; streamer?: string; is_request?: boolean
  song?: { title?: string; artist?: string; album?: string; isrc?: string; text?: string }
}

/** Everything that aired between two times, oldest first. Handles both the plain-list and the paged AzuraCast reply. */
export async function azHistory(startMs: number, endMs: number): Promise<PlayRow[]> {
  if (!azuraConfigured()) throw new Error('AzuraCast is not configured')
  const out: PlayRow[] = []
  const PAGE = 500
  for (let page = 1; page <= 80; page++) {
    const q = `start=${encodeURIComponent(new Date(startMs).toISOString())}&end=${encodeURIComponent(new Date(endMs).toISOString())}&rowCount=${PAGE}&current=${page}`
    const r = await az<HistRow[] | { rows?: HistRow[] }>(`/station/${station()}/history?${q}`)
    const list = Array.isArray(r) ? r : (r.rows ?? [])
    for (const h of list) {
      const at = (h.played_at ?? 0) * 1000
      if (!at || at < startMs || at >= endMs) continue
      out.push({
        playedAt: at, title: h.song?.title ?? h.song?.text ?? '', artist: h.song?.artist ?? '', album: h.song?.album ?? '', isrc: h.song?.isrc ?? '',
        durationSec: h.duration ?? 0, playlist: h.playlist ?? '', streamer: h.streamer ?? '', isRequest: h.is_request === true,
      })
    }
    if (Array.isArray(r) || list.length < PAGE) break
  }
  return out.sort((a, b) => a.playedAt - b.playedAt)
}
