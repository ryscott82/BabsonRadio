// Plain values (no browser code), so the server can read them too (lib/audioLight.ts). lib/spectrum.ts re-exports them.
/**
 * The knob's boost zone. All of this can be tuned live on Admin > Audio and lighting (saved in config/audioLight); these are the built-in defaults.
 * bands: gain in dB at each of the 8 EQ bands when the knob is at its maximum (+6 dB); less boost scales them down in step.
 * level: extra overall volume in dB at maximum. overdrive: how much of the crunchy copy is mixed in (0 = none). drive: how hard that copy is driven.
 * crunchHz: only sound above this is crunched. sparkle: harmonic shimmer added to the highs (0 = none). comp: strength of the glue compressor (0 = none).
 */
export interface BoostSettings { bands: number[]; level: number; overdrive: number; drive: number; crunchHz: number; sparkle: number; comp: number }
export const BAND_HZ = [60, 150, 350, 800, 1800, 4000, 8000, 14000]
export const DEFAULT_BOOST: BoostSettings = {
  bands: [9, 6, -3, -1, 0.5, 3, 6, 7], // big bass, a dip through the muddy low mids, shiny highs and air
  level: 3, overdrive: 0, drive: 3, crunchHz: 1800, sparkle: 0, comp: 1,
}
