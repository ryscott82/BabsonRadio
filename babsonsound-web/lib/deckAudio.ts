// Pure helpers for the booth's Digital DJ decks: the whole-track waveform, the tempo, the speed control and the Auto-fade length.
// No browser APIs here (the decoding is in components/booth/deckAnalysis.ts), so all of it is tested with node:test.

/** The speed control goes this far either way: 0.08 is plus or minus 8 percent, like a DJ deck's pitch fader. */
export const SPEED_RANGE = 0.08
/** Auto-fade lasts this many beats of the deck that is playing, or AUTO_FADE_S seconds when its tempo is unknown. */
export const AUTO_FADE_BEATS = 8
export const AUTO_FADE_S = 3
const MIN_FADE_S = 1, MAX_FADE_S = 12

/** A speed setting kept inside the range and rounded to a tenth of a percent (0.033 is +3.3 percent). */
export function clampSpeed(s: number): number {
  if (!Number.isFinite(s)) return 0
  const c = Math.max(-SPEED_RANGE, Math.min(SPEED_RANGE, s))
  return Math.round(c * 1000) / 1000
}

/** "+3.3%", "-0.5%", "0.0%" */
export function speedText(s: number): string {
  const p = clampSpeed(s) * 100
  return `${p > 0 ? '+' : ''}${p.toFixed(1)}%`
}

/** The tempo at the current speed, to a tenth (null when the track's tempo is unknown). */
export function bpmAt(bpm: number | null | undefined, speed: number): number | null {
  if (!bpm || !Number.isFinite(bpm) || bpm <= 0) return null
  return Math.round(bpm * (1 + clampSpeed(speed)) * 10) / 10
}

/** How long Auto-fade takes, in milliseconds: 8 beats at the playing deck's tempo (with its speed), or 3 seconds without a tempo. */
export function autoFadeMs(bpm: number | null | undefined, speed = 0): number {
  const b = bpmAt(bpm, speed)
  if (!b) return AUTO_FADE_S * 1000
  const s = (AUTO_FADE_BEATS * 60) / b
  return Math.round(Math.max(MIN_FADE_S, Math.min(MAX_FADE_S, s)) * 1000)
}

/** The label under Auto-fade. */
export const autoFadeLabel = (bpm: number | null | undefined) => (bpm ? `${AUTO_FADE_BEATS} beats` : `${AUTO_FADE_S} seconds`)

/** Peaks for the waveform: the loudest sample in each of `buckets` equal slices of the track, across the channels, scaled so the
 *  loudest slice is 1. Silence gives all zeros. */
export function peaks(channels: readonly Float32Array[], buckets: number): number[] {
  const n = channels[0]?.length ?? 0
  const out = new Array<number>(Math.max(0, buckets)).fill(0)
  if (!n || buckets <= 0) return out
  for (let b = 0; b < buckets; b++) {
    const from = Math.floor((b * n) / buckets), to = Math.max(from + 1, Math.floor(((b + 1) * n) / buckets))
    let m = 0
    for (const ch of channels) {
      for (let i = from; i < to && i < n; i += 4) { const v = Math.abs(ch[i]); if (v > m) m = v } // every 4th sample is plenty for a drawing
    }
    out[b] = m
  }
  const top = Math.max(...out)
  return top > 0 ? out.map(v => Math.round((v / top) * 1000) / 1000) : out
}

/** Peaks squeezed (or stretched) to a new number of bars, keeping the loudest in each bar. */
export function resample(p: readonly number[], bars: number): number[] {
  if (!p.length || bars <= 0) return new Array<number>(Math.max(0, bars)).fill(0)
  return Array.from({ length: bars }, (_, b) => {
    const from = Math.floor((b * p.length) / bars), to = Math.max(from + 1, Math.floor(((b + 1) * p.length) / bars))
    let m = 0
    for (let i = from; i < to && i < p.length; i++) if (p[i] > m) m = p[i]
    return m
  })
}

/**
 * The tempo of a track, or null when there is no steady beat. Mono samples in; reads up to `maxSeconds`.
 * How: the loudness, 100 times a second; where it jumps up (the onsets); then which beat length those jumps repeat at
 * (autocorrelation), between 60 and 200 BPM, with a gentle lean toward 120 so a track is not read at half or double its speed.
 * Answers between 70 and 180 BPM, to a tenth.
 */
export function detectBpm(mono: Float32Array, sampleRate: number, maxSeconds = 150): number | null {
  if (!sampleRate || mono.length < sampleRate * 8) return null
  const fps = 100, hop = Math.max(1, Math.round(sampleRate / fps)), rate = sampleRate / hop
  const end = Math.min(mono.length, Math.round(maxSeconds * sampleRate))
  const frames = Math.floor(end / hop)
  const env = new Float32Array(frames)
  for (let f = 0; f < frames; f++) {
    let e = 0
    for (let i = f * hop, j = i + hop; i < j; i++) e += mono[i] * mono[i]
    env[f] = Math.log(1e-9 + e / hop)
  }
  const on = new Float32Array(frames)
  let mean = 0
  for (let f = 1; f < frames; f++) { const d = env[f] - env[f - 1]; on[f] = d > 0 ? d : 0; mean += on[f] }
  mean /= frames
  let energy = 0
  for (let f = 0; f < frames; f++) { on[f] -= mean; energy += on[f] * on[f] }
  if (energy <= 1e-6) return null

  // A touch of smoothing, so a beat that falls between two frames still lines up with itself.
  const sm = new Float32Array(frames)
  for (let f = 1; f < frames - 1; f++) sm[f] = 0.25 * on[f - 1] + 0.5 * on[f] + 0.25 * on[f + 1]

  const maxLag = Math.ceil((rate * 60) / 60), top = Math.min(frames - 1, 4 * maxLag + 2)
  const raw = new Float64Array(top + 2)
  for (let lag = 1; lag <= top; lag++) { let s = 0; for (let f = lag; f < frames; f++) s += sm[f] * sm[f - lag]; raw[lag] = s / (frames - lag) }
  const at = (x: number) => { const i = Math.floor(x), k = x - i; return i + 1 > top ? 0 : raw[i] * (1 - k) + raw[i + 1] * k }

  // Score each tempo by how well the onsets repeat at 1, 2, 3 and 4 beats (so a pattern that only lines up every beat and a half loses).
  let best = 0, bestScore = -Infinity, sum = 0, count = 0
  for (let bpm = 60; bpm <= 200; bpm += 0.25) {
    const P = (rate * 60) / bpm
    let sc = 0
    for (let k = 1; k <= 4; k++) sc += at(k * P) / k
    const lean = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2)
    sum += Math.max(0, sc); count++
    if (sc * lean > bestScore) { bestScore = sc * lean; best = bpm }
  }
  // A steady beat repeats strongly: the onsets one beat apart match at least a sixth as well as the onsets match themselves.
  let self = 0
  for (let f = 0; f < frames; f++) self += sm[f] * sm[f]
  self /= frames
  const P = (rate * 60) / best, steady = Math.min(at(P), at(2 * P)) / (self || 1)
  if (!best || steady < 0.16 || bestScore < 2 * (sum / Math.max(1, count))) return null // nothing stands out: no steady beat
  let bpm = best
  while (bpm < 70) bpm *= 2
  while (bpm > 180) bpm /= 2
  return Math.round(bpm * 10) / 10
}
