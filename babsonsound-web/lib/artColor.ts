'use client'

import { useEffect, useMemo, useState } from 'react'

/** Covers from another server are read through our own copy (/api/art), because the radio server doesn't allow cross-origin reads. */
export function artSrc(url: string): string {
  try { if (new URL(url, location.href).origin !== location.origin) return `/api/art?u=${encodeURIComponent(url)}` } catch { /* ignore */ }
  return url
}

/**
 * A vivid color pulled from a cover image ("#rrggbb"), or '' when the image can't be read
 * (the picture's server must allow cross-origin reads; if it doesn't we quietly fall back).
 */
export function useArtColor(url: string | undefined): string {
  const [state, setState] = useState<{ url: string; color: string }>({ url: '', color: '' })
  useEffect(() => {
    if (!url) return
    let alive = true
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const c = document.createElement('canvas')
        c.width = c.height = 24
        const g = c.getContext('2d', { willReadFrequently: true })!
        g.drawImage(img, 0, 0, 24, 24)
        const px = g.getImageData(0, 0, 24, 24).data
        let r = 0, gr = 0, b = 0, wsum = 0
        for (let i = 0; i < px.length; i += 4) {
          const R = px[i], G = px[i + 1], B = px[i + 2]
          const max = Math.max(R, G, B), min = Math.min(R, G, B)
          const sat = max === 0 ? 0 : (max - min) / max
          const w = sat * sat * (max / 255) + 0.001 // favor colorful, bright pixels over grey and black
          r += R * w; gr += G * w; b += B * w; wsum += w
        }
        let out: [number, number, number] = [r / wsum, gr / wsum, b / wsum]
        const peak = Math.max(...out)
        if (peak < 150 && peak > 0) out = out.map(v => Math.min(255, v * (150 / peak))) as [number, number, number] // keep it bright enough to glow
        const hex = '#' + out.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')
        if (alive) setState({ url, color: hex })
      } catch { if (alive) setState({ url, color: '' }) }
    }
    img.onerror = () => { if (alive) setState({ url, color: '' }) }
    img.src = artSrc(url)
    return () => { alive = false }
  }, [url])
  return url && state.url === url ? state.color : ''
}

// ── Three-color palette from the cover, used to tint the home page (see components/ArtTheme.tsx) ──────────────
/** One switch for the whole album-color theme. Set to false and the page goes back to the plain green look. */
export const ART_THEME = true

/** Official Babson Green (Pantone 3425 C). Every element of the home page starts here. */
export const BABSON_GREEN = '#006644'

function hslOf(R: number, G: number, B: number): [number, number, number] {
  const r = R / 255, g = G / 255, b = B / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  if (d === 0) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, s, l]
}
function hexOf(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')
}
const hueGap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }

/** Skin-tone-like pixel (warm hue, medium saturation and lightness): ignored in the middle of the picture, where faces tend to be. */
function skinLike(h: number, s: number, l: number) {
  // skin (peach/tan) and hair (blond, ginger, brown): warm yellow-orange hues. Reds below 12 degrees stay out of this on purpose (a red sweater is a color, not skin).
  return h >= 12 && h <= 58 && s >= 0.12 && s <= 0.9 && l >= 0.18 && l <= 0.88
}
/** The middle of the picture, where faces and hair usually sit (wide: hair frames the face). */
function inFaceZone(col: number, row: number, N: number) { return col >= N * 0.15 && col < N * 0.85 && row >= N * 0.08 && row < N * 0.85 }

/**
 * [main color, paired green, second color] from a cover. Gray, near-black/white and face-colored pixels from the
 * center are skipped. Each color is nudged to a middle brightness so it reads on both the light and dark themes.
 * Returns [] while loading or when the picture can't be read.
 */
/** The fallback green when the cover has none: a green that sits well next to its main hue: warm covers get emerald, yellows leaf green, greens a deep Babson-like green, blues sea green, purples a fresher green. */
export function pairedGreen(h: number): string {
  const g = h >= 345 || h < 45 ? 152 : h < 75 ? 125 : h < 165 ? 158 : h < 255 ? 150 : 138
  return hexOf(g, 0.72, 0.31)
}

/**
 * Palette from the pixels of a cover (N x N RGBA): [main, paired accent, second, ...up to three more real colors].
 * It goes color hunting: face-colored pixels count much less (and not at all in the middle), so a portrait doesn't turn into
 * just skin tone, and a smaller color (a blue hat, a red eye) still makes the list when it's a real part of the picture.
 */
