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
  /** the room y where the board above this bay ends: the light is cut off there, like a real shelf blocks it (0 = no board) */
  top?: number
  /** the posts either side of the bay (room x; 0 = none): the light stops at them too */
  l?: number; r?: number
}

const TILT = 20 // degrees the can leans toward the plant

/** Draw this just BEFORE the plant: the pool of light on the wall and the plant's shadow in it (the plant then covers its own base). */
export function SpotWall({ x, y, w, src, fx, fy, dir, group, color, top = 0, l = 0, r = 0 }: Spot) {
  const vars = { ['--pc' as string]: color, ['--pk' as string]: color.replace('--c', '--k'), ['--pw' as string]: color.replace('--c', '--w') } as CSSProperties
  const pw = Math.round(w * 1.5), ph = Math.round(w * 1.35)
  const poolTop = fy - w * 0.55 - ph / 2
  const cut = (t: number) => (top > t ? { clipPath: `inset(${Math.round(top - t)}px 0 0 0)` } : {})
  const poolLeft = fx + dir * w * 0.35 - pw / 2
  const poolCut = top > 0 || l > 0 ? { clipPath: `inset(${Math.max(0, Math.round(top - poolTop))}px ${r > 0 ? Math.max(0, Math.round(poolLeft + pw - r)) : 0}px 0 ${l > 0 ? Math.max(0, Math.round(l - poolLeft)) : 0}px)` } : {}
  const pool: CSSProperties = { ...vars, left: poolLeft, top: poolTop, width: pw, height: ph, ...poolCut }
  // The shadow grows and leans away from the light, pinned at the light's height on the wall.
  const shadow: CSSProperties = { left: x, top: y, width: w, transformOrigin: `${fx - x}px ${fy - y}px`, transform: `translate(${dir * Math.round(w * 0.2)}px, -${Math.round(w * 0.12)}px) skewX(${-dir * 14}deg) scale(1.25)`, ...cut(y) }
  return (
    <>
      <span className={`cspot-pool g-${group}`} style={pool} />
      <img className={`cspot-shadow g-${group}`} src={src} alt="" style={shadow} />
    </>
  )
}

/** Draw this AFTER the plant: a soft beam, the can and its lens. */
export function SpotLight({ w, fx, fy, dir, group, color, top = 0, l = 0, r = 0 }: Spot) {
  const vars = { ['--pc' as string]: color, ['--pk' as string]: color.replace('--c', '--k'), ['--pw' as string]: color.replace('--c', '--w') } as CSSProperties
  const bw = Math.round(w * 1.2)
  // the beam stops at the board above (it leans TILT degrees, so its reach up is a little less than its length)
  const bh = top > 0 ? Math.max(12, Math.min(Math.round(w * 1.1), Math.round((fy - top) / Math.cos(TILT * Math.PI / 180)))) : Math.round(w * 1.1)
  // The beam leans, so the posts' limits are turned back into the beam's own frame (it pivots at its foot, the lens).
  const th = -dir * TILT * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th)
  const loc = (px: number, py: number) => `${Math.round((px - fx) * cs - (py - fy) * sn + bw / 2)}px ${Math.round((px - fx) * sn + (py - fy) * cs + bh)}px`
  const x0 = l > 0 ? l : fx - 4000, x1 = r > 0 ? r : fx + 4000, y0 = top > 0 ? top : fy - 4000
  const beamCut = l > 0 || r > 0 ? { clipPath: `polygon(${loc(x0, y0)}, ${loc(x1, y0)}, ${loc(x1, fy + 20)}, ${loc(x0, fy + 20)})` } : {}
  return (
    <>
      <span className={`cspot-beam g-${group}`} style={{ ...vars, left: fx - bw / 2, top: fy - bh, width: bw, height: bh, transform: `rotate(${dir * TILT}deg)`, ...beamCut }} />
      <span className="cspot-can" style={{ left: fx - 9, top: fy - 3, transform: `rotate(${dir * TILT}deg)` }} />
      <span className={`cspot-lens g-${group}`} style={{ ...vars, left: fx - 8, top: fy - 5, transform: `rotate(${dir * TILT}deg)` }} />
    </>
  )
}
