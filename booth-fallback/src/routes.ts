// The booth routes, answered from Firestore when the site (Vercel) cannot. Same request and response shapes as babsonsound-web/app/api/booth/*.
import { crewFresh, crewList, handOff, type CrewDoc } from '../../babsonsound-web/lib/crew.ts'
import { boothRole, canGoLiveOpenFloor, cleanAdPlan, liveWindowOpen, mayExitPanel, songText, type AdPlan } from '../../babsonsound-web/lib/booth.ts'
import { cleanMode, type LiveMode } from '../../babsonsound-web/lib/trackLog.ts'
import { mayRequest, requestState, type LiveRequestDoc } from '../../babsonsound-web/lib/liveRequest.ts'
import { censor, cleanProblem, findAll, type Config, type Level as WordLevel } from '../../babsonsound-web/lib/wordFilterCore.ts'
import { PHRASE_MAX, type PhraseTier } from '../../babsonsound-web/lib/phraseReference.ts'
import { cleanLiveShow, cleanPath, cleanRating, cleanRecordingId, pcRecorderProblem } from '../../babsonsound-web/lib/recordingsCore.ts'
import { DEFAULT_STUDIO, QUIET_WARNING, holdsRoom, quietAt, quietNextStart, quietUntil, readStudioRules } from '../../babsonsound-web/lib/studioBookCore.ts'
import { expandHostShows, occurrenceId, type HostShow } from '../../babsonsound-web/lib/hostShowsCore.ts'
import { endAfter, localParts, occursOn, parseClock, type Repeat } from '../../babsonsound-web/lib/autoschedule.ts'
import { localDate, localToUtc } from '../../babsonsound-web/lib/tzCore.ts'
import { accessOf, requireUser, type Claims } from './auth.ts'
import { Fs, ts, Ts, PreconditionFailed, type Doc } from './firestore.ts'
import { HttpError, NEEDS_SITE, json, readJson, str } from './http.ts'
import { BYPASS_UID, TOKEN_TTL_MS, attestOk, cleanSig, readToken, signToken } from './tokens.ts'
import { b64u, importPrivateKey, same, signJwt, utf8 } from './util.ts'

export interface Env {
  FIREBASE_SERVICE_ACCOUNT_JSON: string
  STUDIO_PC_SECRET: string
  BOOTH_EMERGENCY_PIN?: string
  OWNER_EMAILS?: string
  AZURACAST_URL?: string
  AZURACAST_STATION_ID?: string
  BOOTH_TRAINING_VIDEO_ID?: string
  FIREBASE_PROJECT_ID?: string
  FORCE_FALLBACK?: string
  ORIGIN_TIMEOUT_MS?: string
}
export interface Ctx { env: Env; fs: Fs; req: Request; now: number; project: string; fetcher: typeof fetch }

const RETENTION = 'RETENTION'
const secretOf = (env: Env) => {
  if ((env.STUDIO_PC_SECRET ?? '').length < 24) throw new HttpError(503, 'The studio PC is not set up yet.', 'BR-BTH-004')
  return env.STUDIO_PC_SECRET
}
const NO_STORE = { 'cache-control': 'private, no-store' }
const guestError = () => new HttpError(403, 'This is for Babson, Olin and Wellesley students.', 'BR-PERM-001')
const tsOf = (v: unknown) => (v instanceof Ts ? v.ms : typeof v === 'number' ? v : 0)

// ── word filter (config/blockedWords, kept 60 s per isolate) ──
let wordCfg: { at: number; v: Config } | null = null
export async function loadWords(c: Ctx): Promise<Config> {
  if (wordCfg && c.now - wordCfg.at < 60_000) return wordCfg.v
  const d = await c.fs.get('config/blockedWords')
  const words = d?.get('words')
  const custom = Array.isArray(words) ? words.map(w => String(w).trim().toLowerCase()).filter(Boolean) : []
  const level: WordLevel = d?.get('level') === 'crude' ? 'crude' : 'explicit'
  wordCfg = { at: c.now, v: { custom, level } }
  return wordCfg.v
}
export const resetCaches = () => { wordCfg = null; cfgCache = null; rulesCache = null }
async function assertClean(c: Ctx, ...texts: string[]) {
  const bad = cleanProblem(texts, await loadWords(c))
  if (bad) throw new HttpError(bad.status, bad.message, bad.code)
}

// ── who is calling ──
async function user(c: Ctx): Promise<{ t: Claims; a: Awaited<ReturnType<typeof accessOf>>['access']; doc: Doc | null }> {
  const t = await requireUser(c.req, c.project, c.now, c.fetcher)
  const { access, doc } = await accessOf(c.fs, t, c.env.OWNER_EMAILS ?? '', c.now)
  return { t, a: access, doc }
}
async function member(c: Ctx) {
  const u = await user(c)
  if (u.a.level === 'guest') throw guestError()
  return u
}
/** The studio PC's signed nonce headers, or a signed-in member. */
async function boothCaller(c: Ctx) {
  const nonce = c.req.headers.get('x-booth-nonce') ?? '', sig = c.req.headers.get('x-booth-sig') ?? ''
  if (nonce && sig && await attestOk(secretOf(c.env), nonce.slice(0, 100), sig.slice(0, 100), c.now)) return
  await member(c)
}

