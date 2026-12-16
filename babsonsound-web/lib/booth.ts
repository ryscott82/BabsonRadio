import { createHmac, timingSafeEqual } from 'node:crypto'

// Studio PC ("booth"): the kiosk page on babsonradio.com talks to a small helper on the studio PC (tools/studio-helper),
// which drives BUTT. Both sides share STUDIO_PC_SECRET. Two things are signed with it:
//  - attest: the helper signs a fresh nonce, so the server knows a sign-in really happened on the studio PC.
//  - control token: the server signs a short-lived token for whoever is signed in on the studio PC; the helper only obeys
//    requests that carry one. Going live and sending songs need l=true; ending the stream works with any valid token. The helper repeats this exact format in plain JS (tools/studio-helper/helper.mjs).

export const BOOTH_HELPER_PORT = 7781
export const BOOTH_HELPER_ORIGIN = `http://127.0.0.1:${BOOTH_HELPER_PORT}`
/** The booth page as the studio PC serves it (the helper serves the page and its pictures, so the panel keeps working when the website is down). */
export const LOCAL_BOOTH_URL = `${BOOTH_HELPER_ORIGIN}/booth`
export const SITE_ORIGIN = 'https://babsonradio.com'
/** This page came from the studio PC's helper, not from the website. */
export const boothIsLocal = () => typeof window !== 'undefined' && window.location.origin === BOOTH_HELPER_ORIGIN
/** A website page to open from the booth: on the PC's own copy of the booth it has to be the full website address. */
export const siteHref = (path: string) => (boothIsLocal() ? SITE_ORIGIN + path : path)
export const TOKEN_TTL_MS = 15 * 60_000
export const NONCE_MAX_AGE_MS = 2 * 60_000
/** Hosts can go live from this long before their show starts until this long after it ends. */
export const LIVE_EARLY_MS = 30 * 60_000
export const LIVE_LATE_MS = 30 * 60_000

const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url')
const mac = (secret: string, msg: string) => createHmac('sha256', secret).update(msg).digest()
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b)

/** u: uid, n: name, s: studio session id, l: may go live (false = may only end the stream), r: may use Record a show (Studio badge), exp: ms. */
export interface BoothClaims { u: string; n: string; s: string; l: boolean; r?: boolean; /** may use the helper's Exit panel (E-board and Admin only) */ x?: boolean; exp: number }

/** What the booth page may show: students never see the Exit panel button; E-board and Admin do. */
export type BoothRole = 'student' | 'eboard' | 'admin'
export const boothRole = (level: string): BoothRole => (level === 'admin' ? 'admin' : level === 'director' ? 'eboard' : 'student')
/** The control token flag the helper checks before /exit-booth. Only true for E-board and Admin; the bypass and students never get it. */
export const mayExitPanel = (role: BoothRole) => role !== 'student'
/** For the helper: a token without x:true must be refused at /exit-booth. */
export const tokenMayExit = (c: BoothClaims | null) => !!c && c.x === true

export function signToken(secret: string, c: BoothClaims): string {
  const body = b64(JSON.stringify(c))
  return `${body}.${b64(mac(secret, `ctl:${body}`))}`
}

export function verifyToken(secret: string, token: string, now = Date.now()): BoothClaims | null {
  const [body, sig, extra] = token.split('.')
  if (!body || !sig || extra !== undefined) return null
  if (!same(Buffer.from(sig, 'base64url'), mac(secret, `ctl:${body}`))) return null
  try {
    const c = JSON.parse(Buffer.from(body, 'base64url').toString()) as BoothClaims
    return typeof c.exp === 'number' && c.exp > now && typeof c.u === 'string' ? c : null
  } catch { return null }
}

