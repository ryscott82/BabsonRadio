'use client'

import { useEffect, useState, type CSSProperties, type RefObject } from 'react'
import { useNowPlaying } from '@/lib/nowplaying'
import { useArtVivid } from '@/lib/artColor'
import { audioPlaying, readBands } from '@/lib/spectrum'
import { DEFAULT_LIGHTS, type LightTuning } from '@/lib/audioLight'
import { getArtTest, onPartyChange, setColorChanging, useParty } from '@/lib/party'
import { ART_PRESETS } from '@/components/ArtTheme'
import { currentTheme, flipTheme } from '@/components/ThemeToggle'
import { checkWall } from '@/lib/wallCheck'
import { useTape } from '@/lib/roomTape'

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

const FALLBACK = ['hsl(330 100% 58%)', 'hsl(252 100% 64%)', 'hsl(187 100% 55%)'] // pink, violet, cyan: only while the cover is loading or unreadable

/** A cover color as the LED shows it: the cover's own hue, saturation and lightness (not boosted). Greys and near-blacks are dropped. */
export function ledColor(hex: string): string | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2
  if (d === 0) return null
  const s = d / (1 - Math.abs(2 * l - 1))
  if (s < 0.18 || l < 0.06) return null
  const h = (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60
  // the cover's hue stays exact; washed-out colors are brought up to a rich LED level (Ryan, Dec 15: strong tint, accurate colors)
  return `hsl(${Math.round(h)} ${Math.round(Math.max(s, 0.72) * 100)}% ${Math.round(Math.min(0.62, Math.max(0.5, l)) * 100)}%)`
}

/** Three LED colors from a cover palette (repeats what it has, falls back to pink, violet and cyan). */
let distinct = 3
export function ledPalette(colors: string[]): [string, string, string] {
  distinct = 3
  const out: string[] = []
  for (const c of colors) { const v = ledColor(c); if (v && !out.includes(v)) out.push(v); if (out.length === 3) break }
  if (!out.length) return FALLBACK as [string, string, string]
  distinct = out.length
  while (out.length < 3) out.push(out[0])
  return [out[0], out[1], out[2]]
}

/** The two tones every club light shows at once (Ryan, Dec 15: "very clearly 2 colors at all times", white is fine): a near-white tint of
 *  the cover color for the hot center and a deep, saturated color with the hue turned 35 degrees for the edges. */
export function deepTone(led: string): string {
  const m = /^hsl\((\d+) (\d+)%/.exec(led)
  return m ? `hsl(${(Number(m[1]) + 325) % 360} ${m[2]}% 46%)` : led
}
/** The deep partner of light i: when the cover has more than one color it is the NEXT cover color (true hue, just deeper); a one-color cover shifts the hue. */
export function partnerTone(cs: [string, string, string], i: number, n: number): string {
  if (n < 2) return deepTone(cs[i])
  const m = /^hsl\((\d+) (\d+)%/.exec(cs[(i + 1) % n])
  return m ? `hsl(${m[1]} ${m[2]}% 46%)` : cs[(i + 1) % n]
}
export function whiteTone(led: string): string {
  const m = /^hsl\((\d+) (\d+)%/.exec(led)
  return m ? `hsl(${m[1]} ${Math.min(80, Number(m[2]))}% 90%)` : '#f4f1ff'
}

/** Club lights for the room: on in party mode, or when the beaver easter egg forced them. */
export function useClub(): { on: boolean; style: CSSProperties | undefined; music: boolean } {
  const np = useNowPlaying()
  // A recorded Music show from the library: club lights at once, in its own cover's colors (Ryan, Dec 28), by day too.
  const tape = useTape()
  const music = !!tape.ep && (tape.playing || tape.buffering) && /music/i.test(tape.ep.kind ?? '')
  const allow = np?.colorChanging === true
  useEffect(() => { setColorChanging(allow) }, [allow])
  useEffect(() => () => setColorChanging(false), [])
  const { party } = useParty()
  const [preset, setPreset] = useState('')
  const [forced, setForced] = useState(false)
  useEffect(() => { const sync = () => { const t = getArtTest(); setPreset(t.on ? t.preset : ''); setForced(clubForced()) }; sync(); return onPartyChange(sync) }, [])
  const { colors: cover, bg } = useArtVivid((tape.ep ? tape.ep.art : np?.art) || undefined)
  const [c1, c2, c3] = ledPalette(preset && ART_PRESETS[preset] ? ART_PRESETS[preset].colors : cover)
  const n = distinct, cs: [string, string, string] = [c1, c2, c3]
  const on = party || forced || music
  const style = { '--c1': c1, '--c2': c2, '--c3': c3, '--wall': bg ? checkWall(bg, cs) : partnerTone(cs, 0, n), '--k1': partnerTone(cs, 0, n), '--k2': partnerTone(cs, 1, n), '--k3': partnerTone(cs, 2, n),
    '--w1': whiteTone(c1), '--w2': whiteTone(c2), '--w3': whiteTone(c3) } as CSSProperties
  return { on, style: on ? style : undefined, music }
}

/**
 * Club lights move to the music (Ryan, Dec 15: smooth and alive, not stagnant or flickery).
 *  - Levels: bass, mids and highs each drive their own lights. Each band is measured against its own recent quiet and loud (so a quiet song
 *    still moves), rises fast (attack about 50 ms) and falls slowly (release from the tuning), so lights breathe with the music instead of flashing.
 *    --e1 bass, --e2 mids, --e3 highs (0..1); the older names follow them: --bs and --bp = bass, --b2 = mids, --b3 = highs.
 *  - The three ceiling spots stay put (Ryan, Dec 15: no moving heads); only their brightness follows the music.
 * Without the stream's analyser (or when nothing plays) it clears everything and the slow CSS look stays.
 */
// The light tuning (Admin > Audio and lighting). Read on every frame, so a change on the admin page shows at once.
let tune: LightTuning = { ...DEFAULT_LIGHTS }
export function setClubTuning(t: LightTuning) { tune = { ...t } }
export const clubTuning = () => tune

const VARS = ['--e1', '--e2', '--e3', '--bs', '--bp', '--b2', '--b3', '--club-depth', '--club-chase']

export function useClubBeat(ref: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = ref.current
    if (!on || !el) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const out = [0, 0, 0]
    const env = [0, 0, 0], lo = [0, 0, 0], hi = [0.3, 0.3, 0.3]
    const shown: Record<string, string> = {}
    const put = (k: string, v: string) => { if (shown[k] !== v) { el.style.setProperty(k, v); shown[k] = v } }
    let raf = 0, t0 = performance.now()
    const clear = () => { delete el.dataset.beat; for (const k of VARS) el.style.removeProperty(k); for (const k in shown) delete shown[k] }
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.1, (now - t0) / 1000); t0 = now
      if (document.hidden) return
      if (!audioPlaying() || !readBands(out)) { if (el.dataset.beat) clear(); return }
      const t = tune
      if (!el.dataset.beat) el.dataset.beat = '1'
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
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); clear() }
  }, [ref, on])
}
