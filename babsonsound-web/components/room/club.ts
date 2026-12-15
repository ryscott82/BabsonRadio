'use client'

import { useEffect, useState, type CSSProperties, type RefObject } from 'react'
import { useNowPlaying } from '@/lib/nowplaying'
import { useArtPalette } from '@/lib/artColor'
import { audioPlaying, readBands } from '@/lib/spectrum'
import { DEFAULT_LIGHTS, type LightTuning } from '@/lib/audioLight'
import { getArtTest, onPartyChange, setColorChanging, useParty } from '@/lib/party'
import { ART_PRESETS } from '@/components/ArtTheme'
import { currentTheme, flipTheme } from '@/components/ThemeToggle'

// "Lights match the album": at night, when the host (or an admin, or the music setting) turned on the color-changing background,
// the room's LED strips chase through the cover's colors and the snake plant's uplight takes them too. Evening look only.

// Easter egg: double-tap the beaver in the picture frame and the club lights come on (this browser tab, until you double-tap again).
const FORCE_KEY = 'br-club'
export function clubForced(): boolean { try { return sessionStorage.getItem(FORCE_KEY) === '1' } catch { return false } }
/** Toggle the easter egg. Turning it on also switches the room to the evening, since the lights only show then. */
export function toggleClub(): boolean {
  const on = !clubForced()
  try { if (on) sessionStorage.setItem(FORCE_KEY, '1'); else sessionStorage.removeItem(FORCE_KEY) } catch { /* private mode: nothing to remember */ }
  if (on && currentTheme() !== 'dark') flipTheme()
  window.dispatchEvent(new Event('br-party-change'))
  return on
}

const FALLBACK = ['#ff2e93', '#7b5cff', '#19e3ff']

/** A cover color as an LED would show it: same hue, full saturation, bright. Greys and near-blacks are dropped. */
export function ledColor(hex: string): string | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2
  if (d === 0) return null
  const s = d / (1 - Math.abs(2 * l - 1))
  if (s < 0.18 || l < 0.06) return null
  const h = (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60
  return `hsl(${Math.round(h)} 100% 58%)`
}

/** Three LED colors from a cover palette (repeats what it has, falls back to pink, violet and cyan). */
export function ledPalette(colors: string[]): [string, string, string] {
  const out: string[] = []
  for (const c of colors) { const v = ledColor(c); if (v && !out.includes(v)) out.push(v); if (out.length === 3) break }
  if (!out.length) return FALLBACK as [string, string, string]
  while (out.length < 3) out.push(out[0])
  return [out[0], out[1], out[2]]
}

/** Club lights for the room: on in party mode, or when the beaver easter egg forced them. */
export function useClub(): { on: boolean; style: CSSProperties | undefined } {
  const np = useNowPlaying()
  const allow = np?.colorChanging === true
  useEffect(() => { setColorChanging(allow) }, [allow])
  useEffect(() => () => setColorChanging(false), [])
  const { party } = useParty()
  const [preset, setPreset] = useState('')
  const [forced, setForced] = useState(false)
  useEffect(() => { const sync = () => { const t = getArtTest(); setPreset(t.on ? t.preset : ''); setForced(clubForced()) }; sync(); return onPartyChange(sync) }, [])
  const cover = useArtPalette(np?.art || undefined)
  const [c1, c2, c3] = ledPalette(preset && ART_PRESETS[preset] ? ART_PRESETS[preset].colors : cover)
  const on = party || forced
  return { on, style: on ? ({ '--c1': c1, '--c2': c2, '--c3': c3 } as CSSProperties) : undefined }
}

/**
 * Club lights move to the music (Ryan, Dec 15: smooth and alive, not stagnant or flickery).
 *  - Levels: bass, mids and highs each drive their own lights. Each band is measured against its own recent quiet and loud (so a quiet song
 *    still moves), rises fast (attack about 50 ms) and falls slowly (release from the tuning), so lights breathe with the music instead of flashing.
 *    --e1 bass, --e2 mids, --e3 highs (0..1); the older names follow them: --bs and --bp = bass, --b2 = mids, --b3 = highs.
 *  - Movement: the bass is listened to for beats (with a minimum gap). On each beat the three ceiling moving-head spots swing to new places on the
 *    wall, taking about one beat to get there (--h1x/--h1y ... --h3x/--h3y in pixels of the element, --swing in seconds).
 * Without the stream's analyser (or when nothing plays) it clears everything and the slow CSS look stays.
 */