/** The claims of a token this site signed, even an expired one (the caller decides how old is too old). */
export function readToken(secret: string, token: string): BoothClaims | null {
  const [body, sig, extra] = token.split('.')
  if (!body || !sig || extra !== undefined) return null
  if (!same(Buffer.from(sig, 'base64url'), mac(secret, `ctl:${body}`))) return null
  try {
    const c = JSON.parse(Buffer.from(body, 'base64url').toString()) as BoothClaims
    return typeof c.exp === 'number' && typeof c.u === 'string' ? c : null
  } catch { return null }
}
/** A recording made on the studio PC can reach this site up to this long after its token ran out (the PC keeps retrying while the site is down). */
export const RECORDING_TOKEN_MAX_AGE_MS = 14 * 86_400_000

// ── Words that go out to listeners ───────────────────────────
/** How a typed track title is tidied before it is checked and sent (the studio helper does exactly the same, in helper.mjs). */
export const songText = (v: unknown) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 200)
/** The site's signature on text that passed the word filter. The helper only sends a track title to BUTT (the stream) with this signature,
 *  so nothing typed at the booth reaches listeners without being checked against Admin > Blocked words. */
export const cleanSig = (secret: string, text: string) => mac(secret, `clean:${text}`).toString('hex')

/** Nonce made by the page: "<ms>.<random>". */
export const attestSig = (secret: string, nonce: string) => mac(secret, `attest:${nonce}`).toString('hex')

export function verifyAttest(secret: string, nonce: string, sig: string, now = Date.now()): boolean {
  const m = /^(\d{12,14})\.[A-Za-z0-9]{8,64}$/.exec(nonce)
  if (!m || Math.abs(now - Number(m[1])) > NONCE_MAX_AGE_MS) return false
  if (!/^[0-9a-f]{64}$/.test(sig)) return false
  return same(Buffer.from(sig, 'hex'), Buffer.from(attestSig(secret, nonce), 'hex'))
}

export const liveWindowOpen = (s: { startAt: number; endAt: number }, now: number) =>
  now >= s.startAt - LIVE_EARLY_MS && now <= s.endAt + LIVE_LATE_MS

// ── Level meter targets ──────────────────────────────────────
// One set of lines for everything: the colours on the bar, the labels beside it (Too loud, Sweet spot, Good, Too quiet), the word under it
// and the advice all come from the loudness of the last minute (the right-hand column). So the word always matches where the column sits.
// Peaks that clip are a separate note ("Peaks are clipping"); they don't change the word, because the column can be in the sweet spot while
// a few hits clip.
/** The station's music is normalized to -14 LUFS (tools/normalize_loudness.py), so live shows aim for the same. */
export const TARGET_LUFS = -14
/** The right-hand column, the word and the advice: gated loudness of the last minute. */
export const LONG_WINDOW_MS = 60_000
/** Red ("Too loud") above LOUD_LUFS, yellow ("Sweet spot") from YELLOW_FROM_LUFS, green ("Good") from QUIET_LUFS, below that "Too quiet". */
export const LOUD_LUFS = -7
export const YELLOW_FROM_LUFS = -16
export const QUIET_LUFS = -19
/** Once in a zone, the word stays until the level is this far past the line, so it doesn't flicker on a line. */
export const ZONE_HYSTERESIS_LU = 0.5
/** No "Too quiet" this long after going live, after a track change, or when the meter starts (the minute is still filling). */
export const QUIET_WARMUP_MS = 12_000
/** Clipping: the peak within 0.5 dB of full scale in at least 5 of the last 10 seconds. The note stays a few seconds once it shows. */
export const CLIP_DBFS = -0.5
export const PEAK_SECONDS = 5
export const PEAK_WINDOW_MS = 10_000
export const CLIP_HOLD_MS = 5_000
/** Below this peak the input counts as silent. */
export const SILENT_DBFS = -55
/** BS.1770 gating: blocks below -70 LUFS are ignored, then blocks more than 10 LU under the running average. */
export const ABS_GATE_LUFS = -70
export const REL_GATE_LU = 10

