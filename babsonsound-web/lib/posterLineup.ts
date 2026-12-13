// The lineup layouts for the poster maker (A torn paper, B paste-up, C marquee, D photo strip, E setlist): the drawing. The data, seeded tears, name
// scatter and tint colors are in lib/lineup.ts (tested). This file takes a canvas context and a few fonts so posterMaker.ts stays in charge of the rest.
// Rules (brand guidelines): Brush Up for names and titles, black hard title shadow, never green and orange together, no warm wood on Sound events.
import { normalizeLineup, wrapName, tornPoints, mulberry32, type LineupSpec, type LineupColors } from './lineup.ts'

/** Problems that should stop an export (the poster would have no headliners). */
export const lineupProblems = (l: LineupSpec): string[] => (normalizeLineup(l).headliners.length ? [] : ['Add at least one headliner.'])
const PAPER = '#fbfaf5'

// ---- drawing
type Ctx = CanvasRenderingContext2D
export interface LineupDeps {
  ctx: Ctx
  /** One number to scale every size by (the format's scale). */
  r: (v: number) => number
  /** CSS font strings: brush(px) is Brush Up (or the fallback), bar(wt, px) is Barlow. */
  brush: (px: number) => string
  bar: (wt: number, px: number) => string
  spacing: (px: number) => void
  tint: LineupColors
}
interface Rect { x: number; y: number; w: number; h: number }
const rad = (d: number) => d * Math.PI / 180
const BLACK = '#000000'

function tearPath(ctx: Ctx, pts: [number, number][], ox: number, oy: number) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(ox + x, oy + y) : ctx.moveTo(ox + x, oy + y))); ctx.closePath() }
/** A five-point star, a little irregular. */
function star(ctx: Ctx, cx: number, cy: number, size: number, color: string, seed: number) {
  const rnd = mulberry32(seed), rot = rad(-90 + (rnd() - 0.5) * 36)
  ctx.save(); ctx.fillStyle = color; ctx.beginPath()
  for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5, rr = (i % 2 ? 0.42 : 1) * size * (0.9 + rnd() * 0.2); ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) }
  ctx.closePath(); ctx.fill(); ctx.restore()
}
/** Title in Brush Up: white fill, black outline, hard black shadow (R-6, never orange here). */
function titleText(d: LineupDeps, text: string, x: number, y: number, maxW: number, maxPx: number): number {
  const { ctx, r } = d
  let px = maxPx; ctx.font = d.brush(px); while (ctx.measureText(text).width > maxW && px > r(30)) { px -= 2; ctx.font = d.brush(px) }
  ctx.textBaseline = 'top'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, px * 0.09)
  ctx.fillStyle = BLACK; ctx.fillText(text, x + px * 0.06, y + px * 0.06)
  ctx.strokeStyle = BLACK; ctx.strokeText(text, x, y); ctx.fillStyle = '#ffffff'; ctx.fillText(text, x, y)
  return px
}
interface FlowResult { height: number; rows: { y: number; h: number; x0: number; x1: number }[]; px: number }
/** Lays the names out in tilted, nudged rows inside box (centered), shrinking the type until they fit. Draws unless dry. */
function flow(d: LineupDeps, names: string[], box: Rect, startPx: number, o: { seed: number; two: boolean; color: string; tilt?: number; dry?: boolean; minPx?: number }): FlowResult {
  const { ctx, r } = d, rnd = mulberry32(o.seed), tiltMax = o.tilt ?? 4
  let px = startPx
  const measure = (p: number) => {
    ctx.font = d.brush(p)
    return names.map(n => { const lines = o.two ? wrapName(n) : [n]; return { lines, w: Math.max(...lines.map(l => ctx.measureText(l).width)), h: lines.length * p * 0.95 } })
  }
  const pack = (p: number) => {
    const items = measure(p), gap = p * 0.55, gy = p * 0.2, rows: { items: typeof items; w: number; h: number }[] = []
    let cur: typeof items = [], cw = 0
    for (const it of items) { if (cur.length && cw + gap + it.w > box.w) { rows.push({ items: cur, w: cw, h: Math.max(...cur.map(i => i.h)) }); cur = []; cw = 0 } cur.push(it); cw += (cur.length > 1 ? gap : 0) + it.w }
    if (cur.length) rows.push({ items: cur, w: cw, h: Math.max(...cur.map(i => i.h)) })
    return { rows, gap, gy, total: rows.reduce((a, x) => a + x.h, 0) + (rows.length - 1) * gy, wide: items.some(i => i.w > box.w) }
  }
  let P = pack(px)
  const min = o.minPx ?? r(22)
  while ((P.total > box.h || P.wide) && px > min) { px -= 2; P = pack(px) }
  const out: FlowResult = { height: P.total, rows: [], px }
  let y = box.y + Math.max(0, (box.h - P.total) / 2)
  if (o.dry) { out.height = P.total; return out }
  ctx.save(); ctx.font = d.brush(px); ctx.textBaseline = 'top'; ctx.textAlign = 'left'; ctx.fillStyle = o.color
  for (const row of P.rows) {
    const slack = Math.max(0, box.w - row.w), x0 = box.x + slack * (0.35 + 0.3 * rnd()) // rows sit a little off center, like a scattered poster
    let x = x0
    for (const it of row.items) {
      const tilt = (rnd() * 2 - 1) * tiltMax, jy = (rnd() - 0.5) * px * 0.16, cx = x + it.w / 2, cy = y + it.h / 2 + jy
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rad(tilt))
      it.lines.forEach((l, i) => ctx.fillText(l, -it.w / 2, -it.h / 2 + i * px * 0.95))
      ctx.restore(); x += it.w + P.gap
    }
    out.rows.push({ y, h: row.h, x0, x1: x - P.gap }); y += row.h + P.gy
  }
  ctx.restore(); return out
}

