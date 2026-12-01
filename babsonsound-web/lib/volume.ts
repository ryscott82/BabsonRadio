// Volume knob scale, in dB. The knob runs from -12 dB to +5 dB, and 0 dB is the stream at 100% (no change).
// Above 0 dB the knob drives the boost (louder, with the overdrive in lib/spectrum.ts). Safari can't run the boost, so there the knob
// stops at 0 dB. All the knob ever stores is its position, 0 to 1. Pure, so it can be tested.

export const MIN_DB = -12
export const MAX_DB = 5
const SPAN = MAX_DB - MIN_DB
/** Knob position of 0 dB on the full -12 to +5 scale. */
export const UNITY = -MIN_DB / SPAN
/** Where the knob starts the first time: -3 dB. */
export const DEFAULT_POS = (-3 - MIN_DB) / SPAN

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** dB shown for a knob position. The far left stop (position 0) is off. */
export function dbOf(pos: number): number { return MIN_DB + clamp01(pos) * SPAN }

/** The element / master gain for a position, 0 to 1. Off at the far left, -12 dB just after it, 1 at 0 dB and above (the boost is separate). */
export function gainOf(pos: number): number {
  if (pos <= 0.001) return 0
  return Math.pow(10, Math.min(0, dbOf(pos)) / 20)
}

/** Boost above 0 dB for a position (0 to +5). */
export function boostOf(pos: number): number { return Math.max(0, dbOf(pos)) }

/** Short label for the knob: "Off", "-6 dB", "0 dB", "+3 dB". */
export function labelOf(pos: number): string {
  if (pos <= 0.001) return 'Off'
  const d = Math.round(dbOf(pos))
  return d > 0 ? `+${d} dB` : `${d} dB`
}

/**
 * The saved knob position from localStorage values. `v3` is this scale. `v2` was the old knob (0 to 0.75 = 0 to 100% volume, 0.75 to 1 = up to +6 dB);
 * it's converted so returning listeners hear the same level.
 */
export function savedPos(v3: number, v2: number): number | null {
  if (v3 >= 0 && v3 <= 1 && Number.isFinite(v3) && v3 > 0) return v3
  if (!(v2 > 0 && v2 <= 1)) return null
  if (v2 > 0.75) return clamp01((Math.min(MAX_DB, ((v2 - 0.75) / 0.25) * 6) - MIN_DB) / SPAN)
  const db = 20 * Math.log10(v2 / 0.75)
  return clamp01((Math.max(MIN_DB, db) - MIN_DB) / SPAN)
}

/** Safari (and every iPhone/iPad browser, which are all Safari underneath) can't run the overdrive, so the knob stops at 0 dB there. */
export function isSafariEngine(ua: string, touchMac = false): boolean {
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return true
  return /AppleWebKit/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS|Android/.test(ua)
}
