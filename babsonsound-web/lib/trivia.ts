// Trivia on the wall board and on phones. Pure rules only; the server side is lib/server/trivia.ts and the starter questions are in lib/triviaBank.json.
// Every 20 minutes between 10 a.m. and midnight there is one question: open for 75 seconds, then its answer is shown for 30 seconds.

export const CYCLE_MS = 20 * 60_000
export const OPEN_MS = 75_000
export const REVEAL_MS = 30_000
export const FIRST_HOUR = 10 // the first question of the day is at 10:00 station time; none after midnight

export type Cat = 'babson' | 'music'
/** A question as stored: `a` holds the right answer first, then the three wrong ones. */
export interface TriviaQ { id: string; cat: Cat; tag?: string | null; level: 1 | 2 | 3; q: string; a: [string, string, string, string]; note?: string | null }
export interface HostQ { id: string; hostUid: string; hostName: string; showTitle: string; q: string; a: [string, string, string, string]; createdAt: number }
/** A question as shown: options in a shuffled order. `correct` is the index of the right one and is kept private until the answer is revealed. */
export interface Shown { id: string; kind: 'bank' | 'host'; cat: Cat | 'host'; q: string; options: string[]; correct: number; note: string | null; by: string | null; show: string | null }

export type Phase = 'open' | 'reveal' | 'rest'
export interface Timing { slot: number; phase: Phase; startAt: number; closesAt: number; revealEnds: number }

/** Where we are in the trivia cycle. `startMinutes` is the station-local time of day (minutes since midnight) at which this slot began: slots before 10 a.m. are off. */
export function timing(now: number, startMinutes: number): Timing {
  const slot = Math.floor(now / CYCLE_MS)
  const startAt = slot * CYCLE_MS
  const closesAt = startAt + OPEN_MS
  const revealEnds = closesAt + REVEAL_MS
  const active = startMinutes >= FIRST_HOUR * 60
  return { slot, phase: active ? phaseAt({ closesAt, revealEnds }, now) : 'rest', startAt, closesAt, revealEnds }
}

/** The phase of a round at a given moment, from its own times (used by the screens, which tick once a second). */
export const phaseAt = (t: { closesAt: number; revealEnds: number }, now: number): Phase => now < t.closesAt ? 'open' : now < t.revealEnds ? 'reveal' : 'rest'

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
function rng(seed: number) { let a = seed || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
function shuffled<T>(items: T[], seed: number): T[] {
  const r = rng(seed), a = [...items]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

/** The questions in a fixed shuffled order, the same for everybody, so no question repeats until the whole list has been used. */
export function bankIndex(n: number, slot: number): number {
  if (n <= 0) return -1
  const round = Math.floor(slot / n)
  const order = shuffled(Array.from({ length: n }, (_, i) => i), 7919 + round)
  return order[((slot % n) + n) % n]
}

/** Put a stored question on display with its options shuffled (the same way for everybody, per slot). */
export function show(q: { id: string; q: string; a: [string, string, string, string] }, slot: number, extra: Pick<Shown, 'kind' | 'cat' | 'note' | 'by' | 'show'>): Shown {
  const order = shuffled([0, 1, 2, 3], hash(`${q.id}:${slot}`))
  return { id: q.id, q: q.q, options: order.map(i => q.a[i]), correct: order.indexOf(0), ...extra }
}

/** Points for a right answer: 100, plus up to 50 for being quick. A wrong answer scores nothing. */
export function points(correct: boolean, elapsedMs: number): number {
  if (!correct) return 0
  const left = Math.max(0, Math.min(1, 1 - elapsedMs / OPEN_MS))
  return 100 + Math.round(left * 50)
}

/** The week a day belongs to, named by its Monday: "2026-11-16" for any day from Mon Nov 16 to Sun Nov 22. */
export function weekKey(y: number, m: number, d: number): string {
  const t = Date.UTC(y, m - 1, d)
  const back = (new Date(t).getUTCDay() + 6) % 7
  return new Date(t - back * 86_400_000).toISOString().slice(0, 10)
}

/** "Sam Kowalski" -> "Sam K."; a blank or missing name -> "A listener". */
export function shortName(first: unknown, last: unknown): string {
  const f = typeof first === 'string' ? first.trim().slice(0, 20) : ''
  const l = typeof last === 'string' ? last.trim().slice(0, 1).toUpperCase() : ''
  return f ? (l ? `${f} ${l}.` : f) : 'A listener'
}

/** What a question a host typed has to look like. Returns the cleaned question or a plain sentence saying what is wrong. */
export function checkHostQuestion(input: { q?: unknown; a?: unknown; showTitle?: unknown }): { ok: true; q: string; a: [string, string, string, string]; showTitle: string } | { ok: false; error: string } {
  const clean = (v: unknown, max: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : ''
  const q = clean(input.q, 140)
  if (q.length < 8) return { ok: false, error: 'Write the question first (at least a few words).' }
  const a = Array.isArray(input.a) ? input.a.map(x => clean(x, 50)) : []
  if (a.length !== 4 || a.some(x => !x)) return { ok: false, error: 'Fill in all four answers. The first one is the right answer.' }
  if (new Set(a.map(x => x.toLowerCase())).size !== 4) return { ok: false, error: 'The four answers must all be different.' }
  const showTitle = clean(input.showTitle, 60)
  return { ok: true, q, a: a as [string, string, string, string], showTitle }
}

/** The public shape of the current question, as the board and phones fetch it. The answer is added only once the round is in its reveal. */
export interface TriviaPublic {
  slot: number; phase: Phase; startAt: number; closesAt: number; revealEnds: number; now: number
  q: string; options: string[]; cat: Shown['cat']; by: string | null; show: string | null
  /** Only during the reveal. */
  correct?: number; counts?: number[]; note?: string | null
}