// ── schedule (shows and slots; enough for who is booked now and what is next) ──
let cfgCache: { at: number; tz: string } | null = null
async function timezone(c: Ctx): Promise<string> {
  if (cfgCache && c.now - cfgCache.at < 300_000) return cfgCache.tz
  const d = await c.fs.get('config/autoScheduler')
  const tz = typeof d?.get('timezone') === 'string' ? String(d!.get('timezone')) : 'America/New_York'
  cfgCache = { at: c.now, tz }
  return tz
}
async function hostShows(c: Ctx, uid: string, days = 1): Promise<HostShow[]> {
  const tz = await timezone(c)
  const [slots, weekly] = await Promise.all([
    c.fs.query({ from: 'airSlots', where: [{ field: 'requesterUid', op: 'EQUAL', value: uid }] }),
    c.fs.query({ from: 'schedule', where: [{ field: 'hostUids', op: 'ARRAY_CONTAINS', value: uid }] }),
  ])
  return expandHostShows(slots, weekly, c.now, days, tz)
}
export interface FeedItem { id: string; title: string; hosts: string[]; startAt: number; endAt: number; category: string; source: 'slot' | 'weekly' | 'auto' }
/** Shows (booked slots, weekly shows) and the Auto DJ blocks between now-1 day and now+days. Simpler than the site's feed: no event docs, no "what really played" correction. */
export async function feed(c: Ctx, days: number): Promise<FeedItem[]> {
  const tz = await timezone(c), now = c.now, until = now + days * 86_400_000
  const hourStart = Math.floor(now / 3_600_000) * 3_600_000
  const [slots, weekly, autos] = await Promise.all([
    c.fs.query({ from: 'airSlots', where: [{ field: 'endAt', op: 'GREATER_THAN', value: ts(hourStart) }] }),
    c.fs.query({ from: 'schedule', where: [{ field: 'isActive', op: 'EQUAL', value: true }] }),
    c.fs.query({ from: 'autoBlocks', where: [{ field: 'endAt', op: 'GREATER_THAN', value: ts(hourStart) }] }),
  ])
  const out: FeedItem[] = []
  for (const d of slots) {
    const s = tsOf(d.get('startAt')), e = tsOf(d.get('endAt'))
    if (e > now && s < until) out.push({ id: `slot-${d.id}`, title: String(d.get('title') ?? ''), hosts: d.get('hostName') ? [String(d.get('hostName'))] : [], startAt: s, endAt: e, category: String(d.get('category') ?? ''), source: 'slot' })
  }
  for (let off = 0; off <= days; off++) {
    const probe = now + off * 86_400_000
    const [y, m, dd] = localDate(probe, tz), dow = localParts(probe, tz).dow
    for (const w of weekly) {
      if (!occursOn({ dayOfWeek: w.get('dayOfWeek'), repeat: w.get('repeat'), anchor: w.get('anchor'), weeks: w.get('weeks'), dates: w.get('dates') } as Repeat & { dayOfWeek?: number }, dow, y, m, dd)) continue
      const s = parseClock(String(w.get('startTime') ?? '')); if (s === null) continue
      const e = parseClock(String(w.get('endTime') ?? '')), dur = Number(w.get('durationMin'))
      const endMin = e !== null ? endAfter(s, e) : s + (Number.isFinite(dur) && dur > 0 ? dur : 60)
      const startAt = localToUtc(y, m, dd, s, tz), endAt = localToUtc(y, m, dd, endMin, tz)
      if (endAt > now && startAt < until) out.push({ id: `weekly-${w.id}-${y}${m}${dd}`, title: String(w.get('showName') ?? ''), hosts: Array.isArray(w.get('hostNames')) ? (w.get('hostNames') as unknown[]).map(String) : [], startAt, endAt, category: String(w.get('category') ?? ''), source: 'weekly' })
    }
  }
  const real = out.map(i => [i.startAt, i.endAt] as const)
  for (const d of autos) {
    let s = tsOf(d.get('startAt')); const e = tsOf(d.get('endAt'))
    if (e <= now || s >= until) continue
    // Anything scheduled on top of an auto block takes its place.
    let pieces: [number, number][] = [[s, e]]
    for (const [rs, re] of real) pieces = pieces.flatMap(([a, b]) => (re <= a || rs >= b ? [[a, b]] : [...(rs > a ? [[a, rs] as [number, number]] : []), ...(re < b ? [[re, b] as [number, number]] : [])]))
    pieces.forEach(([a, b], n) => out.push({ id: `auto-${d.id}${n ? '-' + n : ''}`, title: String(d.get('label') ?? ''), hosts: [], startAt: a, endAt: b, category: '', source: 'auto' }))
    s = e
  }
  return out.sort((a, b) => a.startAt - b.startAt)
}
const showOnAirNow = async (c: Ctx) => (await feed(c, 1)).some(i => i.source !== 'auto' && i.startAt <= c.now && i.endAt > c.now)

// ── booth bookkeeping ──
interface BoothShow { title: string; occId: string; startAt: number; endAt: number }
const asShow = (s: HostShow): BoothShow => ({ title: s.title, occId: occurrenceId(s), startAt: s.startAt, endAt: s.endAt })

async function hostedBefore(c: Ctx, uid: string, flag: unknown): Promise<boolean> {
  if (flag === true) return true
  if (flag === false) return false
  const snap = await c.fs.query({ from: 'boothSessions', where: [{ field: 'uid', op: 'EQUAL', value: uid }], limit: 50 })
  const yes = snap.some(d => Number(d.get('liveCount') ?? 0) > 0)
  await c.fs.commit([{ path: `users/${uid}`, merge: { hostedLive: yes } }]).catch(() => {})
  return yes
}

