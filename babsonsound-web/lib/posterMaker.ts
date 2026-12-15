'use client'
// The Babson Poster Maker, in the browser: draws a poster on a <canvas> from a spec. It is a port of the poster kit (design/poster-kit/make_poster.py),
// so the brand rules are the same: the title is always the biggest thing and is sized to fill the width, at most 4 detail boxes, three looks
// (Sound, Radio, Studio), three colorways (dark, white, mono), four layouts, the Studio LCD, the Radio beaver and EQ, a QR code on print, and the rough effects.
// Every size is the kit's own number times the format's scale, so a poster made here matches one made with the kit.
import qrcode from './vendor/qrcode.mjs'
import { qrTarget, logoSize, LOGO_CLEAR_SPACE } from './posterRules.ts'
import { normalizeLineup, lineupColors, defaultLineup, type LineupSpec } from './lineup.ts'
import { drawLineup, lineupProblems } from './posterLineup.ts'

export type { LineupSpec }

export type Look = 'sound' | 'radio' | 'studio'
export type Colorway = 'dark' | 'white' | 'mono'
export type Layout = 'stack' | 'centered' | 'bottom' | 'corners' | 'lineup'
export type Format = 'post' | 'story' | 'print'
export type Tint = 'none' | 'green' | 'dark-green' | 'black' | 'neon' | 'mono' | 'onair' | `#${string}`
/** Font choice: the look's own, Barlow everywhere, Brush Up everywhere, or a Brush Up title over Barlow text. */
/** Crop of a photo: zoom 1 to 3, and pan from -1 (left or top) to 1 (right or bottom). */
export interface PhotoView { zoom: number; x: number; y: number }
export const NO_VIEW: PhotoView = { zoom: 1, x: 0, y: 0 }
export type CardFrame = 'white' | 'black' | 'polaroid' | 'none'
/** The two poster fonts. */
export type PosterFont = 'barlow' | 'brush-up'
/** Title, subtitle and the other text each pick their own font. */
export interface PosterFonts { title: PosterFont; subtitle: PosterFont; text: PosterFont }
/** What each type starts with (choosing a type resets the fonts to this): Sound titles are Brush Up, everything else Barlow. */
export const defaultFonts = (look: Look): PosterFonts => ({ title: look === 'sound' ? 'brush-up' : 'barlow', subtitle: 'barlow', text: 'barlow' })
/** The things on a poster that can be dragged and resized on the canvas. */
export type LayerId = 'kicker' | 'title' | 'subtitle' | 'body' | 'block' | 'cta' | 'card' | 'lcd' | 'training' | 'footer' | 'beaver' | 'eq'
export interface LayerMove { dx: number; dy: number; scale: number }
export interface Hit { id: LayerId; x: number; y: number; w: number; h: number; centered?: boolean }
export type BlockType = 'none' | 'info' | 'list' | 'steps' | 'roles'
export type TextureName = 'auto' | 'leather' | 'leather-green' | 'oak-dark' | 'oak-light' | 'metal-night' | 'metal-day' | 'ceramic' | 'paper'
export interface InfoBox { label: string; value: string }
export interface Lcd { on: boolean; big: string; bigLive: boolean; topLeft: string; topRight: string; bottomLeft: string; bottomRight: string; sideLabel: string; sideValue: string }
export interface PosterSpec {
  look: Look; format: Format; colorway: Colorway; layout: Layout
  kicker: string; title: string; subtitle: string; body: string
  block: { type: BlockType; info: InfoBox[]; list: string[]; steps: { title: string; text: string }[]; roles: { name: string; text: string }[] }
  cta: { text: string; sub: string }; trainingLine: boolean
  /** The whole background: one of the textures, or a photo (tinted). */
  texture: TextureName
  photo: ImageBitmap | null; tint: Tint; strength: number
  /** A framed, tilted photo card in the middle. */
  card: ImageBitmap | null; cardTint: Tint; cardStrength: number; cardBrightness: number; cardContrast: number; cardFrame: CardFrame; photoView?: PhotoView; cardView?: PhotoView
  beaver: boolean; eq: boolean; tilt: boolean; lcd: Lcd
  corners: { date: string; time: string; bottomLeft: string; bottomRight: string }
  /** The lineup layouts (headliners, opening acts, torn paper): used when layout is 'lineup'. See lib/lineup.ts. */
  lineup: LineupSpec
  effects: { blur: number; compress: number; noise: number }
  qrUrl: string; qrLabel: string
  /** The event's short code, added to the standard QR address as ?e= so scans can be counted per poster (lib/posterRules.ts). */
  qrEvent?: string
  fonts: PosterFonts
  /** Text color and accent (bands, shadows, labels) overrides; null keeps the look's own. */
  inkColor: string | null; accentColor: string | null
  /** The title's drop shadow color; null follows the accent color, then the type's own. */
  shadowColor: string | null
  /** Drag and resize on the canvas: dx and dy are fractions of the poster width and height. */
  moves: Partial<Record<LayerId, LayerMove>>
  /** Items taken off the poster (deleted); they can be put back. */
  hidden: Partial<Record<LayerId, boolean>>
  /** Photo adjustments, from -1 to 1 (0 leaves it alone). */
  brightness: number; contrast: number
}
export const MAX_INFO = 4
export const TEXTURES: [TextureName, string][] = [['leather', 'Leather'], ['oak-dark', 'Dark oak'], ['oak-light', 'Light oak'], ['metal-night', 'Metal (night)'], ['metal-day', 'Metal (day)'], ['ceramic', 'Ceramic'], ['paper', 'Paper']]
/** w, h, scale, side, top, bottom (the kit's FORMATS). Print is drawn at 300 dpi: 2550 x 3300. */
const FORMATS: Record<Format, [number, number, number, number, number, number]> = { post: [1080, 1350, 1.0, 88, 80, 72], story: [1080, 1920, 1.15, 88, 270, 350], print: [816, 1056, 0.74, 60, 56, 50] }
export const sizeOf = (f: Format) => ({ w: FORMATS[f][0], h: FORMATS[f][1] })

const BLACK = '#121211', IVORY = '#f7f4ed', DKGREEN = '#173d1c', NEON = '#1fbf7f', LTGREEN = '#c4fc9c', MUTED = '#b4b0a3'
const INK = '#141513', ONAIR = '#ee5a24', LCDG = '#70ee86'
const BAR = "'Barlow Semi Condensed', 'Arial Narrow', Arial, sans-serif"
const BRUSH = "'brush-up', 'Barlow Semi Condensed', 'Arial Narrow', Arial, sans-serif"
/** LCD lettering on the poster's screen: DejaVu Sans, as on the studio booth panel (VT323 is retired). */
const VT = "'LcdSans', 'DejaVu Sans', Arial, sans-serif"
const TRAIN = 'Training is required before using the studio equipment. Sign up on Instagram or the Radio App.'
const BASE = '/poster-kit/'
// Poster titles use Brush Up (Adobe Fonts kit uag7bwr, one weight: 500), in the poster maker only. If the kit does not load, Barlow bold stands in.
const BRUSH_KIT = 'https://use.typekit.net/uag7bwr.css'
let brushOk = false
const titleWt = () => (brushOk ? 500 : 700)
export const TEXTURE_FILES: Record<string, string> = { leather: 'leather-black.jpg', 'leather-green': 'leather-green.jpg', 'oak-dark': 'oak-dark.jpg', 'oak-light': 'oak-light.jpg', 'metal-night': 'metal-night.png', 'metal-day': 'metal-day.png', ceramic: 'cface.jpg' }
const LIGHT_TEXTURES = ['oak-light', 'metal-day', 'ceramic', 'paper']

