// The listening room's layout: a walnut wall unit seen from a camera 7 m back, eye height 400 px down the page.
// Everything is in room pixels (1 px is about 1 mm) on a 1600 px wide room; the stage zooms it to the window.
// The lighting maps in public/room/lm were baked from this same layout, so the numbers here must not drift from them.
// No React, so it can be tested.

export type RoomPage = 'home' | 'schedule' | 'events' | 'library' | 'about'
export const ROOM_W = 1600

export interface Bay { x: number; y: number; w: number; h: number; bx: number; by: number; ceil: string; floor: string; left: string; right: string }
export interface Plank { x: number; y: number; w: number; px: number }
export interface Upright { x: number; h: number; px: number }
export interface Pt { x: number; y: number }

const D = 140, DC = 7000, EY = 400 // D is how deep the shelves look: 330 until Dec 15, when Ryan asked for less perspective shift down the long page
// Depth values for things on the shelves (z) were chosen for the original 330 px of depth, so they are scaled to the flatter D: an item keeps the same
// share of the way from the back wall to the shelf front, stays on the floor, and still lines up with the (re-fitted) baked light.
const sOf = (z: number) => DC / (DC + D - z * (D / 330))

/** `extra` makes the one-screen page (About) taller by that many room pixels, so a tall window does not end in a strip of bare wood. */
export function roomLayout(page: RoomPage, extra = 0) {
  const W = ROOM_W
  const isHome = page === 'home', isLib = page === 'library', niche = !isHome && !isLib
  const ex = W / 2, ey = EY, k = D / (DC + D)
  const baseY = (fy: number, z: number) => ey + (fy - ey) * sOf(z)
  const pX = (x: number, z: number) => ex + (x - ex) * sOf(z)

  const cx0 = 258, cw = W - 516
  const lx = 24, rxs = W - 234, sw = 210
  const T = 72 // the header: the top of the unit
  const compact = page === 'about' // fits one screen: no featured shelf, two side shelves
  const nh = compact ? 440 + extra : page === 'events' ? 990 : page === 'schedule' ? 900 : 1272 // the tall middle of the shorter pages
  const four = page === 'events' || page === 'schedule' // the shorter pages have four side shelves
  const libRows: [number, number][] = [0, 1, 2, 3, 4, 5].map(i => [T + i * 376, 350])
  const rowsC: [number, number][] = isLib ? libRows : compact ? [[T, nh]] : niche ? [[T, nh], [T + nh + 26, 350]] : [[T, 470], [T + 496, 330], [T + 852, 350], [T + 1228, 350]]
  const rowsS: [number, number][] = isLib ? libRows
    : compact ? [[T, 220], [T + 246, nh - 246]]
    : four ? [[T, 250], [T + 276, 264], [T + 566, nh - 566], [T + nh + 26, 350]]
    : niche ? [[T, 250], [T + 276, 264], [T + 566, 330], [T + 922, 350], [T + 1298, 350]]
    : [[T, 220], [T + 246, 224], [T + 496, 330], [T + 852, 350], [T + 1228, 350]]
  const last = rowsC[rowsC.length - 1], baseTop = last[0] + last[1] + 26, H = baseTop + 190 + 14 + 60

  const bays: Bay[] = [], planks: Plank[] = []
  const poly = (a: number[][]) => 'polygon(' + a.map(p => p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px').join(',') + ')'
  const mkBay = (x: number, y: number, w: number, h: number) => {
    const c = Math.max(0, (ey - y) * k), // one vanishing point (the eye): a board seen from below only shows its underside above eye level; below it, only its top shows (the shelf floor), never both
       d = Math.max(0, (y + h - ey) * k), wl = Math.max(0, (ex - x) * k), wr = Math.max(0, (x + w - ex) * k)
    bays.push({ x, y, w, h, bx: -x * 0.7, by: -y * 0.5,
      ceil: poly([[0, 0], [w, 0], [w - wr, c], [wl, c]]), floor: poly([[wl, h - d], [w - wr, h - d], [w, h], [0, h]]),
      left: poly([[0, 0], [wl, c], [wl, h - d], [0, h]]), right: poly([[0, 0], [wr, c], [wr, h - d], [0, h]]) })
    planks.push({ x, y: y + h, w, px: -((x * 7 + y * 3) % 1100) })
  }
  rowsC.forEach(r => mkBay(cx0, r[0], cw, r[1]))
  rowsS.forEach(r => mkBay(lx, r[0], sw, r[1]))
  rowsS.forEach(r => mkBay(rxs, r[0], sw, r[1]))
  const uprights: Upright[] = [0, 234, W - 258, W - 24].map((x, i) => ({ x, h: baseTop - T, px: -i * 310 }))

  const fy = (i: number) => rowsC[i][0] + rowsC[i][1]
  const sideFy = (i: number) => rowsS[i][0] + rowsS[i][1]
  const frame: Pt = { x: pX(lx + 14, 8), y: baseY(sideFy(1), 8) - 142 }
  const lamp: Pt = { x: pX(lx + 110, 170), y: baseY(sideFy(1), 170) - 156 }
  const pot3: Pt | null = compact ? null : { x: pX(lx + 50, 290), y: baseY(sideFy(four ? 2 : 3), 290) - 86 }
  const pot4: Pt = { x: pX(rxs + 62, 290), y: baseY(sideFy(1), 290) - 74 }
  const snakeW = compact ? 170 : 236, snakeH = Math.round(snakeW * 1067 / 298) // the snake plant on its stand (smaller in a short room)
  const shell = {
    frame, lamp, pot3, pot4,
    pothos2: pot3 ? { x: pot3.x + 56 - 115, y: pot3.y - 60 } : null,
    pothos3: { x: pot4.x + 48 - 100, y: pot4.y - 44 },
    snake: { x: W - 14 - snakeW, y: H - 6 - snakeH, w: snakeW, h: snakeH },
    label: { x: cx0 + cw / 2, y: (isHome ? fy(1) : fy(0)) + 2 },
    baseY: baseTop, picY: baseTop + 20, plateY: baseTop + 44, kickY: baseTop + 190,
  }
  // the LED strips under the shelves above eye height
  const leds = bays.filter(b => b.y < ey).map(b => ({ x: b.x + 10, y: b.y + 1, w: b.w - 20 }))
  const mapKey = isHome ? '1600' : page
  return { W, H, extra, T, four, compact, page, isHome, isLib, niche, ex, ey, cx0, cw, lx, rxs, sw, rowsC, rowsS, bays, planks, uprights, fy, sideFy, baseY, pX, shell, leds, mapKey }
}
export type RoomLayout = ReturnType<typeof roomLayout>