async function boothPermit(c: Ctx, uid: string, a: { level: string; radio: boolean; radioExpired: boolean }, open: { hostedBefore: boolean; showRunning: boolean }) {
  const shows = await hostShows(c, uid, 1)
  const mine = shows.find(s => liveWindowOpen(s, c.now))
  const next = shows.find(s => s.startAt > c.now)
  const nextShow = next ? asShow(next) : null
  if (a.level === 'admin' || a.level === 'director') return { canGoLive: true, reason: '', show: mine ? asShow(mine) : null, nextShow }
  if (!a.radio) return { canGoLive: false, reason: a.radioExpired ? 'Your training has ended. Retake it at babsonradio.com/training to go live.' : 'Take the training at babsonradio.com/training to go live.', show: null, nextShow }
  if (!mine && canGoLiveOpenFloor({ radio: a.radio, hostedBefore: open.hostedBefore, showRunning: open.showRunning })) return { canGoLive: true, reason: '', show: null, nextShow }
  if (!mine) return { canGoLive: false, reason: next ? 'You can go live 30 minutes before your show.' : "You don't have a show booked right now.", show: null, nextShow }
  return { canGoLive: true, reason: '', show: asShow(mine), nextShow }
}

async function logEvent(c: Ctx, sessionId: string, uid: string, name: string, kind: string, text: string) {
  await c.fs.add('boothEvents', { sessionId, uid, name, kind, text, at: ts(c.now) })
}
/** Keeps the sign-in session while the page refreshes its token; starts a new one otherwise. */
async function touchSession(c: Ctx, sessionId: string, info: { uid: string; name: string; email: string; level: string; canGoLive: boolean }): Promise<string> {
  if (sessionId) {
    const d = await c.fs.get(`boothSessions/${sessionId}`)
    if (d && d.get('uid') === info.uid && !d.get('endedAt')) {
      await c.fs.commit([{ path: `boothSessions/${sessionId}`, merge: { lastSeenAt: ts(c.now), canGoLive: info.canGoLive }, mustExist: true }])
      return sessionId
    }
  }
  const id = c.fs.newId()
  await c.fs.commit([{ path: `boothSessions/${id}`, set: { ...info, startedAt: ts(c.now), lastSeenAt: ts(c.now), liveCount: 0, onAirMs: 0, songCount: 0 }, mustNotExist: true }])
  await logEvent(c, id, info.uid, info.name, 'sign_in', '')
  return id
}

export const EVENT_KINDS = ['live_start', 'live_stop', 'song', 'music', 'gap', 'mode', 'rating', 'show', 'sign_out', 'idle_out', 'quiet_ack'] as const
type Kind = (typeof EVENT_KINDS)[number] | 'note'

/** Records one thing that happened in a session and keeps its totals up to date (a read and a guarded write, tried twice, like the site's transaction). */
async function recordEvent(c: Ctx, sessionId: string, uid: string, kind: Kind, text: string) {
  const path = `boothSessions/${sessionId}`
  let name = ''
  for (let attempt = 0; ; attempt++) {
    const d = await c.fs.get(path)
    if (!d || d.get('uid') !== uid) throw new HttpError(404, 'That studio session is over. Sign in again.', 'BR-BTH-003')
    const liveSince = tsOf(d.get('liveSince'))
    const w = { path, merge: { lastSeenAt: ts(c.now) } as Record<string, unknown>, inc: {} as Record<string, number>, remove: [] as string[], updateTime: d.updateTime }
    const stopClock = () => { if (liveSince) { w.inc.onAirMs = Math.max(0, c.now - liveSince); w.remove.push('liveSince') } }
    if (kind === 'live_start') {
      if (!liveSince) w.merge.liveSince = ts(c.now)
      w.inc.liveCount = 1
      if (!d.get('firstLiveAt')) w.merge.firstLiveAt = ts(c.now)
    } else if (kind === 'live_stop') stopClock()
    else if (kind === 'song') w.inc.songCount = 1
    else if (kind === 'music') w.inc.musicCount = 1
    else if (kind === 'rating') w.merge.rating = text
    else if (kind === 'note' || kind === 'quiet_ack' || kind === 'gap' || kind === 'mode' || kind === 'show') { /* nothing to count */ }
    else { stopClock(); if (!d.get('endedAt')) { w.merge.endedAt = ts(c.now); w.merge.endReason = kind } }
    name = String(d.get('name') ?? '')
    try { await c.fs.commit([w]); break } catch (e) { if (e instanceof PreconditionFailed && attempt < 2) continue; throw e }
  }
  await logEvent(c, sessionId, uid, name, kind, text)
  if (kind === 'sign_out' || kind === 'idle_out') {
    const crew = await c.fs.get('boothCrew/current')
    if (crew && crew.get('driverUid') === uid && crew.get('sessionId') === sessionId) await c.fs.commit([{ path: 'boothCrew/current', del: true }]).catch(() => {})
  }
  if (kind === 'live_start' && uid !== BYPASS_UID) await c.fs.commit([{ path: `users/${uid}`, merge: { hostedLive: true } }]).catch(() => {})
}

async function loadCrew(c: Ctx): Promise<CrewDoc | null> {
  const d = await c.fs.get('boothCrew/current')
  if (!d) return null
  return { driverUid: String(d.get('driverUid') ?? ''), driverName: String(d.get('driverName') ?? ''), sessionId: String(d.get('sessionId') ?? ''), updatedAt: Number(d.get('updatedAt') ?? 0), members: (d.get('members') ?? {}) as CrewDoc['members'] }
}
const shownCrew = <T extends { name: string; firstName: string }>(l: T[]): T[] => l.map(p => ({ ...p, name: censor(p.name), firstName: censor(p.firstName) }))
const shownNote = (n: { text: string; by: string; at: number } | null) => (n ? { ...n, text: censor(n.text), by: censor(n.by) } : n)

