import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AUTO_FADE_S, autoFadeLabel, autoFadeMs, bpmAt, clampSpeed, detectBpm, peaks, resample, speedText } from './deckAudio.ts'

/** A click track: short noisy bursts on every beat, a quieter one on the off-beats, with some hiss. */
function clicks(bpm: number, seconds: number, sr = 22050, seed = 1): Float32Array {
  const out = new Float32Array(Math.round(seconds * sr))
  let r = seed
  const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648 - 0.5 }
  for (let i = 0; i < out.length; i++) out[i] = rnd() * 0.02
  const beat = (60 / bpm) * sr
  for (let k = 0; k * beat < out.length; k++) {
    const at = Math.round(k * beat), amp = 0.9
    for (let i = 0; i < 600 && at + i < out.length; i++) out[at + i] += rnd() * amp * Math.exp(-i / 120)
    const off = Math.round(at + beat / 2)
    for (let i = 0; i < 400 && off + i < out.length; i++) out[off + i] += rnd() * 0.25 * Math.exp(-i / 80)
  }
  return out
}

test('detectBpm finds the tempo of steady beats', () => {
  for (const bpm of [92, 120, 128, 140]) {
    const got = detectBpm(clicks(bpm, 40), 22050)
    assert.ok(got !== null && Math.abs(got - bpm) <= 1, `${bpm} read as ${got}`)
  }
})

test('detectBpm gives no tempo for silence, steady noise or a short clip', () => {
  assert.equal(detectBpm(new Float32Array(22050 * 20), 22050), null)
  let a = 7 // mulberry32: noise with no hidden rhythm
  const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const noise = Float32Array.from({ length: 22050 * 20 }, () => rnd() - 0.5)
  assert.equal(detectBpm(noise, 22050), null)
  assert.equal(detectBpm(clicks(120, 3), 22050), null)
})

test('speed stays within plus or minus 8 percent and reads as a percent', () => {
  assert.equal(clampSpeed(0.2), 0.08)
  assert.equal(clampSpeed(-1), -0.08)
  assert.equal(clampSpeed(Number.NaN), 0)
  assert.equal(clampSpeed(0.03333), 0.033)
  assert.equal(speedText(0.033), '+3.3%')
  assert.equal(speedText(0), '0.0%')
  assert.equal(speedText(-0.005), '-0.5%')
})

test('tempo at speed', () => {
  assert.equal(bpmAt(120, 0.033), 124)
  assert.equal(bpmAt(118, 0), 118)
  assert.equal(bpmAt(null, 0.02), null)
  assert.equal(bpmAt(0, 0), null)
})

test('Auto-fade is 8 beats, or 3 seconds with no tempo', () => {
  assert.equal(autoFadeMs(120), 4000)
  assert.equal(autoFadeMs(96), 5000)
  assert.equal(autoFadeMs(120, 0.08), Math.round((8 * 60 / 129.6) * 1000))
  assert.equal(autoFadeMs(null), AUTO_FADE_S * 1000)
  assert.equal(autoFadeLabel(128), '8 beats')
  assert.equal(autoFadeLabel(null), '3 seconds')
})

test('peaks: loudest slice is 1, silence is all zeros, and they resample', () => {
  const ch = new Float32Array(1000)
  for (let i = 500; i < 600; i++) ch[i] = i % 2 ? 0.5 : -0.5
  for (let i = 0; i < 100; i++) ch[i] = 0.25
  const p = peaks([ch], 10)
  assert.equal(p.length, 10)
  assert.equal(p[5], 1)
  assert.equal(p[0], 0.5)
  assert.equal(p[9], 0)
  assert.deepEqual(peaks([new Float32Array(100)], 4), [0, 0, 0, 0])
  assert.deepEqual(resample([0.1, 0.9, 0.3, 0.2], 2), [0.9, 0.3])
  assert.equal(resample([], 3).length, 3)
})
