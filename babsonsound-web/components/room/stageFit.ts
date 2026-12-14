/** The zoom of the 1600 px room for a window `w` px wide and `h` px tall. `fit` is the room's own height when the page is a one-screen page (About, Profile).
 *  The room is never wider than the window, so nothing at its edges (the avatar, the papers on the wall) is cut off. A tall window keeps walnut below the room. */
export function stageZoom(w: number, h: number, fit?: number): number {
  const zw = Math.min(1.35, Math.max(0.5, w / 1600)) // 0.5 = an 800 px portrait tablet
  if (!fit) return zw
  return Math.max(Math.min(0.55, zw), Math.min(h / fit, zw))
}
