import type { CSSProperties } from 'react'

// Club mode: a color wash that follows the plant's own silhouette (the plant image is its mask), so the album colors visibly tint the leaves
// while the leaves keep their shading. Hidden unless the room is in club mode (see room.css, .ptint).
const SIZES: Record<string, [number, number]> = {
  '/room/pothos-floor.webp': [340, 970], '/room/pothos-small.webp': [240, 684], '/room/snake-stand.webp': [298, 1067], '/room/pothos-trail.webp': [380, 1003],
}

/** `dir` is the side the plant's spot light sits on (1 = left, -1 = right, 0 = none beside it: lit from above), `group` the beat group of that light.
 *  The leaves facing the light get brighter and the far side falls into shadow, and the lit side pulses with the light. */
export function PlantTint({ src, color, style, dir = 0, group = 'bs' }: { src: string; color: 'c1' | 'c2' | 'c3'; style: CSSProperties; dir?: 1 | -1 | 0; group?: 'bs' | 'b2' | 'b3' }) {
  const [w, h] = SIZES[src] ?? [1, 1]
  const st = { ...style, aspectRatio: `${w} / ${h}`, ['--pt' as string]: `var(--${color})`, ['--pm' as string]: `url(${src})`, ['--pdir' as string]: dir === 1 ? '90deg' : dir === -1 ? '270deg' : '180deg', ['--pbeat' as string]: `var(--${group}, 0)` } as CSSProperties
  return <><i className="ptint" aria-hidden style={st} /><i className="plit" aria-hidden style={st} /></>
}