export function paletteFromPixels(px: ArrayLike<number>, N: number): string[] {
  const BINS = 24
  const bins = Array.from({ length: BINS }, () => ({ w: 0, x: 0, y: 0, s: 0, l: 0, n: 0 }))
  let count = 0, lum = 0
  for (let i = 0; i < px.length; i += 4) {
    const p = i / 4, col = p % N, row = Math.floor(p / N)
    const [h, s, l] = hslOf(px[i], px[i + 1], px[i + 2])
    lum += l
    if (s < 0.16 || l < 0.1 || l > 0.92) continue
    let w = s * (1 - Math.abs(2 * l - 1)) + 0.01
    if (skinLike(h, s, l)) {
      if (inFaceZone(col, row, N)) continue
      w *= 0.25
    }
    const b = bins[Math.floor(h / (360 / BINS)) % BINS]
    b.n++; count++
    b.w += w; b.x += Math.cos((h * Math.PI) / 180) * w; b.y += Math.sin((h * Math.PI) / 180) * w; b.s += s * w; b.l += l * w
  }
  // Black and white, gray or nearly colorless covers get a quiet graphite palette (a faint cool tint), never a stock green and never a made-up color.
  if (count / (N * N) < 0.06) {
    const mid = Math.max(0.4, Math.min(0.58, lum / (N * N) + 0.05))
    return [hexOf(215, 0.06, mid), hexOf(215, 0.06, Math.max(0.3, mid - 0.12)), hexOf(215, 0.05, Math.max(0.28, mid - 0.2)), hexOf(215, 0.05, Math.min(0.66, mid + 0.1)), hexOf(215, 0.04, Math.max(0.3, mid - 0.08)), hexOf(215, 0.04, Math.max(0.3, mid - 0.16))]
  }
  const ranked = bins.filter(b => b.w > 0).sort((a, b) => b.w - a.w)
    .map(b => ({ h: ((Math.atan2(b.y, b.x) * 180) / Math.PI + 360) % 360, s: b.s / b.w, l: b.l / b.w, w: b.w, n: b.n }))
  if (!ranked.length) return []
  const total = ranked.reduce((a, r) => a + r.w, 0)
  const picked: { h: number; s: number; l: number; w: number; n: number }[] = []
  for (const r of ranked) {
    if (picked.length === 5) break
    // Another color counts when it's a real share of the picture: at least 2.5% of the colored pixels (even if they are pale or small, like a blue hat),
    // enough of a tint to read as that color, and at least 4% as much weight as the main one.
    if (picked.length && (r.n / count < 0.025 || r.s < 0.2 || r.w < ranked[0].w * 0.04)) continue
    if (picked.every(p => hueGap(p.h, r.h) >= 38)) picked.push(r)
  }
  // Covers with a single real color get one close neighbour, so there is always a second shade.
  if (picked.length === 1) picked.push({ ...picked[0], h: (picked[0].h + 14) % 360 })
  // Side colors stay a bit quieter than the main one.
  const covers = picked.map((p, i) => hexOf(p.h, Math.max(0.28, Math.min(i ? 0.48 : 0.6, p.s * 0.72)), Math.max(0.34, Math.min(0.62, p.l))))
  // Accent: the cover's own green when it has a real amount of one, else a lighter shade of the main color (never an unrelated green).
  const own = ranked.find(r => r.h >= 75 && r.h <= 170 && r.w / total >= 0.1)
  const green = own ? hexOf(own.h, Math.max(0.3, Math.min(0.55, own.s * 0.75)), 0.31) : hexOf(picked[0].h, Math.max(0.3, Math.min(0.55, picked[0].s * 0.7)), 0.4)
  return [covers[0], green, covers[1], ...covers.slice(2)]
}

export function useArtPalette(url: string | undefined): string[] {
  const [state, setState] = useState<{ url: string; colors: string[] }>({ url: '', colors: [] })
  const [last, setLast] = useState<string[]>([])
  useEffect(() => {
    if (!url || !ART_THEME) return
    let alive = true
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const N = 48
        const c = document.createElement('canvas')
        c.width = c.height = N
        const g = c.getContext('2d', { willReadFrequently: true })!
        g.drawImage(img, 0, 0, N, N)
        const colors = paletteFromPixels(g.getImageData(0, 0, N, N).data, N)
        if (alive) setState({ url, colors })
      } catch { if (alive) setState({ url, colors: [] }) }
    }
    img.onerror = () => { if (alive) setState({ url, colors: [] }) }
    img.src = artSrc(url)
    return () => { alive = false }
  }, [url])
  // the previous cover's palette stays until the next one is read (and for 15 s if there is none), so the page colors never flick
  const fresh = useMemo(() => (ART_THEME && url && state.url === url && state.colors.length ? state.colors : null), [url, state])
  useEffect(() => { if (fresh) setLast(fresh) }, [fresh])
  useEffect(() => {
    if (fresh) return
    const tm = setTimeout(() => setLast([]), 15_000)
    return () => clearTimeout(tm)
  }, [fresh, url])
  return fresh ?? last
}


