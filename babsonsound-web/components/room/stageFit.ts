/** Big displays fill edge to edge (Ryan, Dec 28: "the bookshelf doesn't go edge to edge"); 2.4 covers a 4K screen. */
export const MAX_ZOOM = 2.4

/** The zoom of the 1600 px room for a window `w` px wide and `h` px tall. `fit` is the room's own height when the page is a one-screen page (About, Profile).
 *  The room is never wider than the window, so nothing at its edges (the avatar, the papers on the wall) is cut off. A tall window keeps walnut below the room. */
export function stageZoom(w: number, h: number, fit?: number): number {
  const zw = Math.min(MAX_ZOOM, Math.max(0.5, w / 1600)) // 0.5 = an 800 px portrait tablet
  if (!fit) return zw
  return Math.max(Math.min(0.55, zw), Math.min(h / fit, zw))
}

/** A portrait tablet: when the room at full width is shorter than the window, zoom in until it fills the height (Ryan, Dec 14: no bare floor),
 *  trimming the outer side shelves. Never so far that more than the side shelves (258 px a side of the 1600 px room) is cut off. */
export function fillZoom(w: number, h: number, roomH: number): number {
  const zw = stageZoom(w, h)
  if (h <= w || roomH * zw >= h) return zw
  return Math.max(zw, Math.min(1.35, h / roomH, w / (1600 - 2 * 258)))
}
