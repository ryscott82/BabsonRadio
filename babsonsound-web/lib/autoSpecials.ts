// Auto DJ special days (holidays and events) and the "how often" words. Pure functions only (no database, no imports), so they are easy to test.
//
// A special gives one playlist a stretch of days (all day, or just some hours). It beats the normal mix on those days. Live shows and bookings
// still win over it (the planner skips booked time). `share` is how much of the music it takes: 1 = only this playlist, less = it is mixed in
// with the usual music (0.4 = 40% of the airtime, the usual mix shares the other 60%).

export type SpecialWhen =
  /** A run of days, month and day numbers (from..to, inclusive). With `year` it happens once; without, every year. `to` before `from` runs over New Year. */
  | { type: 'days'; from: [number, number]; to: [number, number]; year?: number }
  /** The nth weekday of a month every year: Thanksgiving is month 11, weekday 4 (Thu), nth 4. nth -1 = the last one (Memorial Day). */
  | { type: 'nth'; month: number; weekday: number; nth: number }
  /** Easter Sunday plus `offset` days, every year. */
  | { type: 'easter'; offset: number }
  /**
   * The weekend nearest a date, every year (Halloweekend: the Thursday to Sunday around the Saturday nearest Oct 31; Thursday is a weekend night at
   * Babson). `before: 7` = the seven days leading up to that weekend instead.
   */
  | { type: 'nearWeekend'; month: number; day: number; before?: number }

export interface AutoSpecial {
  id: string
  name: string
  /** `false` switches it off without deleting it. Missing means on. */
  enabled?: boolean
  playlist: string
  when: SpecialWhen
  /** Only these station-local hours ("HH:MM"); end at or before start runs past midnight. Missing = all day. */
  hours?: { start: string; end: string }
  /** 0.1 to 1. */
  share: number
}

export const MIN_SPECIAL_SHARE = 0.1

const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const dowOf = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay()
const md = (m: number, d: number) => m * 100 + d

/** Easter Sunday (month, day) for a year, by the usual Gregorian computation. */
export function easterOf(y: number): [number, number] {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  return [month, day]
}

const DAY = 86_400_000
/** The Saturday nearest a date (UTC midnight ms): ahead if it is 3 days or less away, otherwise the one before. */
export function nearestSaturday(y: number, m: number, d: number): number {
  const t = Date.UTC(y, m - 1, d)
  const ahead = (6 - new Date(t).getUTCDay() + 7) % 7
  return ahead <= 3 ? t + ahead * DAY : t - (7 - ahead) * DAY
}

/** Does this special's date rule cover the calendar day y-m-d? (Ignores hours.) */
export function coversDay(w: SpecialWhen, y: number, m: number, d: number): boolean {
  if (w.type === 'days') {
    const a = md(w.from[0], w.from[1]), b = md(w.to[0], w.to[1]), here = md(m, d)
    const wraps = a > b
    if (w.year === undefined) return wraps ? here >= a || here <= b : here >= a && here <= b
    if (!wraps) return y === w.year && here >= a && here <= b
    return (y === w.year && here >= a) || (y === w.year + 1 && here <= b)
  }
  if (w.type === 'nth') {
    if (m !== w.month || dowOf(y, m, d) !== w.weekday) return false
    return w.nth > 0 ? d > (w.nth - 1) * 7 && d <= w.nth * 7 : d + 7 > daysIn(y, m)
  }
  if (w.type === 'nearWeekend') {
    const sat = nearestSaturday(y, w.month, w.day)
    const here = Date.UTC(y, m - 1, d)
    const from = w.before ? sat - (w.before + 2) * DAY : sat - 2 * DAY, to = w.before ? sat - 3 * DAY : sat + DAY
    return here >= from && here <= to
  }
  const [em, ed] = easterOf(y)
  const t = new Date(Date.UTC(y, em - 1, ed + w.offset))
  return t.getUTCMonth() + 1 === m && t.getUTCDate() === d
}

/** How many days the rule spans (smaller = more specific, so Christmas Eve beats the Christmas season). */
export function spanDays(w: SpecialWhen): number {
  if (w.type === 'nearWeekend') return w.before ? w.before : 4
  if (w.type !== 'days') return 1
  const a = Date.UTC(2001, w.from[0] - 1, w.from[1]), b = Date.UTC(w.from[0] > w.to[0] || (w.from[0] === w.to[0] && w.from[1] > w.to[1]) ? 2002 : 2001, w.to[0] - 1, w.to[1])
  return Math.round((b - a) / 86_400_000) + 1
}