async function latestNote(c: Ctx) {
  const [d] = await c.fs.query({ from: 'boothNotes', orderBy: { field: 'at', desc: true }, limit: 1 })
  const at = tsOf(d?.get('at'))
  if (!d || c.now - at > 24 * 3_600_000) return null
  return { text: String(d.get('text') ?? ''), by: String(d.get('byName') ?? ''), at }
}
async function adPlan(c: Ctx): Promise<AdPlan> { return cleanAdPlan((await c.fs.get('config/booth'))?.get('ads')) }
async function nextOnAir(c: Ctx, after: number) {
  const n = (await feed(c, 1)).filter(i => i.source !== 'auto' && i.startAt >= after - 60_000 && i.startAt < c.now + 12 * 3_600_000)[0]
  return n ? { title: n.title, hosts: n.hosts, startAt: n.startAt } : null
}

// ── routes ──
type Handler = (c: Ctx) => Promise<Response>

const session: Handler = async c => {
  const secret = secretOf(c.env), b = await readJson(c.req)
  if (!(await attestOk(secret, str(b.nonce, 100), str(b.sig, 100), c.now))) throw new HttpError(403, 'Open this page on the studio PC.', 'BR-BTH-001')
  const { t, a, doc: u } = await user(c)
  if (a.level === 'guest') throw guestError()
  const name = [u?.get('firstName'), u?.get('lastName')].filter(Boolean).join(' ') || String(u?.get('displayName') ?? t.email ?? 'Member')
  const hosted = await hostedBefore(c, t.uid, u?.get('hostedLive'))
  const showRunning = a.radio ? await showOnAirNow(c) : true
  let p = await boothPermit(c, t.uid, a, { hostedBefore: hosted, showRunning })
  const reqId = str(b.sessionId, 64)
  let asked: ReturnType<typeof requestState> = 'none'
  if (!p.canGoLive && a.radio && reqId) {
    const d = await c.fs.get(`boothLiveRequests/${reqId}`)
    asked = requestState(d ? { uid: String(d.get('uid') ?? ''), status: d.get('status') as LiveRequestDoc['status'], at: tsOf(d.get('at')), decidedAt: tsOf(d.get('decidedAt')), until: tsOf(d.get('until')), byName: String(d.get('byName') ?? '') } : null, t.uid, c.now)
  }
  if (asked === 'allowed') p = { ...p, canGoLive: true, reason: '' }
  const canRequest = mayRequest({ canGoLive: p.canGoLive, radio: a.radio, level: a.level })
  const sessionId = await touchSession(c, reqId, { uid: t.uid, name, email: t.email ?? '', level: a.level, canGoLive: p.canGoLive })
  const prev = await loadCrew(c)
  const keep = crewFresh(prev, c.now) && prev!.driverUid === t.uid
  await c.fs.commit([{ path: 'boothCrew/current', set: { driverUid: t.uid, driverName: name, sessionId, updatedAt: c.now, members: keep ? prev!.members : {} } }])
  if (keep && Object.keys(prev!.members).length) await c.fs.commit([{ path: `boothSessions/${sessionId}`, union: { crewUids: Object.keys(prev!.members) }, mustExist: true }]).catch(() => {})
  const tokenExp = c.now + TOKEN_TTL_MS
  const [ads, note, next] = await Promise.all([adPlan(c), latestNote(c).catch(() => null), nextOnAir(c, p.show?.endAt ?? c.now).catch(() => null)])
  const canRecord = a.studio === true, role = boothRole(a.level)
  return json({
    crew: keep ? shownCrew(crewList(prev)) : [], sessionId, name: censor(name), firstName: censor(String(u?.get('firstName') ?? '') || name.split(' ')[0]), level: a.level, role, ...p, ads, note: shownNote(note), next, canRecord, canRequest, liveRequest: asked,
    untrained: !a.radio && !canRecord && a.level !== 'admin' && a.level !== 'director', trainingEnded: !a.radio && !!a.radioExpired,
    token: await signToken(secret, { u: t.uid, n: name, s: sessionId, l: p.canGoLive, r: canRecord, x: mayExitPanel(role), exp: tokenExp }), tokenExp,
  })
}

async function publicNowPlaying(c: Ctx) {
  const base = (c.env.AZURACAST_URL ?? '').replace(/\/+$/, ''), st = c.env.AZURACAST_STATION_ID || '1'
  if (!base) return null
  try {
    const r = await c.fetcher(`${base}/api/nowplaying/${st}`, { signal: AbortSignal.timeout(2500) })
    if (!r.ok) return null
    const j = await r.json() as { now_playing?: { song?: { title?: string; artist?: string; art?: string }; played_at?: number; duration?: number }; live?: { is_live?: boolean; streamer_name?: string }; listeners?: { current?: number } }
    const s = j.now_playing?.song
    return { title: s?.title ?? '', artist: s?.artist ?? '', art: s?.art ?? '', playedAt: (j.now_playing?.played_at ?? 0) * 1000, duration: j.now_playing?.duration ?? 0, isLive: j.live?.is_live === true, streamer: j.live?.streamer_name ?? '', listeners: j.listeners?.current ?? 0 }
  } catch { return null }
}

const idle: Handler = async c => {
  await boothCaller(c)
  const [items, np] = await Promise.all([feed(c, 2), publicNowPlaying(c)])
  return json({
    nowPlaying: np && np.title ? { title: censor(np.title), artist: censor(np.artist), playedAt: np.playedAt, duration: np.duration, live: np.isLive, streamer: np.streamer, art: np.art, listeners: np.listeners } : null,
    items: items.filter(i => i.endAt > c.now && i.startAt < c.now + 36 * 3_600_000).slice(0, 8).map(i => ({ id: i.id, title: i.title, hosts: i.hosts, startAt: i.startAt, endAt: i.endAt, category: i.category, source: i.source })),
    trainingVideoId: c.env.BOOTH_TRAINING_VIDEO_ID ?? '',
  }, NO_STORE)
}