/**
 * Club-light colors, read straight from the cover (not averaged and not softened like the page theme): the hues that carry the most
 * vivid pixels, strongest first, each as the most vivid real pixel color of its hue bin. Pale or grey covers (a snowman on white) still
 * give their own tint (icy blue) instead of a stock color. Returns [] only for a truly colorless picture.
 */
export function vividFromPixels(px: ArrayLike<number>, N: number): string[] {
  const BINS = 24
  const bins = Array.from({ length: BINS }, () => ({ score: 0, best: -1, bh: 0, bs: 0, bl: 0 }))
  const soft = Array.from({ length: BINS }, () => ({ score: 0, best: -1, bh: 0, bs: 0, bl: 0 }))
  for (let i = 0; i < px.length; i += 4) {
    const p = i / 4, col = p % N, row = Math.floor(p / N)
    const [h, s, l] = hslOf(px[i], px[i + 1], px[i + 2])
    let v0 = 1
    if (l < 0.08 || l > 0.95) continue
    if (skinLike(h, s, l)) { if (inFaceZone(col, row, N)) continue; v0 = 0.25 }
    const b = Math.floor(h / (360 / BINS)) % BINS
    const v = s * s * s * (1 - Math.abs(2 * l - 1)) * v0 // strong colors count far more than big pale areas (a snowy blue sky must not outvote a red shirt)
    const tgt = s >= 0.3 && l >= 0.22 && l <= 0.85 ? bins[b] : s >= 0.08 ? soft[b] : null
    if (!tgt) continue
    tgt.score += v
    if (v > tgt.best) { tgt.best = v; tgt.bh = h; tgt.bs = s; tgt.bl = l }
  }
  const pick = (arr: typeof bins, minShare: number) => {
    const total = arr.reduce((a, b) => a + b.score, 0)
    const out: { h: number; s: number; l: number }[] = []
    for (const b of [...arr].sort((x, y) => y.score - x.score)) {
      if (b.score <= 0 || b.score < total * minShare) break
      if (out.every(o => hueGap(o.h, b.bh) >= 30)) out.push({ h: b.bh, s: b.bs, l: b.bl })
      if (out.length === 3) break
    }
    return out
  }
  let got = pick(bins, 0.02)
  if (!got.length) got = pick(soft, 0.04)
  // True cover colors: no boost in saturation; only very dark ones are lifted a little so they still glow.
  return got.map(c => hexOf(c.h, c.s, Math.max(0.36, Math.min(0.85, c.l))))
}

/** The cover's background: the typical (median) color of its outer border, "#rrggbb", or '' when there are no pixels. */
export function edgeColor(px: ArrayLike<number>, N: number): string {
  const ch: number[][] = [[], [], []]
  const m = Math.max(2, Math.round(N * 0.06))
  for (let i = 0; i < px.length; i += 4) {
    const p = i / 4, col = p % N, row = Math.floor(p / N)
    if (col >= m && col < N - m && row >= m && row < N - m) continue
    for (let c = 0; c < 3; c++) ch[c].push(px[i + c])
  }
  if (!ch[0].length) return ''
  const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]
  return '#' + ch.map(a => Math.round(med(a)).toString(16).padStart(2, '0')).join('')
}

export function useArtVivid(url: string | undefined): { colors: string[]; bg: string } {
  const [state, setState] = useState<{ url: string; colors: string[]; bg: string }>({ url: '', colors: [], bg: '' })
  const [last, setLast] = useState<{ colors: string[]; bg: string }>({ colors: [], bg: '' })
  useEffect(() => {
    if (!url) return
    let alive = true
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const N = 64
        const c = document.createElement('canvas')
        c.width = c.height = N
        const g = c.getContext('2d', { willReadFrequently: true })!
        g.drawImage(img, 0, 0, N, N)
        const data = g.getImageData(0, 0, N, N).data
        const colors = vividFromPixels(data, N), bg = edgeColor(data, N)
        if (alive) setState({ url, colors, bg })
      } catch { if (alive) setState({ url, colors: [], bg: '' }) }
    }
    img.onerror = () => { if (alive) setState({ url, colors: [], bg: '' }) }
    img.src = artSrc(url)
    return () => { alive = false }
  }, [url])
  // keep the last good colors while the next cover is read (and for a short while if there is none), so the lights never flick to stock colors
  const fresh = useMemo(() => (url && state.url === url && state.colors.length ? { colors: state.colors, bg: state.bg } : null), [url, state])
  useEffect(() => { if (fresh) setLast(fresh) }, [fresh])
  useEffect(() => {
    if (fresh) return
    const tm = setTimeout(() => setLast({ colors: [], bg: '' }), 15_000)
    return () => clearTimeout(tm)
  }, [fresh, url])
  return fresh ?? last
}