const clock = (s: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim())
  if (!m) return null
  const h = Number(m[1]), mm = Number(m[2])
  return h <= 24 && mm < 60 && h * 60 + mm <= 1440 ? h * 60 + mm : null
}

export interface LocalMoment { y: number; m: number; d: number; minutes: number }

/** Is this special on air at a station-local moment? */
export function specialOn(s: AutoSpecial, at: LocalMoment): boolean {
  if (s.enabled === false) return false
  const hrs = s.hours ? { a: clock(s.hours.start), b: clock(s.hours.end) } : null
  if (!hrs || hrs.a === null || hrs.b === null) return coversDay(s.when, at.y, at.m, at.d)
  if (hrs.b > hrs.a) return at.minutes >= hrs.a && at.minutes < hrs.b && coversDay(s.when, at.y, at.m, at.d)
  // runs past midnight: the evening part belongs to the day it starts, the early part to the day before
  if (at.minutes >= hrs.a) return coversDay(s.when, at.y, at.m, at.d)
  if (at.minutes < hrs.b) { const p = new Date(Date.UTC(at.y, at.m - 1, at.d - 1)); return coversDay(s.when, p.getUTCFullYear(), p.getUTCMonth() + 1, p.getUTCDate()) }
  return false
}

/** The winner among several that apply: a one-time one beats a yearly one, then the shorter span, then the earlier in the list. */
function winner(list: AutoSpecial[], hit: AutoSpecial[]): AutoSpecial | undefined {
  const once = (s: AutoSpecial) => (s.when.type === 'days' && s.when.year !== undefined ? 0 : 1)
  return hit.map(s => ({ s, i: list.indexOf(s) })).sort((x, y) => once(x.s) - once(y.s) || spanDays(x.s.when) - spanDays(y.s.when) || x.i - y.i)[0]?.s
}

/** The special that wins at a moment. */
export function activeSpecial(list: AutoSpecial[], at: LocalMoment): AutoSpecial | undefined {
  return winner(list, list.filter(s => specialOn(s, at)))
}

/** The special that wins on a calendar day (any hours): what the calendar colors the day with. */
export function specialForDay(list: AutoSpecial[], y: number, m: number, d: number): AutoSpecial | undefined {
  return winner(list, list.filter(s => s.enabled !== false && coversDay(s.when, y, m, d)))
}

// ── Ready-made holidays (dates are worked out, nothing is looked up) ──

export interface SpecialPreset { key: string; name: string; when: SpecialWhen }
const fixed = (key: string, name: string, m: number, d: number, to?: [number, number]): SpecialPreset => ({ key, name, when: { type: 'days', from: [m, d], to: to ?? [m, d] } })
export const SPECIAL_PRESETS: SpecialPreset[] = [
  fixed('new-year', "New Year's Day", 1, 1),
  { key: 'mlk', name: 'Martin Luther King Jr. Day', when: { type: 'nth', month: 1, weekday: 1, nth: 3 } },
  fixed('valentines', "Valentine's Day", 2, 14),
  fixed('st-patricks', "St. Patrick's Day", 3, 17),
  { key: 'easter', name: 'Easter', when: { type: 'easter', offset: 0 } },
  { key: 'patriots', name: "Patriots' Day (Marathon Monday)", when: { type: 'nth', month: 4, weekday: 1, nth: 3 } },
  { key: 'mothers', name: "Mother's Day", when: { type: 'nth', month: 5, weekday: 0, nth: 2 } },
  { key: 'memorial', name: 'Memorial Day', when: { type: 'nth', month: 5, weekday: 1, nth: -1 } },
  fixed('juneteenth', 'Juneteenth', 6, 19),
  fixed('july4', 'Fourth of July', 7, 4),
  { key: 'labor', name: 'Labor Day', when: { type: 'nth', month: 9, weekday: 1, nth: 1 } },
  fixed('halloween', 'Halloween', 10, 31),
  { key: 'thanksgiving', name: 'Thanksgiving', when: { type: 'nth', month: 11, weekday: 4, nth: 4 } },
  fixed('xmas-season', 'Christmas season', 12, 1, [12, 25]),
  fixed('xmas-eve', 'Christmas Eve', 12, 24),
  fixed('xmas', 'Christmas Day', 12, 25),
  fixed('nye', "New Year's Eve", 12, 31),
  { key: 'halloweekend', name: 'Halloweekend', when: { type: 'nearWeekend', month: 10, day: 31 } },
  { key: 'halloween-week', name: 'Week before Halloweekend', when: { type: 'nearWeekend', month: 10, day: 31, before: 7 } },
]

