'use client'

import { useEffect, useState, type CSSProperties, type RefObject } from 'react'
import { useNowPlaying } from '@/lib/nowplaying'
import { useArtPalette } from '@/lib/artColor'
import { audioPlaying, readBands } from '@/lib/spectrum'
import { DEFAULT_LIGHTS, beatGroups, type LightTuning } from '@/lib/audioLight'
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
 * Club lights move to the music, slowly and on purpose: the bass is listened to for beats (with a minimum gap so it can't strobe),
 * and each beat lights ONE group of lights in a repeating four-beat pattern, then fades out over most of a second:
 *   beat 1 shelf strips, beat 2 plant uplight, beat 3 picture lights + strips, beat 4 shelf lamp.
 * Sets --b1 (strips + plant), --b2 (lamp), --b3 (picture lights), --bs (strips) and --bp (plant), all 0..1, and data-beat on the room.
 * Without the stream's analyser (or when nothing plays) it keeps the slow CSS pulse.
 */
const GROUPS = ['bs', 'bp', 'b2', 'b3'] as const // strips, plant, lamp, pictures
// The light tuning (Admin > Audio and lighting). Read on every frame, so a change on the admin page shows at once.
let tune: LightTuning = { ...DEFAULT_LIGHTS }
export function setClubTuning(t: LightTuning) { tune = { ...t } }
export const clubTuning = () => tune

export function useClubBeat(ref: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const el = ref.current
    if (!on || !el) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const out = [0, 0, 0]
    const env: Record<string, number> = { bs: 0, bp: 0, b2: 0, b3: 0 }
    const last: Record<string, number> = { bs: -1, bp: -1, b2: -1, b3: -1 }
    let avg = 0, lastBeat = 0, count = 0, prev = 0, raf = 0, t0 = performance.now()
    const clear = () => { delete el.dataset.beat; for (const k of GROUPS) { el.style.removeProperty(`--${k}`); last[k] = -1 }; el.style.removeProperty('--club-depth'); el.style.removeProperty('--club-chase') }
    const target: Record<string, number> = { bs: 0.5, bp: 0.5, b2: 0.5, b3: 0.5 }
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.1, (now - t0) / 1000); t0 = now
      if (document.hidden) return
      if (!audioPlaying() || !readBands(out)) { if (el.dataset.beat) clear(); return }
      el.dataset.beat = '1'
      // a beat = the bass jumping well above its recent average, at most about 3 times a second
      const bass = out[0]
      const t = tune
      el.style.setProperty('--club-depth', String(t.depth)); el.style.setProperty('--club-chase', `${t.chaseSec}s`)
      const rising = bass > avg * t.sensitivity + t.floor && bass > prev
      avg += (bass - avg) * Math.min(1, dt * 1.5)
      prev = bass
      // Each beat hands the light to the next group: it fades up while the one before fades down (Ryan, Dec 14: a quick fade to the beat,
      // not a flash). The steps are strips, plant, pictures, lamp; with no beat for a while, everything settles at half.
      if (rising && now - lastBeat > t.minGapMs) {
        lastBeat = now
        const n = count++
        for (const g of GROUPS) target[g] = t.restLevel
        for (const g of beatGroups(t.pattern, n)) target[g] = 1
      } else if (now - lastBeat > t.idleAfterSec * 1000) for (const g of GROUPS) target[g] = t.idleLevel
      // fadeSec to fade most of the way, up or down
      const k = 1 - Math.exp(-dt / t.fadeSec)
      for (const g of GROUPS) {
        env[g] += (target[g] - env[g]) * k
        const v = Math.round(env[g] * 50) / 50
        if (v !== last[g]) { el.style.setProperty(`--${g}`, String(v)); last[g] = v }
      }
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); clear() }
  }, [ref, on])
}