let loaded: Promise<void> | null = null
const imgs = new Map<string, Promise<HTMLImageElement>>()
export function loadAssets(): Promise<void> {
  if (!loaded) loaded = (async () => {
    const f = [400, 500, 600, 700].map(w => new FontFace('Barlow Semi Condensed', `url(${BASE}fonts/barlow-semi-condensed-latin-${w}-normal.woff2)`, { weight: String(w) }))
    f.push(new FontFace('LcdSans', 'url(/booth-es2/fonts/dejavu-sans-latin-400-normal.woff2)'))
    await Promise.all(f.map(x => x.load().then(l => document.fonts.add(l)).catch(() => {})))
    // Brush Up from Adobe Fonts: add the kit's stylesheet once, wait up to 4 seconds for the font, and fall back to Barlow bold if it never arrives.
    try {
      if (!document.querySelector(`link[href="${BRUSH_KIT}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BRUSH_KIT; document.head.appendChild(l) }
      await Promise.race([document.fonts.load('500 40px "brush-up"', 'Abc').then(() => undefined), new Promise<void>(r => setTimeout(r, 4000))])
      brushOk = document.fonts.check('500 40px "brush-up"')
    } catch { brushOk = false }
  })()
  return loaded
}
const img = (name: string) => {
  let p = imgs.get(name)
  if (!p) { p = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = BASE + name }); imgs.set(name, p) }
  return p
}

interface Theme { dark: boolean; mono: boolean; ink: string; muted: string; card: string; cardInk: string; border: string | null; label: string; shadow: string; band: string; bandInk: string; bandShadow: string; kicker: string; logo: string; beaver: string }
/** The texture a type starts with when none is picked; the picker highlights this one. */
export function autoTexture(look: Look, cw: Colorway): TextureName {
  if (cw !== 'dark') return 'paper'
  return ({ sound: 'leather', radio: 'oak-dark', studio: 'metal-night' } as const)[look]
}
/** The text, accent and shadow colors a poster really uses right now, so the pickers can highlight them (no separate "own" button). */
export function effectiveColors(sp: Pick<PosterSpec, 'look' | 'colorway' | 'inkColor' | 'accentColor' | 'shadowColor'>): { ink: string; accent: string; shadow: string } {
  const T = theme(sp.look, sp.colorway)
  const ink = sp.inkColor ?? (sp.look === 'sound' && sp.colorway === 'dark' ? '#ffffff' : T.ink)
  const accent = sp.accentColor ?? T.band
  return { ink, accent, shadow: sp.shadowColor ?? sp.accentColor ?? T.shadow }
}
export function theme(look: Look, cw: Colorway): Theme {
  if (cw === 'dark') return { dark: true, mono: false, ink: look === 'studio' ? '#e3e7ec' : IVORY, muted: look === 'studio' ? '#a7aeb8' : MUTED, card: IVORY, cardInk: INK, border: null, label: DKGREEN, shadow: NEON, band: NEON, bandInk: INK, bandShadow: '#000000', kicker: look === 'studio' ? LCDG : NEON, logo: 'sound-logo.png', beaver: 'beaver-sticker.png' }
  if (cw === 'mono') return { dark: false, mono: true, ink: '#000000', muted: '#333333', card: '#ffffff', cardInk: '#000000', border: '#000000', label: '#000000', shadow: '#000000', band: '#000000', bandInk: '#ffffff', bandShadow: '#777777', kicker: '#000000', logo: 'sound-logo-mono.png', beaver: 'beaver-sticker-mono.png' }
  return { dark: false, mono: false, ink: INK, muted: '#55534c', card: '#ffffff', cardInk: INK, border: INK, label: DKGREEN, shadow: NEON, band: NEON, bandInk: INK, bandShadow: INK, kicker: DKGREEN, logo: 'sound-logo.png', beaver: 'beaver-sticker.png' }
}

// ---------------------------------------------------------------- pictures
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); return 0.299 * r + 0.587 * g + 0.114 * b }
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const DUO: Record<string, [string, string]> = { green: ['#08140b', NEON], 'dark-green': ['#050b06', '#3f8a55'], neon: ['#000000', LTGREEN], onair: ['#1a0805', ONAIR] }

/** A photo cropped to cover w x h, tinted like the kit's tint_image (duotone, blended with the original by strength). */
function tinted(bmp: ImageBitmap, tintIn: Tint, strength: number, mono: boolean, w: number, h: number, adj?: { brightness: number; contrast: number }, view?: PhotoView): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h)
  const x = c.getContext('2d', { willReadFrequently: true })!
  cover(x, bmp, 0, 0, c.width, c.height, view)
  const tint: Tint = mono && tintIn !== 'mono' && tintIn !== 'black' ? 'mono' : tintIn
  const bri = adj?.brightness ?? 0, con = adj?.contrast ?? 0, adjust = bri !== 0 || con !== 0
  if (tint === 'none' && !mono && !adjust) return c
  const d = x.getImageData(0, 0, c.width, c.height), a = d.data, s = Math.max(0, Math.min(1, strength))
  const duo = DUO[tint] ? [hex(DUO[tint][0]), hex(DUO[tint][1])] : tint.startsWith('#') ? [hex(tint).map(v => Math.round(v * 0.1)), hex(tint)] : null
  for (let i = 0; i < a.length; i += 4) {
    const px = adjust ? [a[i], a[i + 1], a[i + 2]].map(v => Math.max(0, Math.min(255, (v - 128) * (1 + con) + 128 + bri * 255))) : [a[i], a[i + 1], a[i + 2]], gr = px[0] * 0.299 + px[1] * 0.587 + px[2] * 0.114
    let t: number[]
    if (duo) { const l = gr / 255; t = [0, 1, 2].map(k => duo[0][k] + (duo[1][k] - duo[0][k]) * l) }
    else if (tint === 'black') t = px.map(v => (gr + (v - gr) * 0.4) * 0.38)
    else if (tint === 'mono') { const v = (gr - 128) * 1.15 + 128; t = [v, v, v] }
    else t = px
    let o = [0, 1, 2].map(k => (tint !== 'none' ? px[k] * (1 - s) + t[k] * s : px[k]))
    if (mono) { const v = o[0] * 0.299 + o[1] * 0.587 + o[2] * 0.114; o = [v, v, v] }
    a[i] = o[0]; a[i + 1] = o[1]; a[i + 2] = o[2]
  }
  x.putImageData(d, 0, 0)
  return c
}
function cover(ctx: CanvasRenderingContext2D, im: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number, view?: PhotoView) {
  const z = Math.min(3, Math.max(1, view?.zoom ?? 1)), s = Math.max(w / im.width, h / im.height) * z, dw = im.width * s, dh = im.height * s
  const px = Math.min(1, Math.max(-1, view?.x ?? 0)), py = Math.min(1, Math.max(-1, view?.y ?? 0))
  // the picture slides within the spare room, so the crop never shows an empty edge
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.drawImage(im, x + (w - dw) / 2 - px * (dw - w) / 2, y + (h - dh) / 2 - py * (dh - h) / 2, dw, dh); ctx.restore()
}
function contain(ctx: CanvasRenderingContext2D, im: HTMLImageElement, x: number, y: number, w: number, h: number, al: 'left' | 'right' = 'left') {
  const s = Math.min(w / im.width, h / im.height), dw = im.width * s, dh = im.height * s
  ctx.drawImage(im, al === 'right' ? x + w - dw : x, y + (h - dh) / 2, dw, dh)
}
function gray(c: HTMLCanvasElement) {
  const x = c.getContext('2d', { willReadFrequently: true })!, d = x.getImageData(0, 0, c.width, c.height), a = d.data
  for (let i = 0; i < a.length; i += 4) { const v = a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114; a[i] = a[i + 1] = a[i + 2] = v }
  x.putImageData(d, 0, 0)
}

// ---------------------------------------------------------------- drawing helpers
type Ctx = CanvasRenderingContext2D
const setSpacing = (ctx: Ctx, px: number) => { if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px}px` }
let FONTS: PosterFonts = defaultFonts('sound')
const famOf = (f: PosterFont) => (f === 'brush-up' ? BRUSH : BAR)
const bodyFam = () => famOf(FONTS.text)
const fnt = (ctx: Ctx, wt: number | string, px: number, fam = bodyFam()) => { ctx.font = `${fam === BRUSH ? titleWt() : wt} ${px}px ${fam}` }
function wrap(ctx: Ctx, text: string, maxW: number): string[] {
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
function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); if (r > 0) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h) }
function tilted(ctx: Ctx, x: number, y: number, w: number, h: number, deg: number, fn: () => void) {
  ctx.save(); if (deg) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate(deg * Math.PI / 180); ctx.translate(-(x + w / 2), -(y + h / 2)) } fn(); ctx.restore()
}

interface Item { h: number; w?: number; off?: number; draw: (x: number, y: number) => void }
const stackItems = (items: Item[], gap: number): Item => ({
  h: items.reduce((a, i, k) => a + i.h + (k ? gap : 0), 0),
  draw: (x, y) => { let yy = y; for (const i of items) { i.draw(x, yy); yy += i.h + gap } },
})

/** Everything needed while drawing one poster. */
interface Cx { ctx: Ctx; sp: PosterSpec; T: Theme; s: number; r: (v: number) => number; al: CanvasTextAlign; w: number /* inner width */; assets: { beaver: HTMLImageElement | null; logo: HTMLImageElement; qr: string | null } }

function boxStyle(c: Cx, x: number, y: number, w: number, h: number, tiltDeg = 0) {
  const { ctx, T, sp, r } = c, look = sp.look
  tilted(ctx, x, y, w, h, tiltDeg, () => {
    ctx.save()
    const rad = look === 'sound' ? 0 : look === 'studio' ? r(12) : r(10)
    if (look === 'sound') { ctx.fillStyle = T.shadow; ctx.fillRect(x + r(12), y + r(12), w, h) }
    else if (look === 'studio' && T.dark) { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = r(14); ctx.shadowOffsetX = r(6); ctx.shadowOffsetY = r(8) }
    else if (look === 'studio' && !T.mono) { ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = r(12); ctx.shadowOffsetX = r(6); ctx.shadowOffsetY = r(8) }
    else if (look === 'radio' && T.dark) { ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = r(16); ctx.shadowOffsetY = r(8) }
    if (look === 'studio' && T.dark) { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#4a4e55'); g.addColorStop(1, '#3a3d43'); ctx.fillStyle = g }
    else if (look === 'studio' && !T.mono) { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#eef0f2'); g.addColorStop(1, '#cfd3d8'); ctx.fillStyle = g }
    else if (look === 'studio') ctx.fillStyle = '#ffffff'
    else ctx.fillStyle = look === 'radio' && T.dark ? IVORY : T.card
    rrect(ctx, x, y, w, h, rad); ctx.fill(); ctx.restore()
    if (look === 'studio' && T.dark) { ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = Math.max(1, r(2)); ctx.beginPath(); ctx.moveTo(x + rad, y + 1); ctx.lineTo(x + w - rad, y + 1); ctx.stroke() }
    else if (look === 'studio' && !T.mono) { ctx.strokeStyle = '#a6abb2'; ctx.lineWidth = Math.max(1, r(2)); rrect(ctx, x, y, w, h, rad); ctx.stroke() }
    else if (T.border) { ctx.strokeStyle = T.border; ctx.lineWidth = Math.max(3, r(4)); rrect(ctx, x, y, w, h, rad); ctx.stroke() }
  })
}
const boxInk = (c: Cx) => (c.sp.look === 'studio' && c.T.dark ? '#e3e7ec' : c.sp.look === 'studio' && !c.T.mono ? INK : c.T.cardInk)
const labelInk = (c: Cx) => (c.sp.look === 'studio' && c.T.dark ? LCDG : c.sp.look === 'studio' && !c.T.mono ? DKGREEN : c.T.label)

// ---------------------------------------------------------------- items
function textItem(c: Cx, text: string, px: number, wt: number, color: string, lh: number, upper = false, spacing = 0, font: PosterFont = FONTS.text): Item {
  const { ctx } = c, fam = famOf(font)
  fnt(ctx, wt, px, fam); setSpacing(ctx, spacing)
  const lines = wrap(ctx, upper ? text.toUpperCase() : text, c.w - spacing), step = px * lh
  setSpacing(ctx, 0)
  return { h: lines.length * step, draw: (x, y) => {
    fnt(ctx, wt, px, fam); setSpacing(ctx, spacing); ctx.fillStyle = color; ctx.textAlign = c.al; ctx.textBaseline = 'top'
    const tx = c.al === 'center' ? x + c.w / 2 : x
    lines.forEach((l, i) => ctx.fillText(l, tx, y + i * step + (step - px) / 2)); setSpacing(ctx, 0)
  } }
}

function titleItem(c: Cx, maxPx: number, cap: number | null, maxWFactor = 1): { item: Item; fit: number } {
  const { ctx, sp, T, r } = c, sound = sp.look === 'sound'
  const lines = (FONTS.title === 'brush-up' && sound && brushOk ? sp.title.toLowerCase() : sp.title).split('\n')
  const beaverPad = sp.beaver && !sp.hidden?.beaver && sp.look !== 'sound' ? r(96) : 0
  const fam = famOf(FONTS.title), wt = fam === BRUSH ? titleWt() : 700
  fnt(ctx, wt, 100, fam)
  const widest = Math.max(...lines.map(l => ctx.measureText(l || ' ').width), 1)
  const avail = (c.w - beaverPad) * (sound ? 0.94 : 0.99) * maxWFactor
  const fit = Math.min(maxPx, Math.floor(100 * avail / widest / 2) * 2)
  const size = Math.max(24, cap === null ? fit : Math.min(fit, cap)), lh = size * (sound ? 0.95 : 1.0), top = sound ? r(10) : 0
  return { fit, item: { h: lines.length * lh + top, draw: (x, y) => {
    const tx = c.al === 'center' ? x + beaverPad + (c.w - beaverPad) / 2 : x + beaverPad
    fnt(ctx, wt, size, fam); ctx.textAlign = c.al === 'center' ? 'center' : 'left'; ctx.textBaseline = 'top'
    lines.forEach((l, i) => {
      const ty = y + top + i * lh
      if (sound) {
        const o = Math.max(3, size * 0.03), d = size * 0.055
        ctx.lineJoin = 'round'; ctx.strokeStyle = '#000'; ctx.lineWidth = o * 2
        ctx.fillStyle = T.shadow; ctx.strokeText(l, tx + d, ty + d); ctx.fillText(l, tx + d, ty + d)
        ctx.strokeText(l, tx, ty); ctx.fillStyle = sp.inkColor ?? '#ffffff'; ctx.fillText(l, tx, ty)
      } else { ctx.fillStyle = sp.inkColor ?? (sp.look === 'radio' && sp.colorway === 'dark' ? IVORY : T.ink); ctx.fillText(l, tx, ty) }
    })
  } } }
}

function infoItem(c: Cx, items: InfoBox[]): Item | null {
  const { ctx, r } = c
  const list = items.filter(i => i.label.trim() || i.value.trim()).slice(0, MAX_INFO)
  if (!list.length) return null
  const rows: InfoBox[][] = []; let row: InfoBox[] = []
  for (const it of list) {
    if (it.value.length > 18) { if (row.length) { rows.push(row); row = [] } rows.push([it]) } else { row.push(it); if (row.length === 2) { rows.push(row); row = [] } }
  }
  if (row.length) rows.push(row)
  const gap = r(22), pad = r(24), pv = r(18)
  const laid = rows.map(rw => {
    const cw = (c.w - gap * (rw.length - 1)) / rw.length
    fnt(ctx, 700, r(42))
    const cells = rw.map(it => ({ it, vl: wrap(ctx, it.value, cw - 2 * pad) }))
    const h = pv * 2 + r(26) * 1.2 + r(4) + Math.max(...cells.map(k => k.vl.length)) * r(42) * 1.1
    return { cells, cw, h }
  })
  return { h: laid.reduce((a, l, i) => a + l.h + (i ? gap : 0), 0), draw: (x, y) => {
    let yy = y
    for (const l of laid) {
      l.cells.forEach((k, i) => {
        const bx = x + i * (l.cw + gap)
        boxStyle(c, bx, yy, l.cw, l.h)
        ctx.textAlign = 'left'; ctx.textBaseline = 'top'
        fnt(ctx, 700, r(26)); setSpacing(ctx, r(2)); ctx.fillStyle = labelInk(c); ctx.fillText(k.it.label.toUpperCase(), bx + pad, yy + pv); setSpacing(ctx, 0)
        fnt(ctx, 700, r(42)); ctx.fillStyle = boxInk(c)
        k.vl.forEach((v, j) => ctx.fillText(v, bx + pad, yy + pv + r(26) * 1.2 + r(4) + j * r(42) * 1.1))
      })
      yy += l.h + gap
    }
  } }
}

function listItem(c: Cx, items: string[]): Item | null {
  const { ctx, r, sp } = c
  const list = items.map(i => i.trim()).filter(Boolean).slice(0, 6)
  if (!list.length) return null
  const gap = r(30), cw = (c.w - gap) / 2, pad = r(24), rots = [-1.5, 1.2, 1, -1.2, 0.8, -0.8]
  fnt(ctx, 700, r(42))
  const cells = list.map(t => wrap(ctx, t, cw - 2 * pad))
  const rowsH: number[] = []
  for (let i = 0; i < cells.length; i += 2) rowsH.push(Math.max(...cells.slice(i, i + 2).map(l => l.length)) * r(42) * 1.1 + 2 * pad)
  return { h: rowsH.reduce((a, h, i) => a + h + (i ? gap : 0), 0), draw: (x, y) => {
    cells.forEach((lines, i) => {
      const ry = y + rowsH.slice(0, Math.floor(i / 2)).reduce((a, h) => a + h + gap, 0), bx = x + (i % 2) * (cw + gap), bh = rowsH[Math.floor(i / 2)]
      boxStyle(c, bx, ry, cw, bh, sp.tilt && sp.look === 'sound' ? rots[i % 6] : 0)
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; fnt(ctx, 700, r(42)); ctx.fillStyle = boxInk(c)
      lines.forEach((l, j) => ctx.fillText(l, bx + pad, ry + pad + j * r(42) * 1.1))
    })
  } }
}

function stepsItem(c: Cx, items: { title: string; text: string }[]): Item | null {
  const { ctx, r, T, sp } = c
  const list = items.filter(i => i.title.trim()).slice(0, 4)
  if (!list.length) return null
  const gap = r(26), cw = (c.w - gap * (list.length - 1)) / list.length, pad = r(10)
  const cols = list.map(it => {
    fnt(ctx, 700, r(36)); const tl = wrap(ctx, it.title, cw - 2 * pad)
    fnt(ctx, 400, r(30)); const xl = it.text ? wrap(ctx, it.text, cw) : []
    return { it, tl, xl, bh: tl.length * r(36) * 1.1 + 2 * r(16) }
  })
  const h = Math.max(...cols.map(k => r(28) * 1.2 + r(12) + k.bh + (k.xl.length ? r(12) + k.xl.length * r(30) * 1.25 : 0)))
  return { h, draw: (x, y) => {
    cols.forEach((k, i) => {
      const bx = x + i * (cw + gap), live = i === list.length - 1 && sp.look === 'studio', by = y + r(28) * 1.2 + r(12)
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'
      fnt(ctx, 700, r(28)); ctx.fillStyle = sp.look === 'studio' && T.dark ? '#e3e7ec' : T.ink; ctx.fillText(String(i + 1).padStart(2, '0'), bx, y)
      let ink = boxInk(c)
      if (live) {
        ctx.save()
        if (!T.mono) { const g = ctx.createLinearGradient(0, by, 0, by + k.bh); g.addColorStop(0, '#f66242'); g.addColorStop(1, '#d4381f'); ctx.fillStyle = g; ctx.shadowColor = 'rgba(232,70,43,0.45)'; ctx.shadowBlur = r(18) } else ctx.fillStyle = '#000000'
        rrect(ctx, bx, by, cw, k.bh, r(12)); ctx.fill(); ctx.restore(); ink = T.mono ? '#ffffff' : '#2b0c05'
      } else boxStyle(c, bx, by, cw, k.bh)
      fnt(ctx, 700, r(36)); ctx.fillStyle = ink; ctx.textAlign = 'center'
      k.tl.forEach((l, j) => ctx.fillText(l, bx + cw / 2, by + r(16) + j * r(36) * 1.1))
      ctx.textAlign = 'left'; fnt(ctx, 400, r(30)); ctx.fillStyle = T.dark ? T.muted : T.ink
      k.xl.forEach((l, j) => ctx.fillText(l, bx, by + k.bh + r(12) + j * r(30) * 1.25))
    })
  } }
}

function rolesItem(c: Cx, items: { name: string; text: string }[]): Item | null {
  const { ctx, r, T, sp } = c
  const list = items.filter(i => i.name.trim() || i.text.trim()).slice(0, 4)
  if (!list.length) return null
  const px = r(28), pv = r(32), inner = c.w - 2 * pv, g = r(18)
  const rows = list.map(it => {
    fnt(ctx, 700, r(44)); const nw = ctx.measureText(it.name).width
    fnt(ctx, 400, r(32)); const tl = wrap(ctx, it.text, Math.max(40, inner - nw - g))
    return { it, nw, tl, h: Math.max(r(44) * 1.1, tl.length * r(32) * 1.2) + 2 * r(12) }
  })
  const h = rows.reduce((a, k) => a + k.h, 0) + 2 * px
  return { h, draw: (x, y) => {
    boxStyle(c, x, y, c.w, h, sp.tilt && sp.look === 'sound' ? -1 : 0)
    let yy = y + px
    rows.forEach((k, i) => {
      if (i) { ctx.fillStyle = T.dark ? '#cfc9b8' : '#999999'; ctx.fillRect(x + pv, yy, inner, Math.max(1, r(2))) }
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = boxInk(c)
      fnt(ctx, 700, r(44)); ctx.fillText(k.it.name, x + pv, yy + r(12))
      fnt(ctx, 400, r(32)); k.tl.forEach((l, j) => ctx.fillText(l, x + pv + k.nw + g, yy + r(12) + (r(44) - r(32)) * 0.6 + j * r(32) * 1.2))
      yy += k.h
    })
  } }
}

function ctaItem(c: Cx): Item | null {
  const { ctx, sp, T, r } = c
  if (!sp.cta.text.trim()) return null
  const band = sp.look === 'studio' && !T.mono ? (T.dark ? LCDG : NEON) : T.band, ink = sp.look === 'studio' && !T.mono ? INK : T.bandInk
  const h = r(22) * 2 + r(50) * 1.05 + (sp.cta.sub ? r(4) + r(30) * 1.2 : 0)
  return { h, draw: (x, y) => tilted(ctx, x, y, c.w, h, sp.tilt ? -1 : 0, () => {
    ctx.fillStyle = T.bandShadow; rrect(ctx, x + r(10), y + r(10), c.w, h, sp.look === 'sound' ? 0 : r(12)); ctx.fill()
    ctx.fillStyle = band; rrect(ctx, x, y, c.w, h, sp.look === 'sound' ? 0 : r(12)); ctx.fill()
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = ink
    fnt(ctx, 700, r(50)); ctx.fillText(sp.cta.text.toUpperCase(), x + r(30), y + r(22))
    if (sp.cta.sub) { fnt(ctx, 600, r(30)); ctx.fillText(sp.cta.sub, x + r(30), y + r(22) + r(50) * 1.05 + r(4)) }
  }) }
}

function cardItem(c: Cx, card: HTMLCanvasElement, k = 1): Item {
  const { ctx, sp, T, r } = c, frame = sp.cardFrame ?? 'white', bare = frame === 'none'
  const pad = bare ? 0 : r(14), iw = r(620) * k, ih = r(400) * k, w = iw + 2 * pad, h = ih + 2 * pad + (frame === 'polaroid' ? r(64) : 0)
  return { h: h + r(20), w, off: (c.w - w) / 2, draw: (x, y) => {
    const bx = x + (c.w - w) / 2, by = y + r(10)
    tilted(ctx, bx, by, w, h, sp.tilt ? 2 : 0, () => {
      ctx.save(); ctx.fillStyle = sp.look === 'sound' ? T.shadow : 'rgba(0,0,0,0.35)'; ctx.fillRect(bx + r(10), by + r(10), w, h); ctx.restore()
      if (!bare) { ctx.fillStyle = frame === 'black' ? INK : '#ffffff'; ctx.fillRect(bx, by, w, h) }
      if (!bare && !T.dark && frame !== 'black') { ctx.strokeStyle = '#000000'; ctx.lineWidth = Math.max(2, r(3)); ctx.strokeRect(bx, by, w, h) }
      ctx.drawImage(card, bx + pad, by + pad, iw, ih)
      if (frame === 'white' && sp.look === 'sound' && T.dark) { ctx.save(); ctx.translate(bx + w / 2, by); ctx.rotate(-3 * Math.PI / 180); ctx.fillStyle = 'rgba(247,244,237,0.6)'; ctx.fillRect(-r(70), -r(18), r(140), r(36)); ctx.restore() }
    })
  } }
}

/** The On Air sticker (Studio look): a small tilted LCD window like the studio PC's On Air sign, drawn over the poster. It takes no room in the layout and can be dragged. */
function lcdItem(c: Cx): Item {
  const { ctx, sp, T, r } = c, L = sp.lcd, mono = T.mono
  const lit = mono ? '#ffffff' : L.bigLive ? ONAIR : LCDG, small = L.topRight.trim(), word = L.big.trim() || 'On air'
  const w = r(340), h = small ? r(118) : r(88), pad = r(26)
  return { h, w, draw: (x, y) => tilted(ctx, x, y, w, h, sp.tilt ? 3 : 0, () => {
    ctx.save()
    if (!mono) { ctx.fillStyle = T.dark ? '#3a3d42' : '#b9bdc3'; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = r(18); ctx.shadowOffsetX = r(6); ctx.shadowOffsetY = r(10) }
    else ctx.fillStyle = '#ffffff'
    rrect(ctx, x - r(8), y - r(8), w + r(16), h + r(16), r(18)); ctx.fill(); ctx.restore()
    if (mono) { ctx.strokeStyle = '#000000'; ctx.lineWidth = Math.max(2, r(3)); rrect(ctx, x - r(8), y - r(8), w + r(16), h + r(16), r(18)); ctx.stroke() }
    ctx.fillStyle = mono ? '#000000' : '#07100b'; rrect(ctx, x, y, w, h, r(12)); ctx.fill()
    if (!mono) {
      ctx.save(); rrect(ctx, x, y, w, h, r(12)); ctx.clip(); ctx.fillStyle = 'rgba(0,0,0,0.25)'
      const st = Math.max(2, r(4)); for (let gy = y; gy < y + h; gy += st) ctx.fillRect(x, gy, w, 1); for (let gx = x; gx < x + w; gx += st) ctx.fillRect(gx, y, 1, h)
      const g = ctx.createLinearGradient(0, y, 0, y + h * 0.5); g.addColorStop(0, 'rgba(255,255,255,0.09)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h * 0.5); ctx.restore()
    }
    const put = (t: string, px: number, ax: number, ay: number, a: number) => {
      ctx.save(); ctx.globalAlpha = a; if (!mono) { ctx.shadowColor = lit; ctx.shadowBlur = r(12) } fnt(ctx, 400, Math.round(px * 0.68), VT); ctx.fillStyle = lit; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(t, ax, ay); ctx.restore()
    }
    const bigPx = small ? r(74) : r(66), top = y + (small ? r(8) : (h - bigPx * 0.8) / 2 - r(6))
    ctx.save(); if (!mono) { ctx.shadowColor = lit; ctx.shadowBlur = r(14) } ctx.fillStyle = lit
    ctx.beginPath(); ctx.arc(x + pad, top + bigPx * 0.42, r(11), 0, Math.PI * 2); ctx.fill(); ctx.restore()
    put(word, bigPx, x + pad + r(28), top, 1)
    if (small) put(small, r(36), x + pad, y + h - r(46), 0.8)
  }) }
}

const eqHeight = (c: Cx) => 2 * c.r(12) + 9 * c.r(7) + 8 * Math.max(1, c.r(3))
function eqDraw(c: Cx, x: number, y: number, w: number) {
  const { ctx, T, r } = c, n = 24, on = T.mono ? '#ffffff' : LCDG, off = T.mono ? '#3a3a3a' : '#16261a'
  const padX = r(14), padY = r(12), cellH = r(7), cg = Math.max(1, r(3)), colGap = r(5), h = eqHeight(c)
  ctx.save(); ctx.fillStyle = '#050a06'; rrect(ctx, x, y, w, h, r(10)); ctx.fill(); ctx.restore()
  const cw = (w - 2 * padX - colGap * (n - 1)) / n
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  for (let i = 0; i < n; i++) {
    const lv = Math.max(2, Math.min(9, Math.floor(5 + 3.5 * Math.sin(i * 0.7) + Math.floor(rnd() * 4) - 1)))
    for (let k = 0; k < 9; k++) {
      const lit = k < lv, cy = y + h - padY - (k + 1) * cellH - k * cg
      ctx.save(); ctx.fillStyle = lit ? (k === 8 && !T.mono ? ONAIR : on) : off
      if (lit && !T.mono) { ctx.shadowColor = on; ctx.shadowBlur = r(6) }
      rrect(ctx, x + padX + i * (cw + colGap), cy, cw, cellH, Math.max(1, r(2))); ctx.fill(); ctx.restore()
    }
  }
}

function drawQr(c: Cx, url: string, x: number, y: number, size: number) {
  const q = qrcode(0, 'M'); q.addData(url); q.make()
  const n = q.getModuleCount(), border = 2, m = size / (n + border * 2)
  c.ctx.fillStyle = '#ffffff'; c.ctx.fillRect(x, y, size, size)
  c.ctx.fillStyle = c.T.mono ? '#000000' : INK
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) c.ctx.fillRect(x + (j + border) * m, y + (i + border) * m, m + 0.5, m + 0.5)
}

/** The lineup footer: the date, time and place, and web address in white (dark on the setlist), with the logo at the right. On print the standard footer (QR, caption, logo) sits under them. */
function lineupFooter(c: Cx, lu: LineupSpec): Item {
  const { ctx, sp, r } = c, ls = Math.min(c.s, 1), print = sp.format === 'print', base = footer(c)
  const lines = [lu.details.date, lu.details.timePlace, lu.details.url].filter(Boolean), fs = r(38), lh = fs * 1.25, textH = lines.length * lh
  const ink = lu.style === 'setlist' ? INK : '#ffffff'
  const drawText = (x: number, y: number) => { ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = ink; setSpacing(ctx, 0); fnt(ctx, 600, fs, BAR); lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh)) }
  if (print) return { h: textH + r(14) + base.h, draw: (x, y) => { drawText(x, y); base.draw(x, y + textH + r(14)) } }
  const logoH = Math.round(152 * ls), h = Math.max(Math.round(logoH * (1 + 2 * LOGO_CLEAR_SPACE)), textH)
  return { h, draw: (x, y) => { drawText(x, y + (h - textH) / 2); contain(ctx, c.assets.logo, x + c.w - Math.round(280 * ls), y + (h - logoH) / 2, Math.round(280 * ls), logoH, 'right') } }
}
/** The footer: on print a QR code and where it goes; on posts "Link in bio"; the logo on the right (Radio and Studio add the words Babson Radio). The footer is never optional: see lib/posterRules.ts. */
function footer(c: Cx): Item {
  const { ctx, sp, T, r, assets } = c, radio = sp.look !== 'sound', ls = Math.min(c.s, 1)
  const ink = sp.look === 'radio' && T.dark ? IVORY : T.ink
  const lw = Math.round((radio ? 210 : 280) * ls), lh = Math.round((radio ? 114 : 152) * ls)
  const print = sp.format === 'print', qrBox = r(150) + 2 * r(12) + 2 * Math.max(2, r(3))
  const textH = r(44) * 1.2 + r(4) + r(30) * 1.2
  const h = Math.max(Math.round(lh * (1 + 2 * LOGO_CLEAR_SPACE)), print ? qrBox + r(14) : textH) // the logo keeps a quarter of its height clear above and below
  return { h, draw: (x, y) => {
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'
    if (print && assets.qr) {
      const label = sp.qrLabel || 'Scan to listen', bw = qrBox, by = y + (h - bw) / 2
      tilted(ctx, x, by, bw, bw, sp.tilt ? -6 : 0, () => {
        ctx.fillStyle = T.dark ? 'rgba(0,0,0,0.6)' : T.mono ? '#000000' : sp.look === 'studio' ? ONAIR : NEON; ctx.fillRect(x + r(8), by + r(8), bw, bw)
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x, by, bw, bw)
        ctx.strokeStyle = T.dark ? '#ffffff' : '#000000'; ctx.lineWidth = Math.max(2, r(3)); ctx.strokeRect(x, by, bw, bw)
        drawQr(c, assets.qr!, x + r(12) + Math.max(2, r(3)), by + r(12) + Math.max(2, r(3)), r(150))
      })
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'
      fnt(ctx, 700, r(34)); ctx.fillStyle = ink; ctx.fillText(label, x + bw + r(22), by + r(10))
      fnt(ctx, 400, r(28)); ctx.fillStyle = T.muted; ctx.fillText('visit babsonradio.com', x + bw + r(22), by + r(10) + r(34) * 1.25); ctx.fillText('for more', x + bw + r(22), by + r(10) + r(34) * 1.25 + r(28) * 1.25)
    } else if (!print) {
      const ty = y + (h - textH) / 2
      fnt(ctx, 700, r(44)); ctx.fillStyle = ink; ctx.fillText('Link in bio', x, ty)
      fnt(ctx, 400, r(30)); ctx.fillStyle = T.muted; ctx.fillText('learn more at babsonradio.com', x, ty + r(44) * 1.2 + r(4))
    }
    const right = x + c.w
    if (radio) {
      fnt(ctx, 700, r(38)); const tw = Math.max(ctx.measureText('Babson').width, ctx.measureText('Radio').width)
      contain(ctx, assets.logo, right - tw - r(14) - lw, y + (h - lh) / 2, lw, lh, 'right')
      ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('Babson', right - tw, y + h / 2 - r(18)); ctx.fillText('Radio', right - tw, y + h / 2 + r(18)); ctx.textBaseline = 'top'
    } else contain(ctx, assets.logo, right - lw, y + (h - lh) / 2, lw, lh, 'right')
  } }
}

// ---------------------------------------------------------------- the poster
export async function renderPoster(canvas: HTMLCanvasElement, spIn: PosterSpec): Promise<{ warnings: string[]; hits: Hit[]; w: number; h: number }> {
  await loadAssets()
  FONTS = spIn.fonts ?? defaultFonts(spIn.look)
  const LU = spIn.layout === 'lineup' ? normalizeLineup(spIn.lineup ?? defaultLineup()) : null
  const LC = LU ? lineupColors(LU.tint) : null
  // The lineup layouts are Sound posters: dark wood (or a photo), or white paper for the setlist. The beaver is Radio and Studio only.
  const sp: PosterSpec = LU ? { ...spIn, look: 'sound', colorway: LU.style === 'setlist' ? 'white' : 'dark', beaver: false, lineup: LU } : spIn.look === 'sound' && spIn.beaver ? { ...spIn, beaver: false } : spIn
  const [W, H, s, side, top, bot] = FORMATS[sp.format], k = sp.format === 'print' ? 2550 / W : 1
  canvas.width = Math.round(W * k); canvas.height = Math.round(H * k)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(k, 0, 0, k, 0, 0)
  const T = theme(sp.look, sp.colorway), warnings: string[] = [], hits: Hit[] = []
  if (sp.inkColor) { T.ink = sp.inkColor; T.kicker = sp.inkColor }
  if (sp.accentColor) { T.bandInk = lum(sp.accentColor) > 0.45 ? INK : IVORY; T.band = sp.accentColor; T.label = sp.accentColor; if (!sp.inkColor) T.kicker = sp.accentColor }
  if (sp.shadowColor ?? sp.accentColor) T.shadow = (sp.shadowColor ?? sp.accentColor) as string
  const r = (v: number) => Math.round(v * s)
  if (sp.title.replace(/\n/g, ' ').split(/\s+/).filter(Boolean).length > 5) warnings.push('The title is more than 5 words. The hook should read in under 2 seconds: aim for 4 words or fewer.')
  if (sp.body.length > 160) warnings.push('The body text is long for a poster (over 160 characters). Cut it, or put the detail in the caption.')
  if (LU) warnings.push(...lineupProblems(LU))
  if (sp.layout === 'corners' && !sp.photo) warnings.push('The corners layout is made for a photo background; on a texture it looks plain.')
  if (logoSize(sp) === 'warn') warnings.push('The logo is small (under 40 px tall). Make the footer bigger so it stays readable.')
  if (sp.format !== 'print' && sp.qrUrl) warnings.push('QR codes never go on Instagram posts or stories, so the QR link is ignored.')

  // background
  ctx.fillStyle = T.dark ? BLACK : '#ffffff'; ctx.fillRect(0, 0, W, H)
  if (LU && LC && LU.style !== 'setlist') {
    // wood (or the photo for the photo strip), tinted, then a dark scrim so white text reads; no warm wood on Sound posters
    if (sp.photo && LU.style === 'photo-strip') ctx.drawImage(tinted(sp.photo, LC.photoTint, 0.9, LU.tint === 'mono', W * k, H * k, { brightness: sp.brightness ?? 0, contrast: sp.contrast ?? 0 }, sp.photoView), 0, 0, W, H)
    else {
      const t = await img(TEXTURE_FILES['oak-dark']), cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k)
      cover(cv.getContext('2d')!, t, 0, 0, cv.width, cv.height); gray(cv); ctx.drawImage(cv, 0, 0, W, H)
      if (LC.tintOverlay) { ctx.save(); ctx.globalCompositeOperation = 'color'; ctx.fillStyle = LC.tintOverlay; ctx.fillRect(0, 0, W, H); ctx.restore() }
    }
    ctx.fillStyle = LU.tint === 'mono' ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.42)'; ctx.fillRect(0, 0, W, H)
  } else if (LU) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H) }
  else if (sp.photo) {
    ctx.drawImage(tinted(sp.photo, sp.tint, sp.strength, T.mono, W * k, H * k, { brightness: sp.brightness ?? 0, contrast: sp.contrast ?? 0 }, sp.photoView), 0, 0, W, H)
    if (T.dark) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(0.4, 'rgba(0,0,0,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H) }
    else { ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.fillRect(0, 0, W, H) }
  } else {
    let name: string = sp.texture
    if (name === 'auto') name = autoTexture(sp.look, sp.colorway)
    if (name !== 'paper') {
      const t = await img(TEXTURE_FILES[name])
      if (T.mono) { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); cover(c.getContext('2d')!, t, 0, 0, c.width, c.height); gray(c); ctx.drawImage(c, 0, 0, W, H) }
      else { ctx.imageSmoothingEnabled = !name.startsWith('metal'); cover(ctx, t, 0, 0, W, H); ctx.imageSmoothingEnabled = true }
      if (name === 'leather' && sp.look === 'sound') { ctx.fillStyle = 'rgba(8,8,8,0.62)'; ctx.fillRect(0, 0, W, H) }
    } else { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H) }
    if (LIGHT_TEXTURES.includes(name) && T.dark) { T.ink = INK; T.muted = '#3d3b35'; if (sp.look === 'studio') T.kicker = DKGREEN }
    if (sp.inkColor) { T.ink = sp.inkColor; T.kicker = sp.inkColor }
  }

  // the content box (Radio sits on an inset panel over the wood)
  let bx = 0, by = 0, bw = W, bh = H, padL = side, padR = side, padT = top, padB = bot
  if (sp.look === 'radio') {
    const pad = r(36), sf = sp.format === 'story'
    bx = pad; by = pad + (sf ? top - 80 : 0); bw = W - 2 * pad; bh = H - by - (pad + (sf ? bot - 72 : 0))
    padL = padR = side - pad; padT = r(56); padB = r(40)
    if (T.dark) {
      ctx.save(); ctx.shadowColor = 'rgba(20,10,0,0.7)'; ctx.shadowBlur = r(36); ctx.shadowOffsetY = r(18); ctx.fillStyle = '#000'; rrect(ctx, bx, by, bw, bh, r(28)); ctx.fill(); ctx.restore()
      ctx.save(); rrect(ctx, bx, by, bw, bh, r(28)); ctx.clip()
      if (sp.photo) { ctx.fillStyle = 'rgba(10,10,9,0.72)'; ctx.fillRect(bx, by, bw, bh) } else cover(ctx, await img('leather-black.jpg'), bx, by, bw, bh)
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = Math.max(2, r(3)) * 2; rrect(ctx, bx, by, bw, bh, r(28)); ctx.stroke(); ctx.restore()
    } else { ctx.strokeStyle = T.mono ? '#000000' : DKGREEN; ctx.lineWidth = Math.max(3, r(5)); rrect(ctx, bx, by, bw, bh, r(28)); ctx.stroke() }
  }
  const ix = bx + padL, iw = bw - padL - padR
  const url = qrTarget(sp)
  const [logo, beaver] = await Promise.all([img(T.logo), sp.beaver ? img(T.beaver) : Promise.resolve(null)])
  const cardImg = sp.card ? tinted(sp.card, sp.cardTint, sp.cardStrength, T.mono, 1240, 800, { brightness: sp.cardBrightness ?? 0, contrast: sp.cardContrast ?? 0 }, sp.cardView) : null
  const c: Cx = { ctx, sp, T, s, r, al: sp.layout === 'centered' ? 'center' : 'left', w: iw, assets: { beaver, logo, qr: sp.format === 'print' ? url : null } }

  /** Wraps one thing on the poster so it can be moved and resized by the editor, and records where it is drawn. */
  const lay = (id: LayerId, it: Item | null): Item | null => !it || sp.hidden?.[id] ? null : ({ h: it.h, w: it.w, off: it.off, draw: (x, y) => {
    const m = sp.moves[id], sc = m?.scale ?? 1, dx = (m?.dx ?? 0) * W, dy = (m?.dy ?? 0) * H
    // a centered item (it.off set) grows and shrinks about its own middle; the rest about their top left
    const px = it.off === undefined ? x : x + it.off + (it.w ?? 0) / 2
    ctx.save(); ctx.translate(dx, dy); ctx.translate(px, y); ctx.scale(sc, sc); ctx.translate(-px, -y)
    it.draw(x, y); ctx.restore()
    hits.push(it.off === undefined ? { id, x: x + dx, y: y + dy, w: (it.w ?? c.w) * sc, h: it.h * sc } : { id, x: px - (it.w ?? 0) / 2 * sc + dx, y: y + dy, w: (it.w ?? 0) * sc, h: it.h * sc, centered: true })
  } })
  const foot = lay('footer', LU ? lineupFooter(c, LU) : footer(c)), gap = r(26)
  const eqItem = sp.look === 'radio' && sp.eq ? lay('eq', { h: eqHeight(c), draw: (x, y) => eqDraw(c, x, y, iw) }) : null
  const stackH = bh - padT - padB - ((foot ? foot.h : 0) + gap + (eqItem ? eqHeight(c) + gap : 0)) - r(16)
  const stackY = by + padT

  if (LU && LC) {
    const deps = { ctx, r, brush: (px: number) => `${titleWt()} ${px}px ${famOf(FONTS.title)}`, bar: (wt: number, px: number) => `${wt} ${px}px ${BAR}`, spacing: (px: number) => setSpacing(ctx, px), tint: LC }
    drawLineup(deps, LU, sp.kicker, sp.title.replace(/\n/g, ' '), { x: ix, y: stackY, w: iw, h: stackH })
  } else if (sp.layout === 'corners') {
    const col = T.mono ? '#ffffff' : T.dark ? NEON : DKGREEN, maxpx = r(sp.format === 'story' ? 250 : 270)
    const tl = sp.title.split('\n').map(l => l.toUpperCase())
    ctx.font = `700 100px ${BAR}`
    const fit = Math.min(maxpx, Math.floor(100 * (iw * 0.5) / Math.max(...tl.map(l => ctx.measureText(l).width), 1)))
    fnt(ctx, 700, fit); ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; setSpacing(ctx, -fit * 0.02)
    tl.forEach((l, i) => ctx.fillText(l, ix, stackY + i * fit * 0.8)); setSpacing(ctx, 0)
    if (sp.subtitle) { fnt(ctx, 500, Math.max(30, r(32))); ctx.fillText(sp.subtitle.toUpperCase(), ix, stackY + tl.length * fit * 0.8 + r(26)) }
    // Date and time: one line each (never wrapped), one shared size set by the longer line so it fits the right-hand half beside the title
    const rl = [sp.corners.date, sp.corners.time].filter(Boolean).map(t2 => t2.replace(/\n/g, ' ').toUpperCase())
    let big = r(104)
    if (rl.length) {
      ctx.font = `700 100px ${bodyFam()}`
      const widest = Math.max(...rl.map(l => ctx.measureText(l).width), 1)
      big = Math.min(big, Math.floor(100 * (iw * 0.5) / widest))
    }
    let ry = stackY + r(8)
    for (const l of rl) { fnt(ctx, 700, big); setSpacing(ctx, -big * 0.02); ctx.fillStyle = col; ctx.textAlign = 'right'; ctx.fillText(l, ix + iw, ry); ry += big * 0.9 + r(14) }
    setSpacing(ctx, 0); ctx.textBaseline = 'alphabetic'; fnt(ctx, 500, Math.max(30, r(38))); ctx.fillStyle = col
    ctx.textAlign = 'left'; ctx.fillText(sp.corners.bottomLeft.toUpperCase(), ix, stackY + stackH); ctx.textAlign = 'right'; ctx.fillText(sp.corners.bottomRight.toUpperCase(), ix + iw, stackY + stackH)
  } else {
    const lcd = sp.look === 'studio' && sp.lcd.on ? lay('lcd', lcdItem(c)) : null
    const maxpx = Math.round({ sound: 250, radio: 150, studio: 124 }[sp.look] * (sp.format === 'story' ? 1.15 : sp.format === 'print' ? 0.74 : 1))
    const build = (cap: number | null, ck = 1) => {
      const t = titleItem(c, maxpx, cap)
      const head: Item[] = []
      const add = (list: Item[], it: Item | null) => { if (it) list.push(it) }
      if (sp.kicker) add(head, lay('kicker', textItem(c, sp.kicker, r(32), 700, T.kicker, 1.2, true, r(3), FONTS.subtitle)))
      add(head, lay('title', t.item))
      if (sp.subtitle) add(head, lay('subtitle', textItem(c, sp.subtitle, r(46), 600, T.ink, 1.15, false, 0, FONTS.subtitle)))
      if (sp.body) add(head, lay('body', textItem(c, sp.body, r(34), 400, T.dark ? T.muted : T.ink, 1.35)))
      const mid: Item[] = []
      if (cardImg) add(mid, lay('card', cardItem(c, cardImg, ck)))
      const b = sp.block
      const blk = b.type === 'info' ? infoItem(c, b.info) : b.type === 'list' ? listItem(c, b.list) : b.type === 'steps' ? stepsItem(c, b.steps) : b.type === 'roles' ? rolesItem(c, b.roles) : null
      add(mid, lay('block', blk))
      add(mid, lay('cta', ctaItem(c)))
      if (sp.trainingLine) add(mid, lay('training', textItem(c, TRAIN, r(30), 400, T.dark ? T.muted : T.ink, 1.3)))
      const headBox = stackItems(head, r(20)), midBox = mid.length ? stackItems(mid, r(30)) : null
      const fixed = headBox.h + (midBox ? gap + midBox.h : 0)
      return { fixed, fit: t.fit, headBox, midBox }
    }
    // when it does not fit, the framed photo shrinks first (down to 55%), then the title
    let ck = 1, L = build(null, ck)
    while (cardImg && L.fixed > stackH && ck > 0.55) { ck -= 0.05; L = build(null, ck) }
    const floor = Math.round(L.fit * 0.55)
    for (let cap = L.fit; L.fixed > stackH && cap > floor; ) { cap -= 2; L = build(cap, ck) }
    if (L.fixed > stackH + 1) warnings.push(`There is too much on this poster (about ${Math.round(L.fixed - stackH)} px too tall). Cut text, use fewer boxes, or drop the subtitle or body.`)
    const free = Math.max(0, stackH - L.fixed)
    let y = stackY
    const bodyH = L.headBox.h + (L.midBox ? gap + L.midBox.h : 0)
    if (sp.layout === 'bottom') y = stackY + stackH - bodyH
    else if (sp.layout === 'centered') y += free / 2
    L.headBox.draw(ix, y)
    if (L.midBox) L.midBox.draw(ix, y + L.headBox.h + gap + (sp.layout === 'stack' ? free / 2 : 0))
    if (lcd) lcd.draw(ix + iw - lcd.w!, Math.max(by + r(28), stackY - r(54)))
    // the beaver sticker sits on the title's top left corner wherever the title is
    const bw = r(124), bh2 = r(148), th = hits.find(x => x.id === 'title')
    const beaverItem = sp.beaver && sp.look !== 'sound' && c.assets.beaver ? lay('beaver', { h: bh2, w: bw, draw: (x, y) => tilted(ctx, x, y, bw, bh2, sp.tilt ? -12 : 0, () => contain(ctx, c.assets.beaver!, x, y, bw, bh2)) }) : null
    if (beaverItem && th) beaverItem.draw(th.x - r(18), th.y - r(14))
  }
  const fy = by + bh - padB - (foot ? foot.h : 0)
  if (eqItem) eqItem.draw(ix, fy - gap - eqHeight(c))
  if (foot) foot.draw(ix, fy)
  await effects(canvas, sp.effects)
  return { warnings, hits, w: W, h: H }
}

