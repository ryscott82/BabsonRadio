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
