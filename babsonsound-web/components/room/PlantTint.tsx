import type { CSSProperties } from 'react'

// Club mode: a color wash that follows the plant's own silhouette (the plant image is its mask), so the album colors visibly tint the leaves
// while the leaves keep their shading. Hidden unless the room is in club mode (see room.css, .ptint).
const SIZES: Record<string, [number, number]> = {
  '/room/pothos-floor.webp': [340, 970], '/room/pothos-small.webp': [240, 684], '/room/snake-stand.webp': [298, 1067], '/room/pothos-trail.webp': [380, 1003],
}

export function PlantTint({ src, color, style }: { src: string; color: 'c1' | 'c2' | 'c3'; style: CSSProperties }) {
  const [w, h] = SIZES[src] ?? [1, 1]
  return <i className="ptint" aria-hidden style={{ ...style, aspectRatio: `${w} / ${h}`, ['--pt' as string]: `var(--${color})`, ['--pm' as string]: `url(${src})` }} />
}
