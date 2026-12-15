import type { CSSProperties, ReactNode } from 'react'

// The record player's tone arm, modelled in real 3D (Ryan, Dec 15): every part is a solid, sitting in the turntable's tilted scene (the parent has
// transform-style: preserve-3d), so pivot, post, tube, counterweight, headshell, cartridge and stylus share the same depth and lighting.
// Round parts (the tube, counterweight, pivot drum) are facetted cylinders whose facets pick a color from a chrome ramp by the angle they face,
// like a polished metal part reflecting a bright window upper left and a dark room below. Coordinates: x and y run along the turntable plane, z
// is up off it, in px.

const FLAT: CSSProperties = { position: 'absolute', transformStyle: 'preserve-3d' }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** What a polished part reflects, going around it: dark room, grey wall, bright window, soft white, mid, dark floor. */
const CHROME: [number, number][] = [[0, 52], [0.14, 130], [0.3, 232], [0.4, 255], [0.5, 205], [0.68, 96], [0.84, 170], [1, 52]]
const BLACK: [number, number][] = [[0, 10], [0.2, 26], [0.34, 120], [0.42, 58], [0.55, 18], [0.8, 34], [1, 10]]
function ramp(stops: [number, number][], t: number): number {
  const u = ((t % 1) + 1) % 1
  for (let i = 1; i < stops.length; i++) if (u <= stops[i][0]) return lerp(stops[i - 1][1], stops[i][1], (u - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]))
  return stops[0][1]
}
const grey = (v: number, tint = 0) => `rgb(${Math.round(v + tint)}, ${Math.round(v + tint * 0.4)}, ${Math.round(v)})`

/** Gradients for flat faces. */
const CHROME_TOP = 'linear-gradient(90deg, #4a4d52, #f6f7f8 28%, #c9ccd0 52%, #8a8e94 76%, #3c3f44)'
const CHROME_FRONT = 'linear-gradient(180deg, #ffffff, #b9bdc2 38%, #3b3e42 60%, #9ca1a7 100%)'
const CHROME_SIDE = 'linear-gradient(180deg, #e8eaec, #8d9197 40%, #2c2f33 62%, #7e838a)'
const BLK_TOP = 'linear-gradient(135deg, #4b4e53, #17181a 38%, #0b0b0c 62%, #2a2c2f)'
const BLK_FRONT = 'linear-gradient(180deg, #5b5e63, #1c1d1f 40%, #08090a 62%, #2b2d30)'
const BLK_SIDE = 'linear-gradient(180deg, #3a3c40, #121315 50%, #060607)'
const RED_TOP = 'linear-gradient(135deg, #f0584a, #b3261c 45%, #7d140d)'
const RED_FRONT = 'linear-gradient(180deg, #f4715f, #b3261c 40%, #5e0f09 70%, #8e1a12)'
const RED_SIDE = 'linear-gradient(180deg, #d9382b, #8a1a12 55%, #4c0c07)'

interface Mat { top: string; front: string; side: string }
const M: Record<'chrome' | 'black' | 'red', Mat> = {
  chrome: { top: CHROME_TOP, front: CHROME_FRONT, side: CHROME_SIDE },
  black: { top: BLK_TOP, front: BLK_FRONT, side: BLK_SIDE },
  red: { top: RED_TOP, front: RED_FRONT, side: RED_SIDE },
}

/** A solid block: w wide (x), l long (y), h tall (z), its bottom at height z. */
export function Box3({ x, y, z = 0, w, l, h, mat = 'chrome' }: { x: number; y: number; z?: number; w: number; l: number; h: number; mat?: keyof typeof M }) {
  const m = M[mat]
  const f: CSSProperties = { position: 'absolute' }
  const edge = 'inset 0 0 0 0.6px rgba(255,255,255,.28)'
  return (
    <div style={{ ...FLAT, left: x, top: y, width: w, height: l, transform: `translateZ(${z}px)` }}>
      <div style={{ ...f, background: m.top, boxShadow: edge, left: 0, top: 0, width: w, height: l, transform: `translateZ(${h}px)` }} />
      <div style={{ ...f, background: m.front, left: 0, top: l - h, width: w, height: h, transformOrigin: '50% 100%', transform: 'rotateX(-90deg)' }} />
      <div style={{ ...f, background: m.front, left: 0, top: 0, width: w, height: h, transformOrigin: '50% 0', transform: 'rotateX(90deg)' }} />
      <div style={{ ...f, background: m.side, left: 0, top: 0, width: h, height: l, transformOrigin: '0 50%', transform: 'rotateY(-90deg)' }} />
      <div style={{ ...f, background: m.side, left: w, top: 0, width: h, height: l, transformOrigin: '0 50%', transform: 'rotateY(-90deg)' }} />
    </div>
  )
}

