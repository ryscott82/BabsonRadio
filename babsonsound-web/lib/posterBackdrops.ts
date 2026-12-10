// Backgrounds drawn in the browser: original patterns in the brand colors, so there is nothing to license.
// They go into the poster as the background picture, so the tints and strength apply to them like any photo.
// Real stock photos (your own, or free to use ones) go in public/poster-kit/stock with a photos.json list, see loadStockPhotos.

export interface Backdrop { id: string; label: string }
export const BACKDROPS: Backdrop[] = [
  { id: 'sunburst', label: 'Sunburst' }, { id: 'halftone', label: 'Halftone dots' }, { id: 'stripes', label: 'Stripes' },
  { id: 'blobs', label: 'Soft glow' }, { id: 'grid', label: 'Grid' }, { id: 'waves', label: 'Waves' },
  { id: 'rings', label: 'Rings' }, { id: 'checker', label: 'Checkers' },
]
export interface StockPhoto { id: string; label: string; src: string; category: string; credit?: string }

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
const PALETTE = ['#173d1c', '#2fa36f', '#c4fc9c', '#f7f4ed', '#121211']

/** Draws one backdrop at w x h. The same id and seed always give the same picture. */
export function drawBackdrop(id: string, w = 1080, h = 1350, seed = 1): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d')!, rnd = seeded(seed * 9973 + id.length), u = Math.min(w, h) / 100
  x.fillStyle = '#4a4a46'; x.fillRect(0, 0, w, h)
  const grey = (a: number) => { const v = Math.round(a * 255); return `rgb(${v},${v},${v})` }
  if (id === 'sunburst') {
    const n = 18 + Math.floor(rnd() * 10), cx = w * (0.3 + rnd() * 0.4), cy = h * (0.2 + rnd() * 0.5)
    for (let i = 0; i < n; i++) { x.fillStyle = grey(i % 2 ? 0.8 : 0.35); x.beginPath(); x.moveTo(cx, cy); const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2; x.arc(cx, cy, w + h, a0, a1); x.closePath(); x.fill() }
  } else if (id === 'halftone') {
    x.fillStyle = grey(0.85); x.fillRect(0, 0, w, h); x.fillStyle = grey(0.15)
    const step = 5 * u
    for (let gy = 0; gy < h + step; gy += step) for (let gx = 0; gx < w + step; gx += step) { const t = gy / h, r = step * 0.5 * (0.15 + 0.85 * t); x.beginPath(); x.arc(gx + (Math.round(gy / step) % 2) * step / 2, gy, r, 0, Math.PI * 2); x.fill() }
  } else if (id === 'stripes') {
    const stripe = (3 + Math.floor(rnd() * 4)) * u; x.save(); x.translate(w / 2, h / 2); x.rotate((rnd() < 0.5 ? -1 : 1) * Math.PI / 9)
    for (let i = -w - h; i < w + h; i += stripe * 2) { x.fillStyle = grey(0.8); x.fillRect(i, -h, stripe, h * 3) } x.restore()
  } else if (id === 'blobs') {
    x.fillStyle = grey(0.12); x.fillRect(0, 0, w, h)
    for (let i = 0; i < 6; i++) { const bx = rnd() * w, by = rnd() * h, br = (25 + rnd() * 35) * u, g = x.createRadialGradient(bx, by, 0, bx, by, br); g.addColorStop(0, `rgba(255,255,255,${0.5 + rnd() * 0.4})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h) }
  } else if (id === 'grid') {
    x.fillStyle = grey(0.2); x.fillRect(0, 0, w, h); x.strokeStyle = grey(0.85); x.lineWidth = Math.max(2, u * 0.6)
    const step = 8 * u; for (let gx = 0; gx <= w; gx += step) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, h); x.stroke() } for (let gy = 0; gy <= h; gy += step) { x.beginPath(); x.moveTo(0, gy); x.lineTo(w, gy); x.stroke() }
  } else if (id === 'waves') {
    x.fillStyle = grey(0.18); x.fillRect(0, 0, w, h); const amp = (3 + rnd() * 4) * u, rows = 14
    for (let i = 0; i < rows; i++) { x.fillStyle = grey(0.25 + 0.55 * (i / rows)); x.beginPath(); x.moveTo(0, h); for (let gx = 0; gx <= w; gx += 8) x.lineTo(gx, h * (i / rows) + Math.sin(gx / (14 * u) + i) * amp); x.lineTo(w, h); x.closePath(); x.fill() }
  } else if (id === 'rings') {
    const cx = w * (0.2 + rnd() * 0.6), cy = h * (0.25 + rnd() * 0.5)
    for (let i = 40; i > 0; i--) { x.fillStyle = grey(i % 2 ? 0.8 : 0.22); x.beginPath(); x.arc(cx, cy, i * 3.2 * u, 0, Math.PI * 2); x.fill() }
  } else { // checker
    const sz = 9 * u; for (let gy = 0; gy * sz < h; gy++) for (let gx = 0; gx * sz < w; gx++) { x.fillStyle = grey((gx + gy) % 2 ? 0.8 : 0.3); x.fillRect(gx * sz, gy * sz, sz, sz) }
  }
  void PALETTE
  return c
}

/** The photos in public/poster-kit/stock/photos.json: a list of { id, label, file, category, credit? }. Empty when the file is missing. */
export async function loadStockPhotos(base = '/poster-kit/stock/'): Promise<StockPhoto[]> {
  try {
    const r = await fetch(base + 'photos.json', { cache: 'no-cache' })
    if (!r.ok) return []
    const list = (await r.json()) as { id: string; label: string; file: string; category?: string; credit?: string }[]
    return list.filter(p => p && p.id && p.file).map(p => ({ id: String(p.id), label: String(p.label ?? p.id), src: base + p.file, category: String(p.category ?? 'Photos'), credit: p.credit }))
  } catch { return [] }
}