/** A short plain description of the rule: "Dec 1–25 · every year". */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export function describeWhen(w: SpecialWhen): string {
  if (w.type === 'easter') return w.offset === 0 ? 'Easter Sunday · every year' : `Easter ${w.offset > 0 ? '+' : '−'}${Math.abs(w.offset)} days · every year`
  if (w.type === 'nearWeekend') return `${w.before ? `${w.before} days before the` : 'The'} weekend nearest ${MON[w.month - 1]} ${w.day} (Thu–Sun) · every year`
  if (w.type === 'nth') return `${w.nth === -1 ? 'Last' : ['', '1st', '2nd', '3rd', '4th'][w.nth]} ${WD[w.weekday]} of ${MON[w.month - 1]} · every year`
  const one = w.from[0] === w.to[0] && w.from[1] === w.to[1]
  const f = `${MON[w.from[0] - 1]} ${w.from[1]}`, t = w.from[0] === w.to[0] ? `${w.to[1]}` : `${MON[w.to[0] - 1]} ${w.to[1]}`
  return `${one ? f : `${f}–${t}`} · ${w.year === undefined ? 'every year' : `${w.year} only`}`
}

// ── Cleaning a saved list ──

const monthDay = (v: unknown): [number, number] | null => {
  if (!Array.isArray(v) || v.length !== 2) return null
  const m = Number(v[0]), d = Number(v[1])
  return Number.isInteger(m) && Number.isInteger(d) && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(2024, m) ? [m, d] : null
}

/** Only well-formed specials whose playlist is on the list (spelled as the list spells it). */
export function sanitizeSpecials(v: unknown, playlistNames: string[]): AutoSpecial[] {
  const canon = new Map(playlistNames.map(n => [n.trim().toLowerCase(), n]))
  const seen = new Set<string>()
  return (Array.isArray(v) ? v : []).slice(0, 100).flatMap((x, i) => {
    const o = (x ?? {}) as Record<string, unknown>
    const playlist = canon.get(String(o.playlist ?? '').trim().toLowerCase())
    const w = (o.when ?? {}) as Record<string, unknown>
    let when: SpecialWhen | null = null
    if (w.type === 'days') {
      const from = monthDay(w.from), to = monthDay(w.to)
      const year = Number(w.year)
      if (from && to) when = { type: 'days', from, to, ...(Number.isInteger(year) && year >= 2024 && year <= 2100 ? { year } : {}) }
    } else if (w.type === 'nth') {
      const month = Number(w.month), weekday = Number(w.weekday), nth = Number(w.nth)
      if (Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 && [1, 2, 3, 4, -1].includes(nth)) when = { type: 'nth', month, weekday, nth }
    } else if (w.type === 'nearWeekend') {
      const month = Number(w.month), day = Number(w.day), before = Number(w.before ?? 0)
      if (Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(day) && day >= 1 && day <= daysIn(2024, month) && Number.isInteger(before) && before >= 0 && before <= 21)
        when = { type: 'nearWeekend', month, day, ...(before ? { before } : {}) }
    } else if (w.type === 'easter') {
      const offset = Number(w.offset)
      if (Number.isInteger(offset) && offset >= -60 && offset <= 60) when = { type: 'easter', offset }
    }
    if (!playlist || !when) return []
    const id = String(o.id ?? '').replace(/[^a-z0-9-]/gi, '').slice(0, 40) || `special-${i + 1}`
    if (seen.has(id)) return []
    seen.add(id)
    const hs = (o.hours ?? null) as { start?: unknown; end?: unknown } | null
    const hours = hs && clock(String(hs.start ?? '')) !== null && clock(String(hs.end ?? '')) !== null && String(hs.start) !== String(hs.end)
      ? { start: String(hs.start).trim(), end: String(hs.end).trim() } : undefined
    const share = Number(o.share)
    return [{
      id, name: String(o.name ?? '').trim().slice(0, 60) || 'Special day', playlist, when,
      ...(o.enabled === false ? { enabled: false } : {}),
      ...(hours ? { hours } : {}),
      share: Number.isFinite(share) ? Math.round(Math.min(1, Math.max(MIN_SPECIAL_SHARE, share)) * 100) / 100 : 1,
    }]
  })
}