let rulesCache: { at: number; v: ReturnType<typeof readStudioRules> } | null = null
const studioStatus: Handler = async c => {
  await boothCaller(c)
  if (!rulesCache || c.now - rulesCache.at > 20_000) rulesCache = { at: c.now, v: readStudioRules((await c.fs.get('config/studioRules'))?.data) }
  const rules = rulesCache.v ?? DEFAULT_STUDIO
  const snap = await c.fs.query({ from: 'studioBookings', where: [{ field: 'startAt', op: 'GREATER_THAN_OR_EQUAL', value: ts(c.now - rules.maxMinutes * 60_000) }], orderBy: { field: 'startAt' }, limit: 12 })
  const held = snap.map(d => ({ id: d.id, name: String(d.get('name') ?? ''), status: String(d.get('status') ?? ''), startAt: tsOf(d.get('startAt')), endAt: tsOf(d.get('endAt')) }))
    .filter(r => holdsRoom(r) && r.endAt > c.now).slice(0, 3).map(r => ({ id: r.id, startAt: r.startAt, endAt: r.endAt, name: r.name.split(' ')[0] || r.name }))
  const q = quietAt(rules.quiet, c.now)
  return json({ nextBooking: held[0] ?? null, bookings: held, quiet: q, quietUntil: quietUntil(rules.quiet, c.now), quietStartsAt: quietNextStart(rules.quiet, c.now), capacity: rules.capacity, ...(q ? { warning: QUIET_WARNING } : {}) }, NO_STORE)
}

const event: Handler = async c => {
  let uid = BYPASS_UID
  if (c.req.headers.get('authorization')) uid = (await requireUser(c.req, c.project, c.now, c.fetcher)).uid
  else if (!(await attestOk(secretOf(c.env), (c.req.headers.get('x-booth-nonce') ?? '').slice(0, 100), (c.req.headers.get('x-booth-sig') ?? '').slice(0, 100), c.now))) throw new HttpError(403, 'Open this page on the studio PC.', 'BR-BTH-001')
  const b = await readJson(c.req)
  const kind = str(b.kind, 20) as (typeof EVENT_KINDS)[number]
  if (!EVENT_KINDS.includes(kind)) throw new HttpError(400, 'Unknown event.')
  const sessionId = str(b.sessionId, 64)
  if (!sessionId) throw new HttpError(400, 'Missing session.')
  const title = str(b.title, 120), artist = str(b.artist, 120)
  if ((kind === 'song' || kind === 'music') && !title) throw new HttpError(400, 'Type the song title.')
  const mode = cleanMode(b.mode)
  if (kind === 'mode' && !mode) throw new HttpError(400, 'Choose Talk or Music.')
  const rating = cleanRating(b.rating)
  if (kind === 'rating' && !rating) throw new HttpError(400, 'Choose Clean show or Explicit show.')
  const text = kind === 'song' ? songText(b.text) || [artist, title].filter(Boolean).join(' - ') : ''
  if (kind === 'song') await assertClean(c, title, artist, text)
  const detail = kind === 'song' || kind === 'music' ? [artist, title].filter(Boolean).join(' - ') : kind === 'quiet_ack' ? 'quiet hours' : kind === 'mode' ? mode : kind === 'rating' ? rating : ''
  await recordEvent(c, sessionId, uid, kind, detail)
  const at = ts(c.now)
  const now = (patch: Record<string, unknown>) => nowDoc(c, sessionId, patch)
  const tl = (row: Record<string, unknown>) => c.fs.add('boothTimeline', { sessionId, uid, kind: row.kind, mode: row.mode ?? '', title: row.title ?? '', artist: row.artist ?? '', art: row.art ?? '', bed: row.bed === true, at })
  if (kind === 'quiet_ack' || kind === 'rating') return json({ ok: true })
  if (kind === 'show') {
    const hosts = Array.isArray(b.hosts) ? b.hosts.slice(0, 8).map(h => str(h, 60)).filter(Boolean) : []
    await assertClean(c, title, ...hosts)
    await now({ showName: title, hosts })
    return json({ ok: true })
  }
  if (kind === 'music') {
    // Only this station's own pictures are kept (same rule as the site: the picture must be on the AzuraCast host).
    const art = allowedArt(str(b.art, 400), c.env.AZURACAST_URL), bed = b.bed === true
    await Promise.all([now({ title, artist, art, bed }), tl({ kind: 'track', title, artist, art, bed })])
    return json({ ok: true })
  }
  if (kind === 'gap') { await Promise.all([now({ title: '', artist: '', art: '', bed: false }), tl({ kind: 'gap' })]); return json({ ok: true }) }
  if (kind === 'mode') { await Promise.all([now({ mode }), tl({ kind: 'mode', mode })]); return json({ ok: true }) }
  if (kind === 'song') {
    await Promise.all([now({ title, artist, art: '', bed: false }), tl({ kind: 'track', title, artist })])
    return json({ ok: true, text, sig: await cleanSig(secretOf(c.env), text) })
  }
  if (kind !== 'live_start') await clearNow(c, sessionId)
  return json({ ok: true })
}
/** The picture's address must be on the AzuraCast host over http(s); anything else becomes no picture (lib/artProxy.ts allowedArtUrl does the full check on the site). */
function allowedArt(url: string, azura?: string): string {
  try { const u = new URL(url), h = new URL(azura ?? '').host; return (u.protocol === 'https:' || u.protocol === 'http:') && u.host === h ? u.toString() : '' } catch { return '' }
}
async function nowDoc(c: Ctx, sessionId: string, patch: Record<string, unknown>) {
  const d = await c.fs.get('boothNowPlaying/current')
  const base = d && d.get('sessionId') === sessionId ? d.data : {}
  await c.fs.commit([{ path: 'boothNowPlaying/current', set: { ...base, ...patch, sessionId, at: ts(c.now) } }])
}
async function clearNow(c: Ctx, sessionId: string) {
  const d = await c.fs.get('boothNowPlaying/current')
  if (d && d.get('sessionId') === sessionId) await c.fs.commit([{ path: 'boothNowPlaying/current', del: true }])
}

