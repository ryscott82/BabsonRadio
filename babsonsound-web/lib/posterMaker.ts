'use client'
// The Babson Poster Maker, in the browser: draws a poster on a <canvas> from a small spec. It follows the poster kit (design/poster-kit/make_poster.py)
// and its brand rules: the title is always the biggest thing and is sized to fill the width, at most 4 detail boxes, three looks (Sound, Radio, Studio),
// three colorways (dark, white, mono), four layouts (stack, centered, bottom, corners), and the rough effects (blur, compress, noise).
// Not ported yet: beaver sticker, EQ meter, QR code, steps/roles/list blocks, print size. Use the Python kit or the Poster Maker artifact for those.

export type Look = 'sound' | 'radio' | 'studio'
export type Colorway = 'dark' | 'white' | 'mono'
export type Layout = 'stack' | 'centered' | 'bottom' | 'corners'
export type Tint = 'none' | 'green' | 'dark-green' | 'black' | 'neon' | 'mono'
export interface InfoBox { label: string; value: string }
export interface PosterSpec {
  look: Look; format: 'post' | 'story'; colorway: Colorway; layout: Layout
  kicker: string; title: string; subtitle: string; body: string
  info: InfoBox[]; cta: { text: string; sub: string }; trainingLine: boolean
  /** A photo behind everything, or none (the look's own texture). */
  photo: ImageBitmap | null; tint: Tint; strength: number
  corners: { date: string; time: string; bottomLeft: string; bottomRight: string }
  effects: { blur: number; compress: number; noise: number }
}
export const MAX_INFO = 4
export const SIZES = { post: { w: 1080, h: 1350 }, story: { w: 1080, h: 1920 } }

const IVORY = '#f7f4ed', DKGREEN = '#173d1c', NEON = '#2fa36f', LTGREEN = '#c4fc9c', MUTED = '#b4b0a3', INK = '#141513', LCDG = '#70ee86'
const BAR = "'Barlow Semi Condensed', 'Arial Narrow', Arial, sans-serif"
const CASEY = "'Casey Neistat', 'Barlow Semi Condensed', Arial, sans-serif"
const TRAIN = 'Training is required before using the studio equipment. Sign up on Instagram or the Radio App.'
const BASE = '/poster-kit/'

let loaded: Promise<void> | null = null
const imgs = new Map<string, Promise<HTMLImageElement>>()
export function loadAssets(): Promise<void> {
  if (!loaded) loaded = (async () => {
    const f = [
      new FontFace('Barlow Semi Condensed', `url(${BASE}fonts/barlow-semi-condensed-latin-700-normal.woff2)`, { weight: '700' }),
      new FontFace('Barlow Semi Condensed', `url(${BASE}fonts/barlow-semi-condensed-latin-500-normal.woff2)`, { weight: '500' }),
      new FontFace('Casey Neistat', `url(${BASE}fonts/casey-neistat.ttf)`),
    ]
    await Promise.all(f.map(x => x.load().then(l => document.fonts.add(l)).catch(() => {})))
  })()
  return loaded
}
const img = (name: string) => {
  let p = imgs.get(name)
  if (!p) { p = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = BASE + name }); imgs.set(name, p) }
  return p
}

interface Theme { dark: boolean; mono: boolean; ink: string; muted: string; card: string; cardInk: string; border: string | null; label: string; shadow: string; band: string; bandInk: string; bandShadow: string; kicker: string; logo: string }
export function theme(look: Look, cw: Colorway): Theme {
  if (cw === 'dark') return { dark: true, mono: false, ink: look === 'studio' ? '#e3e7ec' : IVORY, muted: look === 'studio' ? '#a7aeb8' : MUTED, card: IVORY, cardInk: INK, border: null, label: DKGREEN, shadow: NEON, band: NEON, bandInk: INK, bandShadow: '#000', kicker: look === 'studio' ? LCDG : NEON, logo: 'sound-logo.png' }
  if (cw === 'mono') return { dark: false, mono: true, ink: '#000', muted: '#333', card: '#fff', cardInk: '#000', border: '#000', label: '#000', shadow: '#000', band: '#000', bandInk: '#fff', bandShadow: '#777', kicker: '#000', logo: 'sound-logo-mono.png' }
  return { dark: false, mono: false, ink: INK, muted: '#55534c', card: '#fff', cardInk: INK, border: INK, label: DKGREEN, shadow: NEON, band: NEON, bandInk: INK, bandShadow: INK, kicker: DKGREEN, logo: 'sound-logo.png' }
}

function textureFor(look: Look, cw: Colorway): string | null {
  if (cw === 'mono') return null
  if (look === 'sound') return cw === 'dark' ? 'leather-black.jpg' : null
  if (look === 'radio') return cw === 'dark' ? 'oak-dark.jpg' : 'oak-light.jpg'
  return cw === 'dark' ? 'metal-night.png' : 'metal-day.png'
}