/** quiet = Too quiet, good = Good, near = Sweet spot, loud = Too loud: the four labels beside the bar. */
export type LevelState = 'off' | 'silent' | 'quiet' | 'good' | 'near' | 'loud'
type Zone = 'quiet' | 'good' | 'near' | 'loud'
const ZONE_ORDER: Zone[] = ['quiet', 'good', 'near', 'loud']
const ZONE_FLOOR: Record<Zone, number> = { quiet: -Infinity, good: QUIET_LUFS, near: YELLOW_FROM_LUFS, loud: LOUD_LUFS }

/** Which label the minute's loudness sits against. With `prev`, it only moves to another zone once the level is ZONE_HYSTERESIS_LU past the line. */
export function zoneOf(lufs: number, prev?: LevelState): Zone {
  const raw: Zone = lufs > LOUD_LUFS ? 'loud' : lufs >= YELLOW_FROM_LUFS ? 'near' : lufs >= QUIET_LUFS ? 'good' : 'quiet'
  if (!prev || !ZONE_ORDER.includes(prev as Zone) || raw === prev) return raw
  const p = prev as Zone, up = ZONE_ORDER.indexOf(raw) > ZONE_ORDER.indexOf(p)
  // Moving up: must clear the floor of the next zone up by the margin. Moving down: must drop the margin under the current zone's floor.
  if (up) { const next = ZONE_ORDER[ZONE_ORDER.indexOf(p) + 1]; return lufs >= ZONE_FLOOR[next] + ZONE_HYSTERESIS_LU ? raw : p }
  return lufs < ZONE_FLOOR[p] - ZONE_HYSTERESIS_LU ? raw : p
}

/** The word: silent on the raw input; otherwise the zone of the last minute (no "Too quiet" while it warms up). */
export function levelState(i: { peakDb: number; lufs: number; prev?: LevelState; warm: boolean }): LevelState {
  if (!Number.isFinite(i.peakDb) || i.peakDb < SILENT_DBFS) return 'silent'
  if (!Number.isFinite(i.lufs)) return 'good'
  const z = zoneOf(i.lufs, i.prev)
  return z === 'quiet' && !i.warm ? 'good' : z
}

export interface ClipTracker { secs: number[]; until: number; clipping: boolean }
export const newClipTracker = (): ClipTracker => ({ secs: [], until: 0, clipping: false })
/** Advance the clipping note. `peakDb` is the recent peak with BUTT's gain. */
export function stepClip(t: ClipTracker, now: number, peakDb: number): ClipTracker {
  const sec = Math.floor(now / 1000), oldest = Math.floor((now - PEAK_WINDOW_MS) / 1000)
  const secs = (peakDb >= CLIP_DBFS && t.secs[t.secs.length - 1] !== sec ? [...t.secs, sec] : t.secs).filter(x => x > oldest)
  const until = secs.length >= PEAK_SECONDS ? now + CLIP_HOLD_MS : t.until
  return { secs, until, clipping: now < until }
}

/** What the big word says, and its colour tone. */
export type Tone = 'ok' | 'warn' | 'caution' | 'off'
export function levelWord(state: LevelState): { word: string; tone: Tone } {
  switch (state) {
    case 'off': return { word: 'Meter off', tone: 'off' }
    case 'silent': return { word: 'No sound', tone: 'warn' }
    case 'quiet': return { word: 'Too quiet', tone: 'caution' }
    case 'near': return { word: 'Sweet spot', tone: 'ok' }
    case 'loud': return { word: 'Too loud', tone: 'warn' }
    default: return { word: 'Good', tone: 'ok' }
  }
}

/** Which way to move the mixer and roughly how far, to reach the middle of the sweet spot. Hosts don't think in LUFS, so the size is in
 *  words. Only for Too quiet and Too loud: the advice never disagrees with the label the column sits against. */