const note: Handler = async c => {
  const { t, doc: u } = await member(c)
  const b = await readJson(c.req)
  const text = str(b.text, 300), sessionId = str(b.sessionId, 64)
  if (!text) throw new HttpError(400, 'Write a note first.')
  await assertClean(c, text, '')
  await c.fs.add('boothNotes', { text, by: t.uid, byName: u?.get('firstName') ?? u?.get('displayName') ?? '', at: ts(c.now) })
  if (sessionId) await recordEvent(c, sessionId, t.uid, 'note', text).catch(() => {})
  return json({ ok: true })
}

const checkText: Handler = async c => {
  await requireUser(c.req, c.project, c.now, c.fetcher)
  const b = await readJson(c.req)
  const texts = (Array.isArray(b.texts) ? b.texts : []).slice(0, 20).map(t => str(t, 300)).filter(Boolean)
  await assertClean(c, ...texts)
  return json({ ok: true })
}

const tries = { n: 0, until: 0 }
const bypass: Handler = async c => {
  const secret = secretOf(c.env), b = await readJson(c.req)
  const nonce = c.req.headers.get('x-booth-nonce') ?? str(b.nonce, 100), sig = c.req.headers.get('x-booth-sig') ?? str(b.sig, 100)
  if (!(await attestOk(secret, nonce.slice(0, 100), sig.slice(0, 100), c.now))) throw new HttpError(403, 'Open this page on the studio PC.', 'BR-BTH-001')
  const pin = str(b.pin, 20)
  if (!pin) throw new HttpError(400, 'Enter the admin PIN, or sign in.')
  const expected = c.env.BOOTH_EMERGENCY_PIN ?? ''
  if (expected.length < 4) throw new HttpError(503, 'The emergency PIN is not set up.', 'BR-BTH-004')
  if (c.now < tries.until) throw new HttpError(429, 'Too many tries. Wait 5 minutes.', 'BR-BTH-005')
  const given = utf8(pin), want = utf8(expected)
  if (!same(given, want)) {
    if (++tries.n >= 5) { tries.until = c.now + 5 * 60_000; tries.n = 0 }
    throw new HttpError(403, 'Wrong PIN.', 'BR-BTH-006')
  }
  tries.n = 0
  const name = 'Studio PC (emergency)'
  const sessionId = await touchSession(c, str(b.sessionId, 64), { uid: BYPASS_UID, name, email: '', level: 'bypass', canGoLive: true })
  const tokenExp = c.now + TOKEN_TTL_MS
  const [ads, nt, next] = await Promise.all([adPlan(c), latestNote(c).catch(() => null), nextOnAir(c, c.now).catch(() => null)])
  return json({
    sessionId, name, firstName: 'Studio', level: 'bypass', role: 'student', canGoLive: true, canRecord: true, signInToLive: false, reason: '', show: null, nextShow: null, ads, note: shownNote(nt), next,
    token: await signToken(secret, { u: BYPASS_UID, n: name, s: sessionId, l: true, r: true, x: false, exp: tokenExp }), tokenExp,
  })
}

const EMOJIS = ['🔥', '❤️', '🦫', '🤘']
const live: Handler = async c => {
  await member(c)
  const [np, items] = await Promise.all([publicNowPlaying(c), feed(c, 1)])
  const cur = items.filter(i => i.startAt <= c.now && i.endAt > c.now).sort((a, b) => (a.source === 'auto' ? 1 : 0) - (b.source === 'auto' ? 1 : 0))[0]
  const isShow = !!cur && cur.source !== 'auto'
  const occId = cur ? (cur.source === 'slot' ? occurrenceId({ key: `slot:${cur.id.slice(5)}`, startAt: cur.startAt }) : cur.source === 'weekly' ? occurrenceId({ key: `weekly:${cur.id.split('-')[1]}`, startAt: cur.startAt }) : '') : ''
  const base = { listeners: np?.listeners ?? 0, isLive: np?.isLive ?? false, occId, showTitle: isShow ? cur!.title : '', showEnd: cur?.endAt ?? 0 }
  if (!occId || !isShow) return json({ ...base, reactions: {}, recentReactions: {}, requestsOpen: false, requests: [] })
  const [rx, rq, list] = await Promise.all([c.fs.get(`reactions/${occId}`), c.fs.get(`liveRequests/${occId}`), c.fs.query({ from: 'songRequests', where: [{ field: 'occId', op: 'EQUAL', value: occId }] })])
  const counts = (rx?.get('counts') ?? {}) as Record<string, number>, buckets = (rx?.get('buckets') ?? {}) as Record<string, Record<string, number>>
  const total: Record<string, number> = {}, recent: Record<string, number> = {}
  for (const e of new Set([...EMOJIS, ...Object.keys(counts)])) { total[e] = counts[e] ?? 0; recent[e] = 0 }
  const cutoff = Math.floor(c.now / 60_000) - 2
  for (const [m, by] of Object.entries(buckets)) if (Number(m) >= cutoff) for (const e of Object.keys(by)) recent[e] = (recent[e] ?? 0) + (by[e] ?? 0)
  return json({
    ...base, reactions: total, recentReactions: recent, requestsOpen: !!rq && rq.get('open') === true,
    requests: list.map(d => ({ id: d.id, text: String(d.get('text') ?? ''), name: String(d.get('name') ?? ''), at: tsOf(d.get('at')) })).sort((a, b) => b.at - a.at).slice(0, 20),
  })
}

