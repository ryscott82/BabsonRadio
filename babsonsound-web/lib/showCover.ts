// The closed sleeve of a show (Ryan, Dec 28: "show details on the album cover before playing"): who hosts it, what it is, when it is on,
// what kind and how many episodes, printed on the bottom of the cover. Pure, so the wording is tested.

export interface CoverSlot { source: string; showSlug: string; title: string; startAt: number }
export interface CoverShow { slug: string; name: string; category?: string; hostNames?: string[]; totalEpisodes?: number; description?: string }

const TZ = 'America/New_York'

function hourText(ms: number): string {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(new Date(ms))
  const h = p.find(x => x.type === 'hour')?.value ?? '', m = p.find(x => x.type === 'minute')?.value ?? '00', ap = (p.find(x => x.type === 'dayPeriod')?.value ?? '').toUpperCase()
  return m === '00' ? `${h} ${ap}` : `${h}:${m} ${ap}`
}

/** When the show is on next: "Thursdays 8 PM" for a weekly show, "Thu, Jan 8, 8 PM" for a one-off; '' when nothing is coming up. */
export function whenText(slots: CoverSlot[], show: CoverShow, now: number): string {
  const name = show.name.trim().toLowerCase()
  const next = slots.filter(s => s.startAt >= now - 3600_000 && (s.showSlug === show.slug || s.title.trim().toLowerCase() === name)).sort((a, b) => a.startAt - b.startAt)[0]
  if (!next) return ''
  const d = new Date(next.startAt)
  if (next.source === 'weekly') return `${new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'long' }).format(d)}s ${hourText(next.startAt)}`
  return `${new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' }).format(d)}, ${hourText(next.startAt)}`
}

/** "Ryan Scott", "Ryan Scott and Jun Park", "A, B and C". */
export function hostLine(names: string[] = []): string {
  const n = names.map(s => s.trim()).filter(Boolean)
  return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`
}

/** The chips under the description: when, kind, episode count. */
export function coverChips(show: CoverShow, when: string, episodes?: number): string[] {
  const n = episodes ?? show.totalEpisodes ?? 0
  return [when, show.category ?? '', n > 0 ? `${n} ${n === 1 ? 'episode' : 'episodes'}` : ''].filter(Boolean)
}

/** Initials for the host bubbles. */
export const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')