// ── "How often" in words ──
// Never, Rarely, Sometimes, Often, Mostly are relative weights, so they adapt to the number of playlists: a playlist's share of a part of the week is
// its weight divided by the total weight of all playlists in that part (four playlists all on Sometimes = 25% each).

export const LEVELS = ['Never', 'Rarely', 'Sometimes', 'Often', 'Mostly'] as const
export const LEVEL_WEIGHT: readonly number[] = [0, 1, 2, 4, 8]
export const DEFAULT_LEVEL = 2

/** Shares (0 to 1, two decimals, adding up to exactly 1) for one part of the week from each playlist's level. All Never = equal shares. */
export function sharesFromLevels(levels: number[]): number[] {
  const n = levels.length
  if (!n) return []
  let w = levels.map(l => LEVEL_WEIGHT[Math.min(4, Math.max(0, Math.round(l)))] ?? 0)
  let sum = w.reduce((a, b) => a + b, 0)
  if (sum <= 0) { w = w.map(() => 1); sum = n }
  const cents = w.map(x => Math.round((x / sum) * 100))
  const diff = 100 - cents.reduce((a, b) => a + b, 0)
  cents[cents.indexOf(Math.max(...cents))] += diff
  return cents.map(c => c / 100)
}

/** The word nearest to a share when there are `n` playlists (compared with an equal split). Used to show a word for numbers set by hand. */
export function levelFromShare(share: number, n: number): number {
  if (share <= 0) return 0
  const r = share * Math.max(1, n)
  return r < 0.7 ? 1 : r < 1.4 ? 2 : r < 2 ? 3 : 4
}

// ── Seasons set up by themselves ──
// The first time a Christmas (or Halloween) playlist is on the Auto DJ list, it becomes seasonal and gets its ramp as special days. Each is done once
// (recorded in `seeded`), so staff can change or remove the days afterwards and they stay that way.

/** December Christmas hours before the last days: 6 AM to 9 PM (Ryan, Dec 17). */
export const XMAS_HOURS = { start: '06:00', end: '21:00' }
/** Seeded December Christmas days without hours: they get XMAS_HOURS once (key in `seeded`). */
export const XMAS_HOURS_FIX = { key: 'christmas-by-9pm', ids: ['xmas-december', 'xmas-two-weeks'] }

export interface SeasonPreset { key: string; match: RegExp; specials: Omit<AutoSpecial, 'playlist'>[] }
export const SEASON_PRESETS: SeasonPreset[] = [
  {
    // Ryan, Dec 15: from Nov 1 one hour a day; Dec 1-10 about a third; the two weeks before Christmas half; Dec 23-25 all day. Never after Christmas.
    // Ryan, Dec 17: not past 9 PM, except Dec 23-25.
    key: 'christmas', match: /christmas/i,
    specials: [
      { id: 'xmas-november', name: 'Christmas: one hour a day', when: { type: 'days', from: [11, 1], to: [11, 30] }, hours: { start: '12:00', end: '13:00' }, share: 1 },
      { id: 'xmas-december', name: 'Christmas: a third', when: { type: 'days', from: [12, 1], to: [12, 22] }, hours: XMAS_HOURS, share: 0.33 },
      { id: 'xmas-two-weeks', name: 'Christmas: half', when: { type: 'days', from: [12, 11], to: [12, 22] }, hours: XMAS_HOURS, share: 0.5 },
      { id: 'xmas-days', name: 'Christmas: all day', when: { type: 'days', from: [12, 23], to: [12, 25] }, share: 1 },
    ],
  },
  {
    // Ryan, Dec 16: now and then the week before Halloweekend, and on Halloweekend.
    key: 'halloween', match: /hallowe'?en|spooky/i,
    specials: [
      { id: 'halloween-week', name: 'Halloween: now and then', when: { type: 'nearWeekend', month: 10, day: 31, before: 7 }, share: 0.15 },
      { id: 'halloweekend', name: 'Halloweekend', when: { type: 'nearWeekend', month: 10, day: 31 }, share: 0.25 },
    ],
  },
]