export function levelAdvice(lufs: number, state: LevelState): { dir: 'up' | 'down' | 'ok'; amount: string; db: number } {
  if (state === 'loud') {
    if (!Number.isFinite(lufs)) return { dir: 'down', amount: 'now', db: 6 }
    const db = Math.max(3, Math.round(lufs - TARGET_LUFS))
    return { dir: 'down', amount: db < 6 ? 'a little' : db < 10 ? 'some' : 'a lot', db }
  }
  if (state === 'quiet' && Number.isFinite(lufs)) {
    const db = Math.round(TARGET_LUFS - lufs)
    return { dir: 'up', amount: db < 8 ? 'a little' : db < 13 ? 'some' : 'a lot', db }
  }
  return { dir: 'ok', amount: '', db: 0 }
}

/** BS.1770 loudness from a mean square of K-weighted samples. */
export const lufsOf = (meanSquare: number) => (meanSquare > 0 ? -0.691 + 10 * Math.log10(meanSquare) : -Infinity)

/** Gated loudness over a window of 400 ms block mean squares (BS.1770-style): drops blocks under -70 LUFS, then blocks more than
 *  10 LU under the average of what is left, so silent gaps and quiet passages do not drag the average down. -Infinity if nothing is left. */
export function gatedLufs(blocks: number[]): number {
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const loud = blocks.filter(b => lufsOf(b) > ABS_GATE_LUFS)
  if (!loud.length) return -Infinity
  const floor = lufsOf(mean(loud)) - REL_GATE_LU
  const kept = loud.filter(b => lufsOf(b) > floor)
  return kept.length ? lufsOf(mean(kept)) : -Infinity
}

export const dbOf = (amp: number) => (amp > 0 ? 20 * Math.log10(amp) : -Infinity)

// ── Ad breaks ───────────────────────────────────────────────
/** Station-wide ad break times (minutes past every hour) and how long each lasts. Set in Settings → Studio PC log. */
export interface AdPlan { enabled: boolean; minutes: number[]; lengthSec: number }
export const DEFAULT_ADS: AdPlan = { enabled: false, minutes: [20, 50], lengthSec: 120 }

export function cleanAdPlan(v: unknown): AdPlan {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<AdPlan>
  const minutes = [...new Set((Array.isArray(o.minutes) ? o.minutes : DEFAULT_ADS.minutes)
    .map(Number).filter(m => Number.isInteger(m) && m >= 0 && m <= 59))].sort((a, b) => a - b).slice(0, 12)
  const len = Math.round(Number(o.lengthSec))
  return { enabled: o.enabled === true, minutes, lengthSec: Number.isFinite(len) && len >= 15 && len <= 900 ? len : DEFAULT_ADS.lengthSec }
}

/** The ad break that is on now, or the next one, by the studio PC's own clock. */
export function adBreak(plan: AdPlan, now: number): { start: number; end: number; now: boolean } | null {
  if (!plan.enabled || !plan.minutes.length) return null
  const hour = new Date(now); hour.setMinutes(0, 0, 0)
  const len = plan.lengthSec * 1000
  for (let h = -1; h <= 1; h++) {
    for (const m of plan.minutes) {
      const start = hour.getTime() + h * 3_600_000 + m * 60_000
      if (now < start + len) return { start, end: start + len, now: now >= start }
    }
  }
  return null
}

// ── Auto level ──────────────────────────────────────────────
// The meter hears the mixer before BUTT, so what goes out is (input + BUTT gain). Each second the page nudges BUTT's gain
// toward the target: slowly (no pumping), only while there is sound (pauses don't push it up), and down fast on clipping.
export const AUTO_GAIN_RANGE: [number, number] = [-12, 12]
const STEP_UP_DB = 0.5, STEP_DOWN_DB = 1, DEADBAND_DB = 1, CLIP_DROP_DB = 3, SOUND_LUFS = -40