/** A round post or drum standing up from the plane at (cx, cy): facets coloured from the ramp by the angle they face, and a turned (concentric-brushed) top. */
export function Drum3({ cx, cy, r, h, z = 0, stops = CHROME, topBg }: { cx: number; cy: number; r: number; h: number; z?: number; stops?: [number, number][]; topBg?: string }) {
  const n = 36, fw = (2 * Math.PI * r) / n + 0.7
  return (
    <div style={{ ...FLAT, left: cx, top: cy, width: 0, height: 0, transform: `translateZ(${z}px)` }}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i * 360) / n
        return (
          <div key={i} style={{ ...FLAT, left: 0, top: 0, width: 0, height: 0, transform: `rotate(${a}deg)` }}>
            <div style={{ position: 'absolute', left: -fw / 2, top: r - h, width: fw, height: h, transformOrigin: '50% 100%', transform: 'rotateX(-90deg)',
              background: `linear-gradient(180deg, rgba(255,255,255,.3), rgba(255,255,255,0) 22%, rgba(0,0,0,0) 72%, rgba(0,0,0,.2)), ${grey(ramp(stops, (a + 35) / 360))}` }} />
          </div>
        )
      })}
      <div style={{ position: 'absolute', left: -r, top: -r, width: 2 * r, height: 2 * r, borderRadius: '50%', transform: `translateZ(${h}px)`,
        background: topBg ?? 'conic-gradient(from 20deg, #e9ebed, #8b8f95, #f6f7f8, #7a7e84, #e2e4e6, #8b8f95, #f0f1f2, #74787e, #e9ebed)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.35), inset 0 0 3px rgba(0,0,0,.45)' }} />
    </div>
  )
}

/** A round rod lying along y at (x, y0 .. y0+len), centred at height zc: facets coloured from the ramp, with a faint sheen along its length. */
export function Rod3({ x, y0, len, zc, r, stops = CHROME }: { x: number; y0: number; len: number; zc: number; r: number; stops?: [number, number][] }) {
  const n = 14, fw = (2 * Math.PI * r) / n + 0.5
  return (
    <div style={{ ...FLAT, left: x, top: y0, width: 0, height: len, transform: `translateZ(${zc}px)` }}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i * 360) / n
        return (
          <div key={i} style={{ ...FLAT, left: 0, top: 0, width: 0, height: len, transform: `rotateY(${a}deg)` }}>
            <div style={{ position: 'absolute', left: -fw / 2, top: 0, width: fw, height: len, transform: `translateZ(${r}px)`,
              background: `linear-gradient(180deg, rgba(255,255,255,.18), rgba(255,255,255,0) 40%, rgba(0,0,0,.14)), ${grey(ramp(stops, (a + 20) / 360))}` }} />
          </div>
        )
      })}
    </div>
  )
}

/** The pivot housing and post at (cx, cy), fixed to the turntable, with a soft contact shadow on the plane. */
export function Pivot3D({ cx, cy }: { cx: number; cy: number }) {
  return (
    <>
      <span style={{ position: 'absolute', left: cx - 22, top: cy - 16, width: 56, height: 56, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,0,0,.55) 40%, rgba(0,0,0,0) 72%)', filter: 'blur(2px)' }} />
      <Drum3 cx={cx} cy={cy} r={24} h={9} />
      <Drum3 cx={cx} cy={cy} r={13} h={15} z={9} stops={BLACK} topBg="radial-gradient(circle at 38% 32%, #5a5d62, #1a1b1d 70%)" />
      <Drum3 cx={cx} cy={cy} r={6} h={5} z={24} />
    </>
  )
}

const ZA = 21 // the height of the arm tube's axis above the platter

/** The arm itself, to be placed at the pivot and turned about it: gimbal, counterweight, tube, headshell, cartridge and stylus. */
export function Arm3D() {
  return (
    <>
      <Box3 x={-8} y={-8} z={ZA - 6} w={16} l={16} h={12} mat="black" />
      <Rod3 x={0} y0={-48} len={30} zc={ZA} r={9} stops={BLACK} />
      <Rod3 x={0} y0={-22} len={220} zc={ZA} r={3.6} />
      <div style={{ ...FLAT, left: 0, top: 196, width: 0, height: 0, transform: 'rotate(16deg)' }}>
        <Box3 x={-11} y={14} z={ZA - 3} w={22} l={30} h={5} mat="black" />
        <Box3 x={-6.5} y={19} z={ZA - 16} w={13} l={20} h={13} mat="red" />
        <Box3 x={-1.5} y={36} z={1} w={3} l={7} h={5} mat="chrome" />
      </div>
    </>
  )
}