const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const TINTS: Record<Exclude<Tint, 'none' | 'mono'>, [string, string]> = { green: ['#06210f', '#7fe3a4'], 'dark-green': ['#03120a', '#2e8a52'], black: ['#050505', '#8a8a8a'], neon: ['#000000', LTGREEN] }

/** Cover the whole poster with a photo, tinted (duotone from dark to light) so text stays readable. */
function drawPhoto(ctx: CanvasRenderingContext2D, W: number, H: number, bmp: ImageBitmap, tint: Tint, strength: number) {
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d')!
  const s = Math.max(W / bmp.width, H / bmp.height)
  x.drawImage(bmp, (W - bmp.width * s) / 2, (H - bmp.height * s) / 2, bmp.width * s, bmp.height * s)
  if (tint !== 'none') {
    const d = x.getImageData(0, 0, W, H), a = d.data
    const [lo, hi] = tint === 'mono' ? [[0, 0, 0], [255, 255, 255]] : TINTS[tint].map(hex)
    for (let i = 0; i < a.length; i += 4) {
      const l = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255
      for (let k = 0; k < 3; k++) a[i + k] = a[i + k] * (1 - strength) + (lo[k] + (hi[k] - lo[k]) * l) * strength
    }
    x.putImageData(d, 0, 0)
  }
  ctx.drawImage(c, 0, 0)
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? line + ' ' + w : w
      if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w } else line = t
    }
    out.push(line)
  }
  return out
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r)
}

/** Title: the biggest thing on the poster. Sized to the widest line, never past maxPx. Returns its height. */
function title(ctx: CanvasRenderingContext2D, sp: PosterSpec, T: Theme, x: number, y: number, maxW: number, maxPx: number, align: CanvasTextAlign, upper = false, draw = true): number {
  const sound = sp.look === 'sound'
  const raw = sp.title || ' '
  const lines = (sound ? raw.toLowerCase() : upper ? raw.toUpperCase() : raw).split('\n')
  const fam = sound ? CASEY : BAR, wt = sound ? '400' : '700'
  ctx.font = `${wt} 100px ${fam}`
  const widest = Math.max(...lines.map(l => ctx.measureText(l).width), 1)
  const size = Math.min(maxPx, Math.floor(100 * maxW / widest))
  const lh = size * (sound ? 0.95 : 1.0)
  if (draw) {
    ctx.font = `${wt} ${size}px ${fam}`; ctx.textAlign = align; ctx.textBaseline = 'top'
    const tx = align === 'center' ? x + maxW / 2 : align === 'right' ? x + maxW : x
    lines.forEach((l, i) => {
      const ty = y + i * lh
      if (sound) {
        const o = Math.max(3, size * 0.03), d = size * 0.055
        ctx.lineJoin = 'round'
        ctx.fillStyle = T.shadow; ctx.strokeStyle = '#000'
        ctx.lineWidth = o * 2; ctx.strokeText(l, tx + d, ty + d); ctx.fillText(l, tx + d, ty + d)
        ctx.strokeText(l, tx, ty); ctx.fillStyle = '#fff'; ctx.fillText(l, tx, ty)
      } else { ctx.fillStyle = sp.look === 'radio' && sp.colorway === 'dark' ? IVORY : T.ink; ctx.fillText(l, tx, ty) }
    })
  }
  return lines.length * lh
}

