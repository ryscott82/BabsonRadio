import { endAfter, localParts, occursOn, parseClock, type Repeat } from './autoschedule.ts'
import { localDate, localToUtc } from './tzCore.ts'

export interface HostShow {
  key: string            // weekly:<id> or slot:<id>
  kind: 'weekly' | 'slot'
  refId: string          // schedule doc id or airSlots doc id
  title: string
  startAt: number
  endAt: number
}

type Get = { id: string; get(field: string): unknown }
const asMs = (v: unknown) => typeof v === 'number' ? v : (v as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0

/** This person's shows from yesterday through the next `days` days, from their approved slot docs and the weekly schedule docs that list them as host. Pure: no database. */
export function expandHostShows(slots: Get[], weekly: Get[], now: number, days: number, tz: string): HostShow[] {
  const out: HostShow[] = []
  for (const d of slots) {
    const startAt = asMs(d.get('startAt')), endAt = asMs(d.get('endAt'))
    if (endAt < now - 86_400_000 || startAt > now + days * 86_400_000) continue
    out.push({ key: `slot:${d.id}`, kind: 'slot', refId: d.id, title: (d.get('title') as string) ?? 'Your show', startAt, endAt })
  }
  for (let off = -1; off <= days; off++) {
    const probe = now + off * 86_400_000
    const [y, m, dd] = localDate(probe, tz)
    const dow = localParts(probe, tz).dow
    for (const w of weekly) {
      if (w.get('isActive') === false) continue
      if (!occursOn({ dayOfWeek: w.get('dayOfWeek'), repeat: w.get('repeat'), anchor: w.get('anchor'), weeks: w.get('weeks'), dates: w.get('dates') } as Repeat & { dayOfWeek?: number }, dow, y, m, dd)) continue
      const s = parseClock(String(w.get('startTime') ?? ''))
      if (s === null) continue
      const e = parseClock(String(w.get('endTime') ?? ''))
      const endMin = e !== null ? endAfter(s, e) : s + 60
      out.push({
        key: `weekly:${w.id}`, kind: 'weekly', refId: w.id, title: (w.get('showName') as string) ?? 'Your show',
        startAt: localToUtc(y, m, dd, s, tz), endAt: localToUtc(y, m, dd, endMin, tz),
      })
    }
  }
  return out.sort((a, b) => a.startAt - b.startAt)
}

export const occurrenceId = (s: Pick<HostShow, 'key' | 'startAt'>) => `${s.key.replace(':', '-')}_${s.startAt}`
