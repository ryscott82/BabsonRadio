import type { CSSProperties, ReactNode } from 'react'

// The record player's tone arm, modelled in real 3D (Ryan, Dec 15): every part is a solid with a top, sides and a front, sitting in the turntable's
// tilted scene (the parent has transform-style: preserve-3d), so the pivot, post, tube, counterweight, headshell, cartridge and stylus all have the
// same depth and the same lighting. Coordinates: x and y run along the turntable plane, z is up off it, in px.

const FLAT: CSSProperties = { position: 'absolute', transformStyle: 'preserve-3d' }
const METAL = 'linear-gradient(90deg, #6f7276, #f2f3f4 42%, #a5a8ac 60%, #55585c)'
const DARK = 'linear-gradient(90deg, #1b1c1e, #5a5c60 45%, #1d1e20)'
const shade = (a: number): CSSProperties => ({ boxShadow: `inset 0 0 0 200px rgba(0,0,0,${a.toFixed(2)})` })

/** A solid block: w wide (x), l long (y), h tall (z), its bottom at height z. */
export function Box3({ x, y, z = 0, w, l, h, bg = METAL, children }: { x: number; y: number; z?: number; w: number; l: number; h: number; bg?: string; children?: ReactNode }) {
  const f: CSSProperties = { position: 'absolute', background: bg }
  return (
    <div style={{ ...FLAT, left: x, top: y, width: w, height: l, transform: `translateZ(${z}px)` }}>
      <div style={{ ...f, left: 0, top: 0, width: w, height: l, transform: `translateZ(${h}px)` }} />
      <div style={{ ...f, ...shade(0.3), left: 0, top: l - h, width: w, height: h, transformOrigin: '50% 100%', transform: 'rotateX(-90deg)' }} />
      <div style={{ ...f, ...shade(0.45), left: 0, top: 0, width: w, height: h, transformOrigin: '50% 0', transform: 'rotateX(90deg)' }} />
      <div style={{ ...f, ...shade(0.38), left: 0, top: 0, width: h, height: l, transformOrigin: '0 50%', transform: 'rotateY(-90deg)' }} />
      <div style={{ ...f, ...shade(0.2), left: w, top: 0, width: h, height: l, transformOrigin: '0 50%', transform: 'rotateY(-90deg)' }} />
      {children}
    </div>
  )
}

/** A round post or drum: a facetted side wall lit from the upper left, and a disc on top. Centred on (cx, cy). */
export function Drum3({ cx, cy, r, h, z = 0, bg = METAL, topBg }: { cx: number; cy: number; r: number; h: number; z?: number; bg?: string; topBg?: string }) {
  const n = 16, fw = (2 * Math.PI * r) / n + 0.8
  return (
    <div style={{ ...FLAT, left: cx, top: cy, width: 0, height: 0, transform: `translateZ(${z}px)` }}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i * 360) / n
        const lit = (1 - Math.cos(((a + 40) * Math.PI) / 180)) / 2
        return (
          <div key={i} style={{ ...FLAT, left: 0, top: 0, width: 0, height: 0, transform: `rotate(${a}deg)` }}>
            <div style={{ position: 'absolute', background: bg, ...shade(0.05 + 0.4 * lit), left: -fw / 2, top: r - h, width: fw, height: h, transformOrigin: '50% 100%', transform: 'rotateX(-90deg)' }} />
          </div>
        )
      })}
      <div style={{ position: 'absolute', left: -r, top: -r, width: 2 * r, height: 2 * r, borderRadius: '50%', background: topBg ?? 'radial-gradient(circle at 40% 35%, #f2f3f4, #8a8d91 70%, #55585c)', transform: `translateZ(${h}px)` }} />
    </div>
  )
}

/** The pivot housing and post at (cx, cy), fixed to the turntable. */
export function Pivot3D({ cx, cy }: { cx: number; cy: number }) {
  return (
    <>
      <Drum3 cx={cx} cy={cy} r={24} h={9} />
      <Drum3 cx={cx} cy={cy} r={13} h={17} z={9} bg={DARK} topBg="radial-gradient(circle at 40% 35%, #4a4c50, #1a1b1d)" />
    </>
  )
}

const ZA = 20 // the height of the arm tube's underside above the platter

/** The arm itself, to be placed at the pivot and turned about it: gimbal, counterweight, tube, headshell, cartridge and stylus. */
export function Arm3D() {
  return (
    <>
      <Box3 x={-9} y={-9} z={ZA - 4} w={18} l={18} h={11} bg={DARK} />
      <Box3 x={-11} y={-54} z={ZA - 3} w={22} l={32} h={15} bg={DARK} />
      <Box3 x={-3.5} y={-22} z={ZA} w={7} l={218} h={7} />
      <div style={{ ...FLAT, left: 0, top: 196, width: 0, height: 0, transform: 'rotate(16deg)' }}>
        <Box3 x={-12} y={14} z={ZA} w={24} l={30} h={5} bg={DARK} />
        <Box3 x={-7} y={20} z={ZA - 14} w={14} l={20} h={14} bg="linear-gradient(90deg, #8f1d16, #d83a2c 45%, #7a1711)" />
        <Box3 x={-1.5} y={36} z={1} w={3} l={7} h={6} bg="#d8dadc" />
      </div>
    </>
  )
}