function boxFill(ctx: CanvasRenderingContext2D, sp: PosterSpec, T: Theme, x: number, y: number, w: number, h: number) {
  const look = sp.look, r = look === 'sound' ? 0 : 12
  ctx.save()
  if (look === 'sound') { ctx.fillStyle = T.shadow; ctx.fillRect(x + 10, y + 10, w, h) }
  else if (!T.mono) { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8 }
  if (look === 'studio' && T.dark) { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#4a4e55'); g.addColorStop(1, '#3a3d43'); ctx.fillStyle = g }
  else if (look === 'studio' && !T.mono) { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#eef0f2'); g.addColorStop(1, '#cfd3d8'); ctx.fillStyle = g }
  else ctx.fillStyle = look === 'radio' && T.dark ? IVORY : T.card
  rr(ctx, x, y, w, h, r); ctx.fill()
  ctx.restore()
  if (T.border && !(look === 'studio' && !T.mono)) { ctx.strokeStyle = T.border; ctx.lineWidth = 4; rr(ctx, x, y, w, h, r); ctx.stroke() }
}
const boxInk = (sp: PosterSpec, T: Theme) => (sp.look === 'studio' && T.dark ? '#e3e7ec' : T.cardInk)
const labelInk = (sp: PosterSpec, T: Theme) => (sp.look === 'studio' && T.dark ? LCDG : T.label)

/** One flow item: how tall it is, and how to draw it at y. */
interface Item { h: number; gap: number; draw: (y: number) => void }

export async function renderPoster(canvas: HTMLCanvasElement, sp: PosterSpec): Promise<{ warnings: string[] }> {
  await loadAssets()
  const { w: W, h: H } = SIZES[sp.format]
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')!
  const T = theme(sp.look, sp.colorway), warnings: string[] = []
  const M = 72, IW = W - 2 * M
  if (sp.title.trim().split(/\s+/).filter(Boolean).length > 4) warnings.push('The title is longer than four words. A short title reads better.')

  // background
  const tex = textureFor(sp.look, sp.colorway)
  ctx.fillStyle = T.dark ? '#121211' : '#ffffff'; ctx.fillRect(0, 0, W, H)
  if (tex) {
    const t = await img(tex); const pat = ctx.createPattern(t, 'repeat')
    if (pat) { ctx.save(); ctx.scale(0.8, 0.8); ctx.fillStyle = pat; ctx.fillRect(0, 0, W / 0.8, H / 0.8); ctx.restore() }
  } else if (!T.mono) { ctx.fillStyle = IVORY; ctx.fillRect(0, 0, W, H) }
  if (sp.photo) {
    drawPhoto(ctx, W, H, sp.photo, T.mono && sp.tint === 'none' ? 'mono' : sp.tint, sp.strength)
    if (T.dark) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.3, 'rgba(0,0,0,0)'); g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.65)')
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    } else { ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.fillRect(0, 0, W, H) }
  }

  // footer: the Babson Sound logo
  const logo = await img(T.logo)
  const lw = 230, lh = lw * logo.height / logo.width
  const footerH = lh + 40
  ctx.drawImage(logo, M, H - M - lh + 8, lw, lh)

  if (sp.layout === 'corners') {
    const col = T.mono ? '#fff' : T.dark ? NEON : DKGREEN
    const big = (t: string, x: number, y: number, px: number, al: CanvasTextAlign) => { ctx.font = `700 ${px}px ${BAR}`; ctx.fillStyle = col; ctx.textAlign = al; ctx.textBaseline = 'top'; ctx.fillText(t.toUpperCase(), x, y) }
    const th = title(ctx, sp, T, M, M, IW * 0.55, 270, 'left', true)
    const y = M + th + 22
    if (sp.subtitle) { ctx.font = `500 34px ${BAR}`; ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.fillText(sp.subtitle.toUpperCase(), M, y) }
    let ry = M + 8
    for (const t of [sp.corners.date, sp.corners.time]) for (const l of t ? t.split('\n') : []) { big(l, W - M, ry, 104, 'right'); ry += 104 * 0.95 }
    ctx.font = `500 38px ${BAR}`; ctx.fillStyle = col; ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'; ctx.fillText(sp.corners.bottomLeft.toUpperCase(), M, H - M)
    ctx.textAlign = 'right'; ctx.fillText(sp.corners.bottomRight.toUpperCase(), W - M, H - M)
    return finish(canvas, sp, warnings)
  }

  // the flow: kicker, title, subtitle and body, info boxes, call to action, training line
  const align: CanvasTextAlign = sp.layout === 'centered' ? 'center' : 'left'
  const ax = align === 'center' ? M + IW / 2 : M
  const items: Item[] = []
  if (sp.kicker) items.push({ h: 38, gap: 22, draw: y => { ctx.font = `700 32px ${BAR}`; ctx.fillStyle = T.kicker; ctx.textAlign = align; ctx.textBaseline = 'top'; if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '3px'; ctx.fillText(sp.kicker.toUpperCase(), ax, y); if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px' } })
  const th = title(ctx, sp, T, M, 0, IW, sp.layout === 'stack' ? 230 : 260, align, false, false)
  items.push({ h: th, gap: 34, draw: y => { title(ctx, sp, T, M, y, IW, sp.layout === 'stack' ? 230 : 260, align) } })
  const textBlock = (t: string, px: number, wt: string, color: string, gap: number) => {
    ctx.font = `${wt} ${px}px ${BAR}`
    const lines = wrap(ctx, t, IW), lh = px * 1.25
    items.push({ h: lines.length * lh, gap, draw: y => { ctx.font = `${wt} ${px}px ${BAR}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'top'; lines.forEach((l, i) => ctx.fillText(l, ax, y + i * lh)) } })
  }
  if (sp.subtitle) textBlock(sp.subtitle, 46, '700', T.ink, 22)
  if (sp.body) textBlock(sp.body.slice(0, 160), 34, '500', T.dark ? T.muted : T.ink, 34)
  const info = sp.info.filter(i => i.label.trim() || i.value.trim()).slice(0, MAX_INFO)
  if (info.length) {
    const cols = info.length === 1 ? 1 : 2, gw = 22, cw = (IW - gw * (cols - 1)) / cols, bh = 124, rows = Math.ceil(info.length / cols)
    items.push({ h: rows * bh + (rows - 1) * gw, gap: 34, draw: y => {
      info.forEach((it, i) => {
        const bx = M + (i % cols) * (cw + gw), by = y + Math.floor(i / cols) * (bh + gw)
        boxFill(ctx, sp, T, bx, by, cw, bh)
        ctx.textAlign = 'left'; ctx.textBaseline = 'top'
        ctx.font = `700 26px ${BAR}`; ctx.fillStyle = labelInk(sp, T); ctx.fillText(it.label.toUpperCase(), bx + 24, by + 16)
        let px = 42; ctx.font = `700 ${px}px ${BAR}`
        while (px > 24 && ctx.measureText(it.value).width > cw - 48) { px -= 2; ctx.font = `700 ${px}px ${BAR}` }
        ctx.fillStyle = boxInk(sp, T); ctx.fillText(it.value, bx + 24, by + 56)
      })
    } })
  }
  if (sp.cta.text.trim()) {
    const bh = sp.cta.sub ? 128 : 92
    items.push({ h: bh, gap: 30, draw: y => {
      const band = sp.look === 'studio' && !T.mono ? (T.dark ? LCDG : NEON) : T.band
      ctx.save(); if (sp.look === 'sound' || T.mono) { ctx.fillStyle = T.bandShadow; ctx.fillRect(M + 10, y + 10, IW, bh) }
      ctx.fillStyle = band; rr(ctx, M, y, IW, bh, sp.look === 'sound' ? 0 : 12); ctx.fill(); ctx.restore()
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = T.bandInk
      ctx.font = `700 50px ${BAR}`; ctx.fillText(sp.cta.text.toUpperCase(), M + 30, y + 16)
      if (sp.cta.sub) { ctx.font = `600 30px ${BAR}`; ctx.fillText(sp.cta.sub, M + 30, y + 74) }
    } })
  }
  if (sp.trainingLine) textBlock(TRAIN, 30, '500', T.dark ? T.muted : T.ink, 0)

  const total = items.reduce((a, i, k) => a + i.h + (k < items.length - 1 ? i.gap : 0), 0)
  const room = H - 2 * M - footerH
  if (total > room) warnings.push('There is too much text for this poster. Cut a line or switch to the story size.')
  let y = sp.layout === 'bottom' ? H - M - footerH - total : sp.layout === 'centered' ? M + Math.max(0, (room - total) / 2) : M
  for (const i of items) { i.draw(y); y += i.h + i.gap }
  return finish(canvas, sp, warnings)
}

/** Rough effects: blur softens, compress adds low-res and JPEG blocks, noise adds grain. 0 is off, 1 is heavy. */
async function finish(canvas: HTMLCanvasElement, sp: PosterSpec, warnings: string[]) {
  const { blur, compress, noise } = sp.effects, W = canvas.width, H = canvas.height
  const ctx = canvas.getContext('2d')!
  if (blur > 0) {
    const c = document.createElement('canvas'); c.width = W; c.height = H
    c.getContext('2d')!.drawImage(canvas, 0, 0)
    ctx.save(); ctx.filter = `blur(${(blur * 6).toFixed(1)}px)`; ctx.drawImage(c, 0, 0); ctx.restore()
  }
  if (compress > 0) {
    const s = 1 - compress * 0.7, c = document.createElement('canvas'); c.width = Math.round(W * s); c.height = Math.round(H * s)
    c.getContext('2d')!.drawImage(canvas, 0, 0, c.width, c.height)
    const url = c.toDataURL('image/jpeg', Math.max(0.05, 0.6 - compress * 0.5))
    const back = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
    ctx.imageSmoothingEnabled = compress < 0.5; ctx.drawImage(back, 0, 0, W, H)
  }
  if (noise > 0) {
    const d = ctx.getImageData(0, 0, W, H), a = d.data, amp = noise * 70
    for (let i = 0; i < a.length; i += 4) { const n = (Math.random() - 0.5) * amp; a[i] += n; a[i + 1] += n; a[i + 2] += n }
    ctx.putImageData(d, 0, 0)
  }
  return { warnings }
}

export const EFFECT_PRESETS: Record<string, PosterSpec['effects']> = { none: { blur: 0, compress: 0, noise: 0 }, rough: { blur: 0.25, compress: 0.35, noise: 0.3 }, photocopy: { blur: 0.4, compress: 0.6, noise: 0.8 }, screenshot: { blur: 0.2, compress: 0.45, noise: 0.1 } }

export function canvasJpeg(canvas: HTMLCanvasElement, q = 0.88): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Could not save the poster picture.'))), 'image/jpeg', q))
}