function paperPiece(d: LineupDeps, box: Rect, seed: number, tiltDeg: number, content: (inner: Rect) => void) {
  const { ctx, r } = d
  const pts = tornPoints(box.w, box.h, { seed, amp: r(18) })
  ctx.save(); ctx.translate(box.x + box.w / 2, box.y + box.h / 2); ctx.rotate(rad(tiltDeg))
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = r(26); ctx.shadowOffsetY = r(10); ctx.fillStyle = PAPER; tearPath(ctx, pts, -box.w / 2, -box.h / 2); ctx.fill(); ctx.restore()
  const pad = r(36)
  content({ x: -box.w / 2 + pad, y: -box.h / 2 + r(34), w: box.w - 2 * pad, h: box.h - r(34) - r(30) })
  ctx.restore()
}
function bandPiece(d: LineupDeps, box: Rect, seed: number, tiltDeg: number, label: string, openers: string[]) {
  const { ctx, r, tint } = d
  ctx.save(); ctx.translate(box.x + box.w / 2, box.y + box.h / 2); ctx.rotate(rad(tiltDeg))
  ctx.fillStyle = tint.band; ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = r(14); ctx.shadowOffsetY = r(6); ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h); ctx.shadowColor = 'transparent'
  let y = -box.h / 2 + r(14)
  if (label) { ctx.font = d.brush(r(30)); ctx.fillStyle = tint.bandInk; ctx.textBaseline = 'top'; ctx.textAlign = 'center'; ctx.fillText(label, 0, y); y += r(40) }
  flow(d, openers, { x: -box.w / 2 + r(24), y, w: box.w - r(48), h: box.y + box.h - (box.y + (y + box.h / 2)) - r(10) }, r(46), { seed, two: false, color: tint.bandInk, tilt: 2 })
  ctx.restore()
}
const openersHeight = (d: LineupDeps, openers: string[], w: number, label: string, px: number) => {
  const f = flow(d, openers, { x: 0, y: 0, w, h: d.r(400) }, px, { seed: 1, two: false, color: '#000', dry: true })
  return f.height + (label ? d.r(46) : 0)
}

