// Named screens ("The Foundry", "PMC lobby"). A person who opens the full-screen board names it once; its QR code then carries that screen's id, so a scan
// is known to come from that place. Pure helpers only: the server side is lib/server/displays.ts.

import type { TriviaPublic } from './trivia'

export const SITE = 'https://babsonradio.com'
export const DISPLAY_NAME_MAX = 40
export const ID_RE = /^[a-z0-9]{6,12}$/

/** What a person typed as a screen's name: one line, no odd characters, at most 40 long. '' if nothing usable is left. */
export function cleanDisplayName(v: unknown): string {
  return typeof v === 'string'
    ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, DISPLAY_NAME_MAX).trim()
    : ''
}
export const validDisplayId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v)

export type Scene = 'stats' | 'vote' | 'next' | 'leaders' | 'join' | 'trivia'

/** The link in a board's QR code. With a named screen it is /d/<id> (so a scan is tied to that screen); without one it is the home page marked as coming from a board. */
export function scanUrl(displayId: string | null, scene: Scene): string {
  if ((scene === 'trivia' || scene === 'leaders') && !(displayId && validDisplayId(displayId))) return `${SITE}/trivia?src=board`
  return displayId && validDisplayId(displayId) ? `${SITE}/d/${displayId}?s=${scene}` : `${SITE}/?src=board&s=${scene}`
}

export interface BoardData {
  now: number
  /** Different signed-in people who tuned in at any time today (it never goes down when someone stops listening). */
  listenersToday: number
  display: { name: string; hereToday: number; recent: { n: string; at: number }[] } | null
  vote: { blockEnd: number; threshold: number; options: { label: string; count: number }[] } | null
  next: { title: string; startAt: number; hosts: string } | null
  /** The trivia round on now (open or showing its answer), or null between rounds. */
  trivia?: TriviaPublic | null
  /** This week's top trivia players (at most 3). */
  leaders?: { name: string; pts: number }[]
}

/** The cards the board rotates through. Stats and the sign-up card are always there; the vote and the next show only when there is something to show. */
export function boardScenes(d: BoardData | null): Scene[] {
  const out: Scene[] = ['stats']
  if (d?.vote && d.vote.options.length > 0) out.push('vote')
  if (d?.next) out.push('next')
  if (d?.leaders && d.leaders.length > 0) out.push('leaders')
  out.push('join')
  return out
}

/** The listener number shown: today's different listeners, but never lower than the people on the stream right now. */
export const listenersShown = (today: number, now: number): number => Math.max(0, Math.round(today), Math.round(now))

/** The leading options as bars: at most three, each with its share of the leader (so the top bar is full). */
export function voteBars(options: { label: string; count: number }[], max = 3): { label: string; count: number; pct: number }[] {
  const top = [...options].sort((a, b) => b.count - a.count).slice(0, max)
  const lead = Math.max(1, top[0]?.count ?? 0)
  return top.map(o => ({ ...o, pct: Math.round((o.count / lead) * 100) }))
}

/** "12 min", "1 h 5 min", or "" when it is over. */
export function minutesLeft(until: number, now: number): string {
  const m = Math.ceil((until - now) / 60_000)
  if (m <= 0) return ''
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`
}

// What a phone remembers about where it was scanned: "I am at the Foundry". It fades after 12 hours.
export const AT_TTL_MS = 12 * 3_600_000
export interface AtDisplay { id: string; name: string; at: number }
export function readAt(raw: unknown, now: number): AtDisplay | null {
  const o = (raw && typeof raw === 'object' ? raw : null) as Record<string, unknown> | null
  if (!o || !validDisplayId(o.id)) return null
  const at = Number(o.at)
  const name = cleanDisplayName(o.name)
  return name && Number.isFinite(at) && now - at < AT_TTL_MS && at <= now + 60_000 ? { id: o.id, name, at } : null
}