/** Home: where the record player, receiver, poster, clipboard and calendar stand. */
export function homeSpots(L: RoomLayout) {
  const { cx0, cw, rowsC, fy, pX, baseY } = L
  const sleeveS = 314
  const rb = baseY(fy(0), 250)
  const sleeve = { x: pX(cx0 + 16, 12), y: baseY(fy(0), 12) - sleeveS, s: sleeveS }
  const poster = { x: pX(cx0 + cw - 16 - 296, 2), y: rowsC[0][0] + 16 }
  // centred between the sleeve and the poster, a touch left: the sleeve can hide behind the receiver, the poster's tear-offs can't
  const mid = (sleeve.x + sleeveS + poster.x) / 2 - 24
  const rcv = { x: Math.round(mid - 290), y: rb - 118 }
  const lid = { x: rcv.x, y: rb - 118 - 12, h: 12 }
  const ttH = 70 + 63
  const pot1 = { x: pX(cx0 + 70, 300), y: baseY(fy(1), 300) - 96 }
  return {
    sleeve, rcv, lid, tt: { x: rcv.x + 70, y: lid.y - ttH, h: ttH }, poster,
    clip: { x: pX(cx0 + cw - 40 - 270, 4), y: rowsC[1][0] + Math.round((rowsC[1][1] - 304) / 2) }, // the board hangs centred in its shelf
    cal: { x: pX(cx0 + cw / 2 - 185, 3), y: rowsC[1][0] + 28 },
    pot1, pothos: { x: pot1.x + 62 - 145, y: pot1.y - 64 },
    spec: { x: rcv.x + 85, y: rcv.y - 4 },
  }
}

/** Sleeves standing on the centre shelves, three to a shelf, each leaning a little differently. */
export function sleeveSpots(L: RoomLayout, n: number, firstRow: number) {
  const g3 = (L.cw - 3 * 314) / 4
  const jit = [[8, 6, -0.8], [-6, 4, 0.9], [4, 7, -0.4], [-4, 5, 0.6], [10, 4, -1.1], [-8, 6, 0.5]]
  return Array.from({ length: n }, (_, i) => {
    const j = jit[i % 6], row = firstRow + Math.floor(i / 3)
    // Below eye height each shelf shows its floor, which leaves less back wall to stand against (the board above hides what rises past it),
    // so the lower the shelf the smaller the sleeve, always leaving a little air under the board above. The slot stays 314 wide, so the sleeve is centred in it.
    const fy = L.fy(row), floorSeen = Math.max(0, fy - L.baseY(fy, 0))
    const s = Math.round(Math.min(314, L.rowsC[row][1] - floorSeen - 14))
    const x = L.pX(L.cx0 + g3 + (i % 3) * (314 + g3) + j[0] + (314 - s) / 2, 12), y = L.baseY(fy, 12) - s
    return { x, y, s, lean: j[1], rot: j[2], row }
  })
}