// ---------------------------------------------------------------- rough effects
/** blur softens, compress adds low-res and JPEG blocks, noise adds grain. 0 is off, 1 is heavy. Done without ctx.filter so it also works in Safari. */
async function effects(canvas: HTMLCanvasElement, fx: PosterSpec['effects']) {
  const { blur, compress, noise } = fx, W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d')!
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const through = (scale: number, jpeg: number | null, smooth: boolean) => new Promise<void>(res => {
    const c = document.createElement('canvas'); c.width = Math.max(8, Math.round(W * scale)); c.height = Math.max(8, Math.round(H * scale))
    c.getContext('2d')!.drawImage(canvas, 0, 0, c.width, c.height)
    const done = (src: CanvasImageSource) => { ctx.imageSmoothingEnabled = smooth; ctx.drawImage(src, 0, 0, W, H); ctx.imageSmoothingEnabled = true; res() }
    if (jpeg === null) return done(c)
    const im = new Image(); im.onload = () => done(im); im.onerror = () => done(c); im.src = c.toDataURL('image/jpeg', jpeg)
  })
  if (blur > 0) { await through(1 / (1 + blur * 5), null, true); await through(1 / (1 + blur * 2), null, true) }
  if (compress > 0) await through(1 - compress * 0.7, Math.max(0.05, 0.6 - compress * 0.5), compress < 0.5)
  if (noise > 0) {
    const d = ctx.getImageData(0, 0, W, H), a = d.data, amp = noise * 70
    for (let i = 0; i < a.length; i += 4) { const n = (Math.random() - 0.5) * amp; a[i] += n; a[i + 1] += n; a[i + 2] += n }
    ctx.putImageData(d, 0, 0)
  }
}
export const EFFECT_PRESETS: Record<string, PosterSpec['effects']> = {
  none: { blur: 0, compress: 0, noise: 0 }, rough: { blur: 0.3, compress: 0.55, noise: 0.4 }, photocopy: { blur: 0.2, compress: 0.8, noise: 0.7 }, screenshot: { blur: 0.15, compress: 0.35, noise: 0.1 },
}

// ---------------------------------------------------------------- output
export function canvasJpeg(canvas: HTMLCanvasElement, q = 0.88): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Could not save the poster picture.'))), 'image/jpeg', q))
}
export function canvasPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Could not save the poster picture.'))), 'image/png'))
}
/** A one-page US Letter PDF holding the poster picture (like the kit's print PDF, whose effects also make it an image). */
export async function pdfFromCanvas(canvas: HTMLCanvasElement): Promise<Blob> {
  const jpg = new Uint8Array(await (await canvasJpeg(canvas, 0.93)).arrayBuffer()), enc = new TextEncoder(), parts: Uint8Array[] = [], offs: number[] = []
  let len = 0
  const push = (b: Uint8Array | string) => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); len += u.length }
  const obj = (n: number, body: string) => { offs[n] = len; push(`${n} 0 obj\n${body}\nendobj\n`) }
  push('%PDF-1.4\n')
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>')
  offs[4] = len; push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); push(jpg); push('\nendstream\nendobj\n')
  const content = 'q 612 0 0 792 0 0 cm /Im0 Do Q'
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
  const xref = len
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)
  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}
