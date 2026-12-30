// Reactions on a recorded show. Each one is saved at the moment of the show it was tapped (in 5-second steps), so they rain again
// for the next person who listens at that moment, and every host's running total goes up (the flip counter on the desk).
// Stored in episodeRx/{episodeId}: { counts: { emoji: n }, marks: { "<step>": { emoji: n } } }.

export const STEP_SEC = 5
/** At most this many emojis rain from one 5-second step, however many people reacted there. */
export const RAIN_CAP_PER_STEP = 3

export const stepOf = (sec: number) => Math.max(0, Math.floor((Number(sec) || 0) / STEP_SEC))

export type Marks = Record<string, Record<string, number>>

/** The emojis to rain while playback moves from `from` to `to` seconds (a seek or a big jump rains nothing). */
export function dueBetween(marks: Marks, from: number, to: number): string[] {
  if (!(to > from) || to - from > STEP_SEC * 3) return []
  const out: string[] = []
  for (let s = stepOf(from) + 1; s <= stepOf(to); s++) {
    const m = marks[String(s)]
    if (!m) continue
    const list = Object.entries(m).sort((a, b) => b[1] - a[1])
    let left = RAIN_CAP_PER_STEP
    for (const [e, n] of list) for (let i = 0; i < n && left > 0; i++, left--) out.push(e)
  }
  return out
}

/** The total split into digits for the flip counter, padded to at least `min` digits. */
export const flipDigits = (n: number, min = 4) => String(Math.max(0, Math.floor(n))).padStart(min, '0').split('')
