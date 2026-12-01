'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { useNowPlaying } from '@/lib/nowplaying'
import { useArtPalette } from '@/lib/artColor'
import { getArtTest, onPartyChange, setColorChanging, useParty } from '@/lib/party'
import { ART_PRESETS } from '@/components/ArtTheme'

// "Lights match the album": at night, when the host (or an admin, or the music setting) turned on the color-changing background,
// the room's LED strips chase through the cover's colors and the snake plant's uplight takes them too. Evening look only.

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

export function useClub(): { on: boolean; style: CSSProperties | undefined } {
  const np = useNowPlaying()
  const allow = np?.colorChanging === true
  useEffect(() => { setColorChanging(allow) }, [allow])
  useEffect(() => () => setColorChanging(false), [])
  const { party } = useParty()
  const [preset, setPreset] = useState('')
  useEffect(() => { const sync = () => { const t = getArtTest(); setPreset(t.on ? t.preset : '') }; sync(); return onPartyChange(sync) }, [])
  const cover = useArtPalette(np?.art || undefined)
  const [c1, c2, c3] = ledPalette(preset && ART_PRESETS[preset] ? ART_PRESETS[preset].colors : cover)
  return { on: party, style: party ? ({ '--c1': c1, '--c2': c2, '--c3': c3 } as CSSProperties) : undefined }
}
