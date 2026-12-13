// Every poster is for an event. These turn an event's start, end and place into the poster's text (the details boxes and the corners layout).
import type { InfoBox } from './posterMaker.ts'

export interface PosterEvent { id: string | null; title: string; startAt: number; endAt: number; place: string }

const parts = (ms: number, tz: string | undefined, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).formatToParts(new Date(ms))
const get = (p: Intl.DateTimeFormatPart[], t: string) => p.find(x => x.type === t)?.value ?? ''

/** "Thu, Dec 11" */
export const eventDay = (ms: number, tz?: string) => { const p = parts(ms, tz, { weekday: 'short', month: 'short', day: 'numeric' }); return `${get(p, 'weekday')}, ${get(p, 'month')} ${get(p, 'day')}` }
const clock = (ms: number, tz?: string) => { const p = parts(ms, tz, { hour: 'numeric', minute: '2-digit', hour12: true }); const m = get(p, 'minute'); return { t: m === '00' ? get(p, 'hour') : `${get(p, 'hour')}:${m}`, ap: get(p, 'dayPeriod').toLowerCase() } }
/** "7 to 8 pm", "7:30 to 9 pm" or "11 am to 1 pm" */
export function eventTime(startAt: number, endAt: number, tz?: string) {
  const a = clock(startAt, tz), b = clock(endAt, tz)
  return a.ap === b.ap ? `${a.t} to ${b.t} ${b.ap}` : `${a.t} ${a.ap} to ${b.t} ${b.ap}`
}
/** The details boxes for an event: When, Time and (if there is a place) Where. */
export function eventBoxes(e: Pick<PosterEvent, 'startAt' | 'endAt' | 'place'>, tz?: string): InfoBox[] {
  const boxes: InfoBox[] = [{ label: 'When', value: eventDay(e.startAt, tz) }, { label: 'Time', value: eventTime(e.startAt, e.endAt, tz) }]
  if (e.place.trim()) boxes.push({ label: 'Where', value: e.place.trim().slice(0, 40) })
  return boxes
}
const ordinal = (n: number) => { const t = n % 100; if (t >= 11 && t <= 13) return `${n}th`; return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}` }
const cornerClock = (ms: number, tz?: string) => { const a = clock(ms, tz); return `${a.t}${a.ap.toUpperCase()}` }
/** The corners layout's date and time lines, one line each: "Tuesday, Dec 8th" and "8PM\u20139:30PM" (rule R-3c). */
export function eventCorners(e: Pick<PosterEvent, 'startAt' | 'endAt'>, tz?: string) {
  const p = parts(e.startAt, tz, { weekday: 'long', month: 'short', day: 'numeric' })
  return { date: `${get(p, 'weekday')}, ${get(p, 'month')} ${ordinal(Number(get(p, 'day')))}`, time: `${cornerClock(e.startAt, tz)}\u2013${cornerClock(e.endAt, tz)}` }
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const to24 = (h: number, ap: string | undefined, fallback: string | undefined) => { const a = (ap ?? fallback ?? '').toLowerCase(); return a === 'pm' ? (h % 12) + 12 : a === 'am' ? h % 12 : h }
/**
 * Reads the date and time a person typed on the poster ("Thu, Dec 11", "Tuesday, Dec 8th", "7 to 8:30 pm", "8PM-9:30PM") back into a start and an end,
 * so the event does not have to be typed twice. Local time of the computer it runs on. Returns null when either is not understood. No end given: one hour.
 */
export function parseTypedWhen(dateText: string, timeText: string, now = Date.now()): { startAt: number; endAt: number } | null {
  const d = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})/i.exec(dateText)
  const t = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|–|—|until)?\s*(?:(\d{1,2})(?::(\d{2}))?\s*(am|pm))?/i.exec(timeText.replace(/\./g, ''))
  if (!d || !t) return null
  const month = MONTHS.indexOf(d[1].toLowerCase()), day = Number(d[2]), n = new Date(now)
  let year = n.getFullYear()
  if (new Date(year, month, day, 23, 59).getTime() < now - 86400_000) year += 1
  const sh = Number(t[1]), sm = Number(t[2] ?? 0)
  if (sh < 1 || sh > 12 && !t[3] && sh > 23 || sm > 59 || day < 1 || day > 31) return null
  const startAt = new Date(year, month, day, to24(sh, t[3], t[6]), sm).getTime()
  let endAt = startAt + 3600_000
  if (t[4]) { endAt = new Date(year, month, day, to24(Number(t[4]), t[6], t[3]), Number(t[5] ?? 0)).getTime(); if (endAt <= startAt) endAt += 86400_000 }
  return Number.isNaN(startAt) || new Date(startAt).getMonth() !== month ? null : { startAt, endAt }
}
