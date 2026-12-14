import { BAND_HZ, DEFAULT_BOOST, type BoostSettings } from './boostDefaults.ts'

// The site's audio and lighting tuning (Admin > Developer settings > Audio and lighting). Stored in config/audioLight, read by every
// listener's browser at start-up (GET /api/audio-light). Pure so the tests cover it.

export type LightPattern = 'chase' | 'together' | 'alternate'
export interface LightTuning {
  /** Seconds for a light to fade most of the way up or down. */
  fadeSec: number
  /** Brightness of the groups that are not lit on this beat (0 to 1). */
  restLevel: number
  /** Brightness everything settles at when no beat comes for a while. */
  idleLevel: number
  /** Seconds without a beat before the lights settle. */
  idleAfterSec: number
  /** How far the bass must jump over its recent average to count as a beat (1.22 = 22% louder). Lower = more beats. */
  sensitivity: number
  /** Ignore bass below this level (0 to 0.2), so quiet passages don't trigger. */
  floor: number
  /** Shortest time between two beats, in ms. */
  minGapMs: number
  /** chase: one group at a time in turn. together: all groups on every beat. alternate: strips and pictures, then plant and lamp. */
  pattern: LightPattern
  /** How much the beat changes the lights (0 = steady, 1 = from dark to full). */
  depth: number
  /** Seconds for the color chase to run once along the shelf strips. */
  chaseSec: number
}
export interface AudioLight { boost: BoostSettings; lights: LightTuning }

export const DEFAULT_LIGHTS: LightTuning = {
  fadeSec: 0.15, restLevel: 0.15, idleLevel: 0.5, idleAfterSec: 2, sensitivity: 1.22, floor: 0.05, minGapMs: 340,
  pattern: 'chase', depth: 0.65, chaseSec: 14,
}
export const DEFAULT_AUDIO_LIGHT: AudioLight = { boost: { ...DEFAULT_BOOST, bands: [...DEFAULT_BOOST.bands] }, lights: { ...DEFAULT_LIGHTS } }

/** Each number with its range and step, for the admin page and for cleaning what is saved. */
export const LIGHT_RANGES: Record<Exclude<keyof LightTuning, 'pattern'>, [number, number, number]> = {
  fadeSec: [0.03, 1.5, 0.01], restLevel: [0, 1, 0.05], idleLevel: [0, 1, 0.05], idleAfterSec: [0.5, 8, 0.25], sensitivity: [1.02, 1.8, 0.01],
  floor: [0, 0.3, 0.01], minGapMs: [120, 1000, 10], depth: [0, 1, 0.05], chaseSec: [2, 40, 1],
}
export const BOOST_RANGES: Record<Exclude<keyof BoostSettings, 'bands'>, [number, number, number]> = {
  level: [0, 8, 0.5], comp: [0, 1.5, 0.05], overdrive: [0, 1, 0.05], drive: [0, 8, 0.25], crunchHz: [300, 8000, 100], sparkle: [0, 1, 0.05],
}
export const BAND_RANGE: [number, number, number] = [-12, 12, 0.5]

const num = (v: unknown, [lo, hi]: [number, number, number], d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d }

/** Anything saved or sent, made safe: every number inside its range, missing values from the defaults. */
export function cleanAudioLight(raw: unknown): AudioLight {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { boost?: Record<string, unknown>; lights?: Record<string, unknown> }
  const b = r.boost ?? {}, l = r.lights ?? {}
  const bands = Array.isArray(b.bands) && b.bands.length === BAND_HZ.length ? b.bands.map((g, i) => num(g, BAND_RANGE, DEFAULT_BOOST.bands[i])) : [...DEFAULT_BOOST.bands]
  const boost = { bands } as BoostSettings
  for (const k of Object.keys(BOOST_RANGES) as (keyof typeof BOOST_RANGES)[]) boost[k] = num(b[k], BOOST_RANGES[k], DEFAULT_BOOST[k])
  const lights = { pattern: (['chase', 'together', 'alternate'] as const).find(p => p === l.pattern) ?? DEFAULT_LIGHTS.pattern } as LightTuning
  for (const k of Object.keys(LIGHT_RANGES) as (keyof typeof LIGHT_RANGES)[]) lights[k] = num(l[k], LIGHT_RANGES[k], DEFAULT_LIGHTS[k])
  return { boost, lights }
}

/** Which light groups take the beat on beat number n (strips bs, plant bp, pictures b3, lamp b2). */
export function beatGroups(pattern: LightPattern, n: number): ('bs' | 'bp' | 'b3' | 'b2')[] {
  if (pattern === 'together') return ['bs', 'bp', 'b3', 'b2']
  if (pattern === 'alternate') return n % 2 === 0 ? ['bs', 'b3'] : ['bp', 'b2']
  return [(['bs', 'bp', 'b3', 'b2'] as const)[n % 4]]
}