const takeover: Handler = async c => {
  const b = await readJson(c.req)
  if (!(await attestOk(secretOf(c.env), str(b.nonce, 100), str(b.sig, 100), c.now))) throw new HttpError(403, 'Open this page on the studio PC.', 'BR-BTH-001')
  const crew = await loadCrew(c)
  if (!crewFresh(crew, c.now)) throw new HttpError(409, 'The studio crew is gone. Scan the door code again.', 'BR-BTH-011')
  const old = await c.fs.get(`users/${crew.driverUid}`)
  const h = handOff(crew, str(b.uid, 128), String(old?.get('firstName') ?? '') || crew.driverName.split(' ')[0], c.now)
  if (!h) throw new HttpError(404, 'That person is not in the studio crew.', 'BR-BTH-012')
  await recordEvent(c, crew.sessionId, crew.driverUid, 'sign_out', 'handed over to ' + h.newDriver.name).catch(() => {})
  await c.fs.commit([{ path: 'boothCrew/current', set: { ...h.doc } }])
  return json({ customToken: await customToken(c, h.newDriver.uid), firstName: censor(h.newDriver.firstName) }, NO_STORE)
}
/** A Firebase custom sign-in token for a person (what adminAuth().createCustomToken makes), signed with the service account. */
async function customToken(c: Ctx, uid: string): Promise<string> {
  const iat = Math.floor(c.now / 1000)
  return signJwt(await c.fs.key(), { alg: 'RS256', typ: 'JWT' }, {
    iss: c.fs.sa.client_email, sub: c.fs.sa.client_email, aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit', iat, exp: iat + 3600, uid,
  })
}

const studioCheckin: Handler = async c => {
  const { t } = await member(c)
  const rows = (await c.fs.query({ from: 'studioBookings', where: [{ field: 'uid', op: 'EQUAL', value: t.uid }] }))
    .map(d => ({ id: d.id, status: String(d.get('status') ?? ''), startAt: tsOf(d.get('startAt')), endAt: tsOf(d.get('endAt')), updateTime: d.updateTime }))
  const open = rows.filter(r => holdsRoom(r) && c.now >= r.startAt - 15 * 60_000 && c.now < r.endAt).sort((a, b) => a.startAt - b.startAt)
  const mine = open.find(r => r.status === 'booked')
  if (!mine) return json(open[0] ? { ok: true, checkedIn: false, bookingId: open[0].id } : { ok: true, checkedIn: false })
  try { await c.fs.commit([{ path: `studioBookings/${mine.id}`, merge: { status: 'checked-in', checkedInAt: ts(c.now) }, updateTime: mine.updateTime }]) } catch (e) { if (e instanceof PreconditionFailed) return json({ ok: true, checkedIn: false, bookingId: mine.id }); throw e }
  return json({ ok: true, checkedIn: true, bookingId: mine.id })
}

/** Who a "Record a show" call is for: the studio PC with the person's control token, or the person signed in with the Studio badge. */
async function recordingCaller(c: Ctx, b: Record<string, unknown>, live: boolean) {
  const nonce = c.req.headers.get('x-booth-nonce') ?? '', sig = c.req.headers.get('x-booth-sig') ?? ''
  if (nonce || sig) {
    const secret = secretOf(c.env)
    if (!(await attestOk(secret, nonce.slice(0, 100), sig.slice(0, 100), c.now))) throw new HttpError(403, 'Open this page on the studio PC.', 'BR-BTH-001')
    const tok = await readToken(secret, str(b.token, 3000))
    const bad = pcRecorderProblem(tok, c.now, 14 * 86_400_000, live)
    if (bad) throw new HttpError(bad.status, bad.message, bad.code)
    return { uid: tok!.u, viaPc: true, sessionId: String(tok!.s ?? '') }
  }
  const { t, a } = await user(c)
  if (!a.studio) throw new HttpError(403, 'Take the training at babsonradio.com/training to record in the studio.', 'BR-BKG-007')
  return { uid: t.uid, viaPc: false, sessionId: '' }
}
async function crewForRecording(c: Ctx, o: { uid: string; sessionId?: string; bookingId?: string }): Promise<string[]> {
  const out = new Set<string>()
  const [ss, bk] = await c.fs.getAll([o.sessionId ? `boothSessions/${o.sessionId}` : '', o.bookingId ? `studioBookings/${o.bookingId}` : ''].filter(Boolean))
    .then(r => (o.sessionId && o.bookingId ? r : o.sessionId ? [r[0], null] : [null, r[0]]))
  if (ss && ss.get('uid') === o.uid) for (const u of (ss.get('crewUids') as unknown[] | undefined) ?? []) out.add(String(u))
  if (bk && bk.get('uid') === o.uid) for (const g of (bk.get('guests') as { uid?: string }[] | undefined) ?? []) if (g.uid) out.add(String(g.uid))
  out.delete(o.uid); out.delete('')
  return [...out].slice(0, 8)
}

