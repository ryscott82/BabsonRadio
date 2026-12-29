// All-time listening totals. The listening log (listenSessions) deletes each record after a year, so the all-time numbers
// are kept as running counters in ops/listenTotals: +1 session when a stretch of listening starts, plus the new seconds
// each time a stretch's length is written. Sessions from before the counters existed are added once from the log itself.

/** Seconds to add to the running total when a session's length goes from `before` to `after` (never negative). */
export function secondsGained(before: number, after: number): number {
  return Math.max(0, Math.round(after) - Math.max(0, Math.round(before) || 0))
}

/** Hours with one decimal, as the stats pages show them. */
export function hoursOf(seconds: number): number {
  return Math.round((Number(seconds) || 0) / 360) / 10
}