export interface Rec { key: string; x: number; y: number; w: number; h: number; bg: string; ink: string; text: string; origin: string; tf: string; show: number; pullX: number; pullY: number }

/** Records leaning against one side wall of a side shelf. `show` is which show a sleeve is (-1 for a blank one waiting for a show). */
export function sideRecords(L: RoomLayout, showNames: string[]): Rec[][] {
  const { lx, rxs, sw, rowsS, baseY, pX, ex } = L
  const sleeves: [string, string, boolean][] = [['#c9a77a', '#3b2a14', false], ['#1b1a17', '#d9cfb3', false], ['#ece6d6', '#3b3731', false], ['#1d6b4a', '#f3efe2', true], ['#2e5c96', '#f3efe2', false],
    ['#ece6d6', '#3b3731', false], ['#7a3e8c', '#f3efe2', false], ['#c46a2b', '#1b1914', false], ['#1b1a17', '#d9cfb3', false], ['#1d6b4a', '#f3efe2', true], ['#aa3030', '#f3efe2', false], ['#b89a6c', '#2b1f10', false]]
  let showTurn = 0
  const fill = (oid: string, bx: number, row: [number, number], singles: boolean, dir: 'L' | 'R', seed: number, n: number): Rec[] => {
    let r = seed * 7919 + 17
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647 }
    const by = baseY(row[0] + row[1], 300), deg = 8 + Math.floor(rnd() * 8), th = deg * Math.PI / 180, out: Rec[] = []
    // They lean on each other, and the first one's top rests on the bay's side wall (on screen: the wall at the records' depth, or the
    // upright's inner edge when that wall is hidden behind it), so every record touches wood: no gaps, none passing through.
    const first = singles ? 180 : 314
    const hidden = (dir === 'R') === (bx < ex)
    const tuck = 3 // the top corner is a single point and slightly rounded, so it goes a hair into the wood to read as touching
    const wall = dir === 'L' ? (hidden ? bx : pX(bx, 300)) - tuck : (hidden ? bx + sw : pX(bx + sw, 300)) + tuck
    const firstH = first - 1 // the first record's height (see h below: the tallest it can be, so its top reaches the wall)
    let x = dir === 'L' ? wall + firstH * Math.sin(th) : wall - firstH * Math.sin(th) // screen x of the leaning edge's foot
    for (let i = 0; i < n; i++) {
      const w = singles ? 4 + Math.floor(rnd() * 3) : 5 + Math.floor(rnd() * 5)
      const sv = sleeves[Math.floor(rnd() * sleeves.length)], h = i === 0 ? firstH : (singles ? 180 : 314) - Math.floor(rnd() * 3)
      const show = sv[2] && showNames.length ? showTurn++ % showNames.length : -1
      const left = dir === 'L' ? x : x - w
      out.push({ key: oid + '-' + i, x: left, y: by - h, w, h, bg: sv[0], ink: sv[1], text: show >= 0 && w >= 8 ? showNames[show] : '',
        origin: dir === 'L' ? '0 100%' : '100% 100%', tf: 'rotate(' + (dir === 'L' ? -deg : deg) + 'deg)', show,
        pullX: bx < ex ? bx + sw + 10 : bx - 580, pullY: row[0] - 10 })
      x += (dir === 'L' ? 1 : -1) * w / Math.cos(th)
    }
    return out
  }
  if (L.isLib) return [fill('sl0', lx, rowsS[0], false, 'L', 1, 6), fill('sl2', lx, rowsS[2], false, 'R', 2, 5), fill('sl5', lx, rowsS[5], false, 'L', 3, 6),
    fill('sr0', rxs, rowsS[0], false, 'R', 5, 6), fill('sr2', rxs, rowsS[2], false, 'L', 6, 6), fill('sr3', rxs, rowsS[3], false, 'R', 7, 5), fill('sr4', rxs, rowsS[4], false, 'L', 8, 6)]
  if (L.compact) return [fill('sl0', lx, rowsS[0], true, 'L', 1, 6), fill('sr0', rxs, rowsS[0], true, 'R', 5, 6)]
  if (L.four) return [fill('sl0', lx, rowsS[0], true, 'L', 1, 6), fill('sr0', rxs, rowsS[0], true, 'R', 5, 6), fill('sr2', rxs, rowsS[2], false, 'L', 6, 6)]
  return [fill('sl0', lx, rowsS[0], true, 'L', 1, 6), fill('sl2', lx, rowsS[2], false, 'R', 2, 5),
    fill('sr0', rxs, rowsS[0], true, 'R', 5, 6), fill('sr2', rxs, rowsS[2], false, 'L', 6, 6), fill('sr3', rxs, rowsS[3], false, 'R', 7, 5)]
}