const recordingsStart: Handler = async c => {
  const b = await readJson(c.req)
  const raw = cleanLiveShow(b.live)
  const liveShow = raw && { ...raw, hosts: raw.hosts.map(censor), description: censor(raw.description) }
  const who = await recordingCaller(c, b, !!liveShow)
  const title = liveShow ? censor(str(b.title, 80)) : str(b.title, 80)
  if (!title) throw new HttpError(400, 'Give the recording a title.')
  if (!liveShow) await assertClean(c, title, '')
  const bookingId = liveShow ? '' : str(b.bookingId, 100), requestId = liveShow ? '' : str(b.requestId, 100)
  if (bookingId) { const bk = await c.fs.get(`studioBookings/${bookingId}`); if (!bk || bk.get('uid') !== who.uid) throw new HttpError(404, 'Booking not found.', 'BR-BKG-006') }
  if (requestId) { const rq = await c.fs.get(`slotRequests/${requestId}`); if (!rq || rq.get('requesterUid') !== who.uid || rq.get('type') !== 'prerecorded') throw new HttpError(404, 'Show not found.', 'BR-REC-003') }
  const crewUids = await crewForRecording(c, { uid: who.uid, sessionId: who.sessionId, bookingId })
  const rating = liveShow ? liveShow.rating : cleanRating(b.rating)
  const doc: Record<string, unknown> = {
    uid: who.uid, title, ...(rating ? { rating } : {}), ...(crewUids.length ? { crewUids } : {}), ...(who.sessionId ? { sessionId: who.sessionId } : {}), ...(bookingId ? { bookingId } : {}),
    ...(requestId ? { forRequestId: requestId, cleanConfirmed: b.cleanConfirmed === true } : {}),
    ...(liveShow ? { kind: 'live', live: liveShow } : {}), azuracastPath: '', durationSec: 0, status: 'recording', createdAt: ts(c.now), ...(who.viaPc ? { fromStudioPc: true } : {}),
  }
  const pcId = cleanRecordingId(b.id)
  if (!pcId) return json({ id: await c.fs.add('recordings', doc) })
  try { await c.fs.commit([{ path: `recordings/${pcId}`, set: doc, mustNotExist: true }]) } catch (e) {
    if (!(e instanceof PreconditionFailed)) throw e
    const d = await c.fs.get(`recordings/${pcId}`)
    if (d && d.get('uid') !== who.uid) throw new HttpError(409, 'That recording id is taken.', 'BR-REC-001')
  }
  return json({ id: pcId })
}

const recordingsComplete: Handler = async c => {
  const b = await readJson(c.req)
  const who = await recordingCaller(c, b, true)
  const id = str(b.id, 100), path = cleanPath(b.azuracastPath), dur = Math.round(Number(b.durationSec))
  if (!id || !path || !Number.isFinite(dur) || dur < 1 || dur > 86_400) throw new HttpError(400, 'Send the recording id, its AzuraCast path and its length in seconds.')
  const d = await c.fs.get(`recordings/${id}`)
  if (!d || d.get('uid') !== who.uid) throw new HttpError(404, 'Recording not found.', 'BR-REC-001')
  const first = d.get('status') === 'recording' || d.get('status') === 'uploading'
  if (first) {
    try { await c.fs.commit([{ path: `recordings/${id}`, merge: { azuracastPath: path, durationSec: dur, status: 'uploaded', uploadedAt: ts(c.now) }, updateTime: d.updateTime }]) } catch (e) { if (!(e instanceof PreconditionFailed)) throw e }
  }
  // The library entry, the "View your recorded show" email and attaching to a pre-recorded show are made by the site. The recording is safe in AzuraCast and
  // marked uploaded; the site makes the entry when it is back (the studio PC calls again for a live show, the Members page tries again for the owner).
  if (d.get('kind') === 'live') throw new HttpError(503, 'The recording is saved; the library entry will be made on the next try.')
  return json({ ok: true, attached: false, ...(first && d.get('forRequestId') ? { warning: 'Saved. Attach it to your show on babsonradio.com when the site is back.' } : {}) })
}

const wordsSeen = new Map<string, number[]>()
export const wordsCheck: Handler = async c => {
  const { t, a } = await user(c)
  if (a.level === 'guest') throw new HttpError(403, 'This is for Babson, Olin and Wellesley students.', 'BR-PERM-001')
  if (!a.studio && !a.radio) throw new HttpError(403, 'The phrase reference is for trained members. Finish the training at babsonradio.com/training first.')
  const recent = (wordsSeen.get(t.uid) ?? []).filter(x => c.now - x < 60_000)
  if (recent.length >= 30) throw new HttpError(429, 'Too many checks. Wait a minute and try again.')
  recent.push(c.now); wordsSeen.set(t.uid, recent)
  if (wordsSeen.size > 2000) wordsSeen.clear()
  const q = (new URL(c.req.url).searchParams.get('q') ?? '').slice(0, PHRASE_MAX)
  if (!q.trim()) throw new HttpError(400, 'Type a word or phrase first.')
  const { custom } = await loadWords(c)
  const rank: PhraseTier[] = ['clean', 'crude', 'explicit', 'banned']
  const tier = findAll(q, custom).reduce<PhraseTier>((w, h) => (rank.indexOf(h.tier) > rank.indexOf(w) ? h.tier : w), 'clean')
  return json({ tier }, NO_STORE)
}

const needsSite: Handler = async () => { throw new HttpError(503, NEEDS_SITE, 'BR-BTH-006') }

/** path (after /api/) and method -> handler. Anything not listed is not answered by the fallback. */
export const ROUTES: Record<string, Handler> = {
  'POST booth/session': session, 'GET booth/idle': idle, 'GET booth/studio-status': studioStatus, 'POST booth/event': event, 'POST booth/note': note,
  'POST booth/check-text': checkText, 'POST booth/bypass': bypass, 'GET booth/live': live, 'POST booth/takeover': takeover, 'POST booth/studio-checkin': studioCheckin,
  'POST booth/recordings/start': recordingsStart, 'POST booth/recordings/complete': recordingsComplete, 'GET words/check': wordsCheck,
  'POST booth/door': needsSite, 'GET booth/door': needsSite, 'POST booth/door-claim': needsSite, 'GET booth/guest': needsSite, 'POST booth/guest': needsSite,
  'POST booth/guest-add': needsSite, 'POST booth/live-request': needsSite, 'GET booth/live-request': needsSite,
}
void RETENTION; void b64u; void importPrivateKey
