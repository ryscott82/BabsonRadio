/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from 'react'

// Club mode spot lights (Ryan, Dec 15): a small black can on the shelf beside a plant aims a colored light up past the leaves. You see the can
// and its lens, a soft beam, a pool of colored light on the back wall, and the plant's shadow inside that pool, thrown away from the light.
// Each spot follows one beat group (--bs, --b2, --b3), so the room light itself stays steady.

type Group = 'bs' | 'b2' | 'b3'
interface Spot {
  /** the plant picture: where it is drawn and how wide */
  x: number; y: number; w: number; src: string
  /** the lens of the light, in room pixels */
  fx: number; fy: number
  /** 1 = the can sits left of the plant and aims up and right, -1 = it sits right and aims up and left */
  dir: 1 | -1
  group: Group
  color: 'var(--c1)' | 'var(--c2)' | 'var(--c3)'
}

const TILT = 20 // degrees the can leans toward the plant

/** Draw this just BEFORE the plant: the pool of light on the wall and the plant's shadow in it (the plant then covers its own base). */
export function SpotWall({ x, y, w, src, fx, fy, dir, group, color }: Spot) {
  const vars = { ['--pc' as string]: color, ['--pk' as string]: color.replace('--c', '--k'), ['--pw' as string]: color.replace('--c', '--w') } as CSSProperties
  const pw = Math.round(w * 1.5), ph = Math.round(w * 1.35)
  const pool: CSSProperties = { ...vars, left: fx + dir * w * 0.35 - pw / 2, top: fy - w * 0.55 - ph / 2, width: pw, height: ph }
  // The shadow grows and leans away from the light, pinned at the light's height on the wall.
  const shadow: CSSProperties = { left: x, top: y, width: w, transformOrigin: `${fx - x}px ${fy - y}px`, transform: `translate(${dir * Math.round(w * 0.2)}px, -${Math.round(w * 0.12)}px) skewX(${-dir * 14}deg) scale(1.25)` }
  return (
    <>
      <span className={`cspot-pool g-${group}`} style={pool} />
      <img className={`cspot-shadow g-${group}`} src={src} alt="" style={shadow} />
    </>
  )
}

/** Draw this AFTER the plant: a soft beam, the can and its lens. */
export function SpotLight({ w, fx, fy, dir, group, color }: Spot) {
  const vars = { ['--pc' as string]: color, ['--pk' as string]: color.replace('--c', '--k'), ['--pw' as string]: color.replace('--c', '--w') } as CSSProperties
  const bw = Math.round(w * 1.2), bh = Math.round(w * 1.1)
  return (
    <>
      <span className={`cspot-beam g-${group}`} style={{ ...vars, left: fx - bw / 2, top: fy - bh, width: bw, height: bh, transform: `rotate(${dir * TILT}deg)` }} />
      <span className="cspot-can" style={{ left: fx - 9, top: fy - 3, transform: `rotate(${dir * TILT}deg)` }} />
      <span className={`cspot-lens g-${group}`} style={{ ...vars, left: fx - 8, top: fy - 5, transform: `rotate(${dir * TILT}deg)` }} />
    </>
  )
}