// The light tuning (Admin > Audio and lighting). Read on every frame, so a change on the admin page shows at once.
let tune: LightTuning = { ...DEFAULT_LIGHTS }
export function setClubTuning(t: LightTuning) { tune = { ...t } }
export const clubTuning = () => tune

/** Places on the wall the moving heads aim at (fractions of the room's width and height). */
export const HEAD_SPOTS: [number, number][] = [[0.18, 0.3], [0.5, 0.22], [0.82, 0.3], [0.32, 0.55], [0.66, 0.5], [0.86, 0.66], [0.14, 0.7], [0.46, 0.78], [0.72, 0.82]]
/** Where head `h` (0..2) aims after beat `n`: the three heads never share a spot, and each walks its own path. */
export const headSpot = (h: number, n: number) => HEAD_SPOTS[(n * (h + 2) + h * 3) % HEAD_SPOTS.length]

const VARS = ['--e1', '--e2', '--e3', '--bs', '--bp', '--b2', '--b3', '--h1x', '--h1y', '--h2x', '--h2y', '--h3x', '--h3y', '--swing', '--club-depth', '--club-chase']

export function useClubBeat(ref: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = ref.current
    if (!on || !el) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const out = [0, 0, 0]
    const env = [0, 0, 0], lo = [0, 0, 0], hi = [0.3, 0.3, 0.3]
    const shown: Record<string, string> = {}
    const put = (k: string, v: string) => { if (shown[k] !== v) { el.style.setProperty(k, v); shown[k] = v } }
    let avg = 0, prev = 0, lastBeat = 0, gap = 500, count = 0, raf = 0, t0 = performance.now()
    const clear = () => { delete el.dataset.beat; for (const k of VARS) el.style.removeProperty(k); for (const k in shown) delete shown[k] }
    const aim = (n: number) => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1
      for (let i = 0; i < 3; i++) { const [fx, fy] = headSpot(i, n); put(`--h${i + 1}x`, `${Math.round(fx * w)}px`); put(`--h${i + 1}y`, `${Math.round(fy * h)}px`) }
    }
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.1, (now - t0) / 1000); t0 = now
      if (document.hidden) return
      if (!audioPlaying() || !readBands(out)) { if (el.dataset.beat) clear(); return }
      const t = tune
      if (!el.dataset.beat) { el.dataset.beat = '1'; aim(0) }
      put('--club-depth', String(t.depth)); put('--club-chase', `${t.chaseSec}s`)
      // levels: each band against its own recent floor and peak, fast up, slow down
      const up = 1 - Math.exp(-dt / 0.05), down = 1 - Math.exp(-dt / Math.min(1.2, Math.max(0.2, t.fadeSec * 2.5)))
      for (let b = 0; b < 3; b++) {
        const v = out[b]
        lo[b] += (v - lo[b]) * (v < lo[b] ? 0.08 : 0.004)
        hi[b] = Math.max(v, hi[b] - dt * 0.12)
        const x = Math.max(0, Math.min(1, (v - lo[b] - t.floor) / Math.max(0.08, hi[b] - lo[b])))
        env[b] += (x - env[b]) * (x > env[b] ? up : down)
      }
      const r = (x: number) => String(Math.round(x * 50) / 50)
      put('--e1', r(env[0])); put('--e2', r(env[1])); put('--e3', r(env[2]))
      put('--bs', r(env[0])); put('--bp', r(env[0])); put('--b2', r(env[1])); put('--b3', r(env[2]))
      // movement: a beat = the bass jumping well above its recent average; the heads swing to new places over about one beat
      const bass = out[0]
      const rising = bass > avg * t.sensitivity + t.floor && bass > prev
      avg += (bass - avg) * Math.min(1, dt * 1.5)
      prev = bass
      if (rising && now - lastBeat > t.minGapMs) {
        if (lastBeat && now - lastBeat < 2000) gap += (now - lastBeat - gap) * 0.3
        lastBeat = now
        put('--swing', `${Math.round(Math.min(1.2, Math.max(0.25, gap / 1000 * 0.9)) * 100) / 100}s`)
        aim(++count)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); clear() }
  }, [ref, on])
}