export function nextGain(gainDb: number, shortLufs: number, momentaryLufs: number, clipped: boolean): number {
  const clamp = (v: number) => Math.max(AUTO_GAIN_RANGE[0], Math.min(AUTO_GAIN_RANGE[1], v))
  if (clipped) return clamp(gainDb - CLIP_DROP_DB)
  if (!Number.isFinite(shortLufs) || !Number.isFinite(momentaryLufs) || momentaryLufs < SOUND_LUFS) return gainDb
  const out = shortLufs + gainDb
  const err = TARGET_LUFS - out
  if (Math.abs(err) <= DEADBAND_DB) return gainDb
  return clamp(gainDb + (err > 0 ? Math.min(err, STEP_UP_DB) : Math.max(err, -STEP_DOWN_DB)))
}

/** One auto-level step (dB) from a meter that already hears the gain: the same rules as nextGain, measured from where the level is now. */
export function autoStep(shortLufs: number, momentaryLufs: number, clipped: boolean): number {
  return nextGain(0, shortLufs, momentaryLufs, clipped)
}

// ── Quiet hours and bookings on the booth page ──────────────
export const QUIET_BANNER = 'Quiet hours: keep the volume as low as possible. No loud DJ sets.'
export const QUIET_SOON_MS = 15 * 60_000
export const BOOKING_SOON_MS = 90 * 60_000

/** What /api/booth/studio-status says (only the parts the page uses). */
export interface StudioStatus {
  quiet: boolean; quietUntil: number | null; quietStartsAt: number | null
  bookings: { id: string; startAt: number; endAt: number; name: string }[]
}

/** The quiet-hours banner at `now`, from a status that may be a few minutes old. Warning only: it never blocks anything.
 *  'on' while quiet (until = when it ends, if known); 'soon' from 15 minutes before quiet hours start (inMs counts down). */
export function quietBanner(st: Pick<StudioStatus, 'quiet' | 'quietUntil' | 'quietStartsAt'> | null, now: number):
  { kind: 'on'; until: number | null } | { kind: 'soon'; inMs: number; startsAt: number } | null {
  if (!st) return null
  if (st.quiet && (st.quietUntil === null || now < st.quietUntil)) return { kind: 'on', until: st.quietUntil }
  const s = st.quietStartsAt
  if (s === null || !Number.isFinite(s)) return null
  if (now >= s) return { kind: 'on', until: null }
  if (s - now <= QUIET_SOON_MS) return { kind: 'soon', inMs: s - now, startsAt: s }
  return null
}

/** The booking lines under the welcome: "Booked now by <name>" (only when the signed-in person is not the booker) and
 *  "Next booking: <time>, <name>" when one starts within 90 minutes. Walk-ins always work: these are information only. */
export function bookingLines(st: Pick<StudioStatus, 'bookings'> | null, myBookingId: string, now: number, time: (ms: number) => string): string[] {
  if (!st?.bookings?.length) return []
  const out: string[] = []
  const cur = st.bookings.find(b => b.startAt <= now && now < b.endAt)
  if (cur && cur.id !== myBookingId) out.push(`Booked now by ${cur.name}`)
  const next = st.bookings.filter(b => b.startAt > now).sort((a, b) => a.startAt - b.startAt)[0]
  if (next && next.startAt - now <= BOOKING_SOON_MS && next.id !== myBookingId) out.push(`Next booking: ${time(next.startAt)}, ${next.name}`)
  return out
}

// ── Day / night on the booth panel ──────────────────────────
/** Night is 7 pm to 7 am. A host can force day or night from the panel; the choice lasts until the next automatic switch. */
export const NIGHT_FROM_HOUR = 19
export const NIGHT_TO_HOUR = 7
export const isNightAt = (ms: number) => { const h = new Date(ms).getHours(); return h >= NIGHT_FROM_HOUR || h < NIGHT_TO_HOUR }
/** The next 7 am or 7 pm (local time) after `ms`. */
export function nextThemeSwitch(ms: number): number {
  const d = new Date(ms)
  for (const h of [NIGHT_TO_HOUR, NIGHT_FROM_HOUR]) {
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 0, 0, 0).getTime()
    if (t > ms) return t
  }
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, NIGHT_TO_HOUR, 0, 0, 0).getTime()
}
/** Night or day right now: a forced choice wins until it runs out, otherwise the clock decides. */
export function themeNow(ms: number, force: { night: boolean; until: number } | null): boolean {
  return force && ms < force.until ? force.night : isNightAt(ms)
}

