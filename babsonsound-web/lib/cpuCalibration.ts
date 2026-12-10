// Turns measured daily server time (lib/vercelCpuDaily.ts) into a projection and a cost per listener-hour. Pure, so the tests can run it.
import type { DailyCpu } from './vercelCpuDaily'

const DAY = 86_400_000
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)
const monthOf = (date: string) => date.slice(0, 7)
const dim = (month: string) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate() }
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const sd = (a: number[]) => { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) : 0 }
const r = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d

/** Whole days only: a day that was still going when it was read is left out of every average. */
export const completeDays = (daily: DailyCpu[]) => daily.filter(d => !d.partial).sort((a, b) => a.date.localeCompare(b.date))

export interface CpuFit {
  /** Server time on a day nobody listens: pages, sign-ins, the room, the booth (minutes). */
  baseMinPerDay: number
  /** Extra server time for each listener-hour (seconds). Null when there are too few days with listener counts to tell. */
  secPerListenerHour: number | null
  days: number
  /** How much of the day-to-day change the listener count explains, 0 to 1. */
  r2: number | null
}

/** Straight-line fit of a day's server time against that day's listener-hours; falls back to the plain average when it cannot say. */
export function fitCpu(daily: DailyCpu[], listenerMinutesByDate: Record<string, number>): CpuFit {
  const days = completeDays(daily)
  const pts = days.filter(d => (listenerMinutesByDate[d.date] ?? 0) > 0).map(d => ({ x: listenerMinutesByDate[d.date] / 60, y: d.cpuMin }))
  const fallback: CpuFit = { baseMinPerDay: r(mean(days.map(d => d.cpuMin))), secPerListenerHour: null, days: days.length, r2: null }
  if (pts.length < 7) return fallback
  const mx = mean(pts.map(p => p.x)), my = mean(pts.map(p => p.y))
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0), sxy = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0)
  if (sxx <= 0) return fallback
  const slope = sxy / sxx, base = my - slope * mx
  if (slope < 0 || base < 0) return fallback // listeners cannot cost less than nothing; do not pretend they do
  const syy = pts.reduce((s, p) => s + (p.y - my) ** 2, 0)
  return { baseMinPerDay: r(base), secPerListenerHour: r(slope * 60, 1), days: pts.length, r2: syy > 0 ? r((sxy * sxy) / (sxx * syy), 2) : null }
}

export interface CalibratedProjection {
  month: string
  /** Server time so far this month, in hours, from the whole days measured. */
  usedHours: number
  daysCounted: number
  /** What a typical day costs now (hours): the average of the last 14 whole days. */
  typicalDayHours: number
  /** Expected total for the month, and a "probably not more than" (about the 80th percentile). */
  projectedHours: number
  projectedP80Hours: number
  allowanceHours: number
  pct: number
  /** The last 30 whole days against the allowance, for plans that count a rolling 30 days. */
  last30Hours: number
  last30Pct: number
  /** Days left before the allowance runs out at a typical day, or null when it will not. */
  daysUntilExhausted: number | null
}

export function calibratedProjection(o: { daily: DailyCpu[]; month: string; allowanceHours: number }): CalibratedProjection | null {
  const days = completeDays(o.daily)
  const inMonth = days.filter(d => monthOf(d.date) === o.month)
  if (!days.length) return null
  const lastDate = days[days.length - 1].date
  const covered = monthOf(lastDate) === o.month && inMonth.length > 0 && inMonth[0].date === `${o.month}-01`
  if (!covered) return null // the data does not start at the 1st of this month, so a month total would be too low
  const used = inMonth.reduce((s, d) => s + d.cpuMin, 0) / 60
  const recent = days.slice(-14).map(d => d.cpuMin / 60)
  const typical = mean(recent), spread = sd(recent)
  const left = dim(o.month) - Number(lastDate.slice(8, 10))
  const projected = used + left * typical
  // The daily changes mostly cancel out over the days still to come; what is left grows with the square root of how many days there are.
  const p80 = projected + 0.84 * spread * Math.sqrt(left)
  const last30 = days.slice(-30).reduce((s, d) => s + d.cpuMin, 0) / 60
  const toGo = o.allowanceHours - used
  return {
    month: o.month, usedHours: r(used), daysCounted: inMonth.length, typicalDayHours: r(typical, 3), projectedHours: r(projected), projectedP80Hours: r(p80),
    allowanceHours: o.allowanceHours, pct: o.allowanceHours > 0 ? r((projected / o.allowanceHours) * 100, 0) : 0,
    last30Hours: r(last30), last30Pct: o.allowanceHours > 0 ? r((last30 / o.allowanceHours) * 100, 0) : 0,
    daysUntilExhausted: toGo <= 0 ? 0 : typical > 0 && toGo / typical < left ? r(toGo / typical, 1) : null,
  }
}

/**
 * The daily data as month-to-date readings (what the Server load page's log holds): one per whole day, only for a month the data covers from the 1st,
 * and only on days with no reading typed in, so a real number from Vercel always wins.
 */
export function dailyAsReadings(daily: DailyCpu[], month: string, typedDates: string[] = []): { date: string; activeCpuHours: number }[] {
  const days = completeDays(daily).filter(d => monthOf(d.date) === month)
  if (!days.length || days[0].date !== `${month}-01`) return []
  let sum = 0
  const out: { date: string; activeCpuHours: number }[] = []
  for (const d of days) { sum += d.cpuMin; if (!typedDates.includes(d.date)) out.push({ date: d.date, activeCpuHours: r(sum / 60, 3) }) }
  return out
}
