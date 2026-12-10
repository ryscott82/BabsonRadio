/** The ms value of a datetime-local box ("2026-12-12T18:30", the browser's own clock), or null. */
export const eventMs = (v: string) => { const n = new Date(v).getTime(); return Number.isFinite(n) ? n : null }

/** Why an event cannot be sent, or ''. Pure so it is tested. */
export function eventProblem(title: string, startMs: number | null, endMs: number | null, now: number): string {
  if (!title.trim()) return 'Give the event a name.'
  if (startMs === null || endMs === null) return 'Pick a start and an end.'
  if (endMs <= startMs) return 'The end has to be after the start.'
  if (endMs < now) return 'That time has already passed.'
  return ''
}