// ── Booth without an account ────────────────────────────────
/** Names the studio PC uses for sessions that have no signed-in person. */
export const BYPASS_UID = 'studio-pc'
/** Constant-time PIN check (the emergency PIN lives in BOOTH_EMERGENCY_PIN on the server). */
export function pinMatches(expected: string, given: string): boolean {
  const a = Buffer.from(expected), b = Buffer.from(given)
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b)
}

// ── Open floor: going live without a booked show ───────────
/** When no scheduled show is on air, a trained host who has gone live from the studio before may go live without booking one. */
export const canGoLiveOpenFloor = (o: { radio: boolean; hostedBefore: boolean; showRunning: boolean }) => o.radio && o.hostedBefore && !o.showRunning

// ── Audio on the idle screen ────────────────────────────────
/** The idle screen opens the booth by itself when the mixer feed carries sound (peak above this) for MIXING_HOLD_MS: two minutes, so a test tone or a
 *  bump of the mixer never jumps the screen. */
export const MIXING_PEAK_DBFS = -45
export const MIXING_HOLD_MS = 120_000
/** After someone leaves the booth, audio does not reopen it for this long. */
export const MIXING_SNOOZE_MS = 5 * 60_000

// ── Quiet-hours reminder ────────────────────────────────────
/** The small "Reminder: Quiet Hours are in Effect" notice comes back this long after it was dismissed. */
export const QUIET_REMIND_MS = 30 * 60_000
export const quietReminderDue = (dismissedAt: number, now: number) => !dismissedAt || now - dismissedAt >= QUIET_REMIND_MS

// ── Auto sign-out ───────────────────────────────────────────
/** After this long with no touch, no sound on the input and no music playing, ask "are you still using the studio?"; a minute later, sign out. */
export const IDLE_OUT_MS = 30 * 60_000
export const IDLE_WARN_MS = 60_000
export function idleStep(quietMs: number): { warn: boolean; secondsLeft: number; out: boolean } {
  if (quietMs >= IDLE_OUT_MS) return { warn: false, secondsLeft: 0, out: true }
  if (quietMs >= IDLE_OUT_MS - IDLE_WARN_MS) return { warn: true, secondsLeft: Math.ceil((IDLE_OUT_MS - quietMs) / 1000), out: false }
  return { warn: false, secondsLeft: 0, out: false }
}

/** The big message under the header. The welcome stays 15 minutes after sign-in, and for as long as nothing is booked; then a countdown to
 *  the next show; on air it is the show's name. */
export const WELCOME_MS = 15 * 60_000
export type Hero = 'live' | 'welcome' | 'countdown' | 'show' | 'ending' | 'over'
/** The last stretch of a show, when its name gives way to the big countdown. */
export const ENDING_MS = 10 * 60_000
/** `show` is the signed-in person's show that is booked now. While it runs its name takes over the welcome; in the last ENDING_MS the big countdown
 *  takes over from the name; past its end (still on air) it counts the overtime. Without a running show: live shows the typed name, then the welcome
 *  for WELCOME_MS (and while nothing is booked), then a countdown to the next show. */