/** Category colors (the same as the app's). */
export const CATEGORY_COLORS: Record<string, string> = { News: '#DA4882', Talk: '#DD6849', Music: '#C4BD3D', Interview: '#4A97D4', Podcast: '#AC68D1' } // rainbow order
export const catColor = (c: string | undefined) => CATEGORY_COLORS[Object.keys(CATEGORY_COLORS).find(k => k.toLowerCase() === (c ?? '').toLowerCase()) ?? ''] ?? '#46463f'
export const PLACEHOLDER_BGS = ['linear-gradient(150deg,#46463f,#1b1b18)', 'linear-gradient(150deg,#8a4c9c,#4d2259)', 'linear-gradient(150deg,#d07a38,#8e4417)', 'linear-gradient(150deg,#3b6f9e,#1f3e5e)', 'linear-gradient(150deg,#1d7850,#0f2a1d)']

/** The part of a bay's back wall you can see (the ceiling, floor and side walls take the rest in perspective). Posters hang on it. */
export function bayBack(L: RoomLayout, b: Bay) {
  const k = D / (DC + D)
  const c = Math.max(0, (L.ey - b.y) * k), d = Math.max(0, (b.y + b.h - L.ey) * k), wl = Math.max(0, (L.ex - b.x) * k), wr = Math.max(0, (b.x + b.w - L.ex) * k)
  return { x: b.x + wl, y: b.y + c, w: b.w - wl - wr, h: b.h - c - d }
}

/** Fit a poster into the shelf bay nearest its centre: smaller in a smaller bay (never past what the person asked for), and kept on the back wall. */
export function fitPoster(L: RoomLayout, p: { x: number; y: number; w: number; ar: number }, maxW: number, skip = -1) {
  const cx = p.x + p.w / 2, cy = p.y + (p.w * p.ar) / 2
  let best = bayBack(L, L.bays[skip === 0 ? 1 : 0]), bd = Infinity
  for (const [bi, b] of L.bays.entries()) {
    if (bi === skip) continue
    const r = bayBack(L, b)
    const dx = Math.max(r.x - cx, 0, cx - (r.x + r.w)), dy = Math.max(r.y - cy, 0, cy - (r.y + r.h))
    const dd = dx * dx + dy * dy
    if (dd < bd) { bd = dd; best = r }
  }
  const m = 12
  const w = Math.max(40, Math.min(p.w, maxW, best.w - 2 * m, (best.h - 2 * m) / p.ar))
  const h = w * p.ar
  const x = Math.max(best.x + m, Math.min(p.x, best.x + best.w - m - w))
  const y = Math.max(best.y + m, Math.min(p.y, best.y + best.h - m - h))
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
}

/** The top left shelf of the home page is kept for Babson Sound's own posters: the first side bay on the left. -1 on pages without the slot. */
export const stationBay = (L: RoomLayout) => (L.isHome ? L.rowsC.length : -1)
/** Where the station poster hangs: inside that bay, as big as fits at its own proportions. */
export function stationRect(L: RoomLayout, ar: number) {
  const r = bayBack(L, L.bays[stationBay(L)]), m = 12
  const w = Math.max(40, Math.min(r.w - 2 * m, (r.h - 2 * m) / ar)), h = w * ar
  return { x: Math.round(r.x + (r.w - w) / 2), y: Math.round(r.y + (r.h - h) / 2), w: Math.round(w), h: Math.round(h) }
}

/** The bay around a light: the board above it (top) and the posts at its sides (l, r), in room px. Zeros when no bay holds the point. */
export function bayBounds(L: RoomLayout, x: number, y: number): { top: number; l: number; r: number } {
  const b = L.bays.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  return b ? { top: b.y, l: b.x, r: b.x + b.w } : { top: 0, l: 0, r: 0 }
}

/** Where the board above a light's bay ends (the room's y of its underside): light from a can on a shelf cannot reach past it. 0 when no bay holds the point. */
export function bayTop(L: RoomLayout, x: number, y: number): number {
  const b = L.bays.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  return b ? b.y : 0
}