/** Draws the lineup layout (kicker, title, names, openers) inside area; the footer (details, QR, logo) is drawn by the caller below it. */
export function drawLineup(d: LineupDeps, lu: LineupSpec, kicker: string, title: string, area: Rect) {
  const { ctx, r, tint } = d
  const L = normalizeLineup(lu), seed = L.seed, tear = L.tearSeed, setlist = L.style === 'setlist'
  const darkInk = tint.names
  // head: kicker then the title, indented a little
  let y = area.y
  if (kicker) { ctx.font = d.bar(700, r(44)); d.spacing(r(5)); ctx.fillStyle = setlist ? darkInk : tint.kicker; ctx.textBaseline = 'top'; ctx.textAlign = 'left'; ctx.fillText(kicker.toUpperCase(), area.x, y); d.spacing(0); y += r(62) }
  let tpx = 0
  if (title) {
    if (setlist) { ctx.font = d.brush(r(104)); let p = r(104); while (ctx.measureText(title).width > area.w && p > r(30)) { p -= 2; ctx.font = d.brush(p) } ctx.fillStyle = darkInk; ctx.textBaseline = 'top'; ctx.fillText(title, area.x, y); tpx = p }
    else tpx = titleText(d, title, area.x + area.w * 0.06, y, area.w * 0.94, r(104))
    y += tpx * 1.15
  }
  y += r(26)
  const rest: Rect = { x: area.x, y, w: area.w, h: area.y + area.h - y }
  const openLabel = L.openersLabel
  if (L.style === 'torn-paper' || L.style === 'photo-strip') {
    const frac = L.style === 'photo-strip' ? 0.62 : 1, ph = rest.h * frac
    const box: Rect = { x: rest.x - r(20), y: rest.y + rest.h - ph, w: rest.w + r(40), h: ph }
    paperPiece(d, box, tear, -1.2, inner => {
      let iy = inner.y
      if (L.headlinerTime) { ctx.font = d.brush(r(34)); ctx.fillStyle = darkInk; ctx.textBaseline = 'top'; ctx.textAlign = 'center'; ctx.fillText(L.headlinerTime, inner.x + inner.w / 2, iy); iy += r(46) }
      const opH = L.openers.length ? openersHeight(d, L.openers, inner.w, openLabel, r(40)) + r(16) : 0
      const starBand = L.openers.length ? r(76) : 0
      const namesBox: Rect = { x: inner.x, y: iy, w: inner.w, h: inner.y + inner.h - iy - opH - starBand }
      const fl = flow(d, L.headliners, namesBox, r(120), { seed, two: true, color: darkInk })
      // stars: beside the first row when it leaves room, and on both sides above the openers
      const ss = r(40), first = fl.rows[0]
      if (first && inner.x + inner.w - first.x1 > ss * 2.6) star(ctx, first.x1 + (inner.x + inner.w - first.x1) / 2, first.y + first.h / 2, ss, tint.stars, seed + 1)
      if (L.openers.length) {
        const by = inner.y + inner.h - opH - starBand / 2
        star(ctx, inner.x + ss, by, ss * 0.9, tint.stars, seed + 2); star(ctx, inner.x + inner.w - ss, by - ss * 0.2, ss * 0.9, tint.stars, seed + 3)
        let oy = inner.y + inner.h - opH
        if (openLabel) { ctx.font = d.brush(r(30)); ctx.fillStyle = darkInk; ctx.textBaseline = 'top'; ctx.textAlign = 'center'; ctx.fillText(openLabel, inner.x + inner.w / 2, oy); oy += r(46) }
        flow(d, L.openers, { x: inner.x, y: oy, w: inner.w, h: opH - (openLabel ? r(46) : 0) }, r(40), { seed: seed + 5, two: false, color: darkInk, tilt: 2.5 })
      }
    })
  } else if (L.style === 'paste-up' || L.style === 'marquee') {
    const marquee = L.style === 'marquee'
    const bandH = L.openers.length ? openersHeight(d, L.openers, rest.w - r(48), openLabel, r(46)) + r(44) : 0
    const namesH = rest.h - bandH - (bandH ? r(20) : 0), n = L.headliners.length, rnd = mulberry32(seed)
    let px = marquee ? r(140) : r(96)
    const pad = r(26), rowGap = r(14)
    const fit = (p: number) => { ctx.font = d.brush(p); return L.headliners.map(h => ctx.measureText(h).width + (marquee ? 0 : pad * 2)) }
    let widths = fit(px)
    while ((n * (px * (marquee ? 1.0 : 1.25) + rowGap) > namesH || Math.max(...widths) > rest.w * 0.94) && px > r(30)) { px -= 2; widths = fit(px) }
    const rowH = namesH / n
    L.headliners.forEach((h, i) => {
      const w = widths[i], right = i % 2 === 1, x = right ? rest.x + rest.w - w - r(10) : rest.x + r(10), cy = rest.y + rowH * i + rowH / 2, tilt = (rnd() * 2 - 1) * 3
      ctx.save(); ctx.translate(x + w / 2, cy); ctx.rotate(rad(tilt)); ctx.font = d.brush(px); ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
      if (marquee) {
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(5, px * 0.08); ctx.fillStyle = BLACK; ctx.fillText(h, px * 0.05, px * 0.05); ctx.strokeStyle = BLACK; ctx.strokeText(h, 0, 0); ctx.fillStyle = '#ffffff'; ctx.fillText(h, 0, 0)
      } else {
        const hh = px * 1.2, pts = tornPoints(w, hh, { seed: tear + i * 11, amp: r(7), left: true, right: true })
        ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = r(10); ctx.shadowOffsetY = r(4); ctx.fillStyle = PAPER; tearPath(ctx, pts, -w / 2, -hh / 2); ctx.fill(); ctx.shadowColor = 'transparent'
        ctx.fillStyle = darkInk; ctx.fillText(h, 0, px * 0.03)
      }
      ctx.restore()
    })
    if (bandH) bandPiece(d, { x: rest.x - r(10), y: rest.y + rest.h - bandH, w: rest.w + r(20), h: bandH }, tear + 9, -1.5, openLabel, L.openers)
  } else {
    // setlist: white paper colorway; times on the left, acts on the right, a star before each act, dashed rules between the sets
    const sets: { head: string; names: string[] }[] = []
    if (L.openers.length) sets.push({ head: openLabel, names: L.openers })
    sets.push({ head: L.headlinerTime, names: L.headliners })
    // each set: a small heading line (its time, or "8:30pm  With opening acts by"), then the acts, a star before each, with a dashed rule between sets
    const total = sets.reduce((acc, st) => acc + st.names.length, 0)
    const px = Math.max(r(30), Math.min(r(112), Math.floor(rest.h / (total * 1.2 + sets.length * 1.1))))
    const hp = Math.max(r(30), px * 0.42)
    let sy = rest.y
    sets.forEach((st, si) => {
      ctx.font = d.bar(700, hp); ctx.fillStyle = darkInk; ctx.textBaseline = 'top'; ctx.textAlign = 'left'
      ctx.fillText(st.head.replace(/\s+/g, ' '), rest.x, sy); let ny = sy + hp * 1.35
      for (const nm of st.names) {
        star(ctx, rest.x + px * 0.3, ny + px * 0.5, px * 0.28, tint.stars, seed + Math.round(ny))
        ctx.font = d.brush(px); ctx.fillStyle = darkInk; ctx.fillText(nm, rest.x + px * 0.8, ny); ny += px * 1.15
      }
      sy = ny + px * 0.15
      if (si < sets.length - 1) { ctx.save(); ctx.setLineDash([r(12), r(10)]); ctx.strokeStyle = darkInk; ctx.lineWidth = Math.max(2, r(3)); ctx.beginPath(); ctx.moveTo(rest.x, sy); ctx.lineTo(rest.x + rest.w, sy); ctx.stroke(); ctx.restore(); sy += px * 0.5 }
    })
  }
}