export function heroMode(p: { live: boolean; connecting: boolean; sinceMs: number; nextStartAt: number | null; now: number; show?: { startAt: number; endAt: number } | null }): Hero {
  const sh = p.show
  if (sh && p.now >= sh.startAt) {
    if (p.now <= sh.endAt) return sh.endAt - p.now <= ENDING_MS ? 'ending' : 'show'
    if (p.live || p.connecting) return 'over'
  }
  if (p.live || p.connecting) return 'live'
  if (p.sinceMs < WELCOME_MS) return 'welcome'
  return p.nextStartAt !== null && p.nextStartAt > p.now ? 'countdown' : 'welcome'
}
/** 1:12:05 for an hour or more, 12:05 below. */
export function countdownText(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`
}

// ── The segmented bar ───────────────────────────────────────
/** The bar spans METER_MIN to METER_MAX LUFS in METER_CELLS cells (one LU each). Green below YELLOW_FROM_LUFS, yellow up to LOUD_LUFS, red above. */
export const METER_MIN = -36
export const METER_MAX = -4
export const METER_CELLS = 32
export type CellZone = 'green' | 'yellow' | 'red'
/** How many cells are lit for a loudness (0 to METER_CELLS): up to and including the cell the level is in, so the top lit cell's colour is
 *  the zone the word names (see zoneOf). Silence, NaN and anything at or below the bottom light none. */
export function cellsLit(lufs: number, cells = METER_CELLS): number {
  if (!Number.isFinite(lufs) || lufs <= METER_MIN) return 0
  return Math.max(0, Math.min(cells, Math.floor(((lufs - METER_MIN) / (METER_MAX - METER_MIN)) * cells + 1e-9) + 1))
}
/** The colour of cell `i` (0 is the bottom one), by where its middle sits. */
export function cellZone(i: number, cells = METER_CELLS): CellZone {
  const mid = METER_MIN + ((i + 0.5) / cells) * (METER_MAX - METER_MIN)
  return mid < YELLOW_FROM_LUFS ? 'green' : mid < LOUD_LUFS ? 'yellow' : 'red'
}

/** A door scan is still claimable for this long (the claim itself expires after 60 s on the server). */
export const DOOR_CLAIM_MS = 60_000
/** Should the idle screen claim a door ping it sees? A new ping always; the first one it sees (the panel just opened) only if it is under 60 s old. */
export function claimDoorPing(p: { first: boolean; claimId: string; lastId: string; at: number; now: number }): boolean {
  if (!p.claimId || p.claimId === p.lastId) return false
  if (!p.first) return true
  return Number.isFinite(p.at) && p.now - p.at >= 0 - 5_000 && p.now - p.at < DOOR_CLAIM_MS
}

/** Sound is reaching the computer from the mic input (the meter is running and not silent): the mic check can tick itself. */
export const micHeard = (level: LevelState) => level === 'quiet' || level === 'good' || level === 'near' || level === 'loud'

/** Away from /booth on the studio PC (the sign-in page, a link someone followed): back to the booth after this long with no input. */
export const RETURN_TO_BOOTH_MS = 90_000
/** Input is a pointer, key or touch, or sound on the mic input. Never while on air or recording, and never while someone is signed in (the booth's own
 *  idle sign-out looks after them). */
export function shouldReturnToBooth(p: { pathname: string; idleMs: number; onAir: boolean; recording: boolean; soundOnInput: boolean; signedIn: boolean }): boolean {
  if (p.pathname === '/booth') return false
  if (p.onAir || p.recording || p.soundOnInput || p.signedIn) return false
  return p.idleMs >= RETURN_TO_BOOTH_MS
}

/** What the studio helper says about updates in /ping (tools/studio-helper/lib/updates.mjs). */
export interface HelperUpdate { behind: number; checkedAt: number; error: string; updating: boolean }
/** How often the idle booth checks /version.json (a static file on the CDN, no function time). */
export const SITE_VERSION_CHECK_MS = 5 * 60_000
/**
 * The booth's "Update available" button. 'helper' when GitHub has newer studio-helper commits than the PC (the helper updates itself,
 * then the page reloads); 'site' when babsonradio.com has deployed a different commit than the page that is open (just reload);
 * '' for nothing. Unknown commits (a local build, or the check not done yet) never show the button.
 */
export function updateKind(p: { buildSha: string; liveSha: string; helperBehind: number }): '' | 'site' | 'helper' {
  if (p.helperBehind > 0) return 'helper'
  if (p.buildSha && p.liveSha && p.buildSha !== p.liveSha) return 'site'
  return ''
}
