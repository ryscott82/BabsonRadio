// Loudness leveling for listeners (Ryan, Dec 28: music should never get super loud or super quiet on someone).
// A slow automatic gain: it measures the stream's loudness over a few seconds and nudges the volume toward one target, at most 8 dB
// either way, slowly enough that it never pumps on a beat. Silence (between songs, a talk pause) holds the gain where it is. Pure math here;
// lib/spectrum.ts runs it on the Web Audio graph.

export const TARGET_DB = -18 // RMS of the leveled sound
export const MAX_GAIN_DB = 8
export const GATE_DB = -48 // quieter than this is a pause: don't chase it
export const WINDOW_SEC = 3

export const toDb = (rms: number) => (rms > 0 ? 20 * Math.log10(rms) : -120)
export const fromDb = (db: number) => Math.pow(10, db / 20)

export function rmsOf(buf: Float32Array): number {
  let s = 0
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]
  return Math.sqrt(s / Math.max(1, buf.length))
}

/** One step of the running loudness (mean square, averaged over WINDOW_SEC); `dt` is the time since the last step in seconds. */
export function nextLoudness(prevMs: number | null, rms: number, dt: number): number | null {
  if (toDb(rms) < GATE_DB) return prevMs // a pause: keep the old reading
  const ms = rms * rms
  if (prevMs === null) return ms
  const a = Math.min(1, dt / WINDOW_SEC)
  return prevMs + a * (ms - prevMs)
}

/** The gain (dB) that brings the running loudness to the target, within ±MAX_GAIN_DB. */
export function gainFor(loudnessMs: number | null): number {
  if (loudnessMs === null || loudnessMs <= 0) return 0
  const db = TARGET_DB - toDb(Math.sqrt(loudnessMs))
  return Math.max(-MAX_GAIN_DB, Math.min(MAX_GAIN_DB, db))
}

export const LEVEL_KEY = 'br.level'
/** On unless the person turned it off. */
export function levelerOn(): boolean { try { return localStorage.getItem(LEVEL_KEY) !== '0' } catch { return true } }
