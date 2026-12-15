// What the booth plays by itself while a show is on air, and when it warns first. Pure, so it is tested (onAirCues.test.ts).
//  - Station ID: due from the top of the hour. If nobody has played it by 7 past, it plays by itself.
//  - Ad break: due from the break's start (Admin sets the minutes). The host has 15 minutes to play the ads; then they play by themselves.
// Both show a 30 second countdown on the panel before they play by themselves, and both play straight away (over whatever is on).

import { adBreak, type AdPlan } from './booth.ts'

export const ID_AUTO_MS = 7 * 60_000
export const AD_WINDOW_MS = 15 * 60_000
export const COUNTDOWN_MS = 30_000

export interface Cue {
  /** It should be played now (the key shows and pulses). */
  due: boolean
  /** Which hour or which break this is, so playing it once marks it done. */
  key: number
  /** When it plays by itself. */
  autoAt: number
  /** Seconds until it plays by itself, while the 30 second countdown shows (0 otherwise). */
  countdown: number
  /** Time to play it by itself. */
  fire: boolean
}

const cue = (key: number, autoAt: number, done: boolean, now: number, open: boolean): Cue => {
  const due = open && !done
  const left = autoAt - now
  return { due, key, autoAt, countdown: due && left > 0 && left <= COUNTDOWN_MS ? Math.ceil(left / 1000) : 0, fire: due && left <= 0 }
}

/** The station ID for this hour. `doneHour` is the start of the last hour it was played in. */
export function stationIdCue(now: number, doneHour: number): Cue {
  const h = new Date(now); h.setMinutes(0, 0, 0)
  const start = h.getTime(), autoAt = start + ID_AUTO_MS
  // Open from the top of the hour until a minute after it plays by itself (so a late tick still fires it once).
  return cue(start, autoAt, doneHour === start, now, now >= start && now < autoAt + 60_000)
}

/** The ad break that is due. `doneStart` is the start of the last break the ads were played for. */
export function adCue(plan: AdPlan | null, now: number, doneStart: number): Cue | null {
  if (!plan) return null
  // The break that started within the last 15 minutes (adBreak finds the next one, so look back from 15 minutes ago).
  const b = adBreak(plan, now - AD_WINDOW_MS)
  const start = b && b.start <= now ? b.start : null
  if (start === null) return null
  const autoAt = start + AD_WINDOW_MS
  return cue(start, autoAt, doneStart === start, now, now < autoAt + 60_000)
}
