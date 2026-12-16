'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Keeps showing the last good value while the next one is on its way (Ryan, Dec 15: no blinking to the default cover or to stock light colors between songs).
 * `next` is the newest value, or empty ('' / [] / null) while it is not there yet. A new value replaces the old one at once; an empty one
 * only takes over after `holdMs` of staying empty (the default cover is then shown for a while so nothing flips back and forth).
 */
export function useHeldValue<T>(next: T, isEmpty: (v: T) => boolean, empty: T, holdMs = 12_000): T {
  const [shown, setShown] = useState<T>(next)
  const emptyRef = useRef(isEmpty)
  useEffect(() => { emptyRef.current = isEmpty })
  useEffect(() => {
    if (!emptyRef.current(next)) { setShown(next); return }
    const t = setTimeout(() => setShown(empty), holdMs)
    return () => clearTimeout(t)
  }, [next, empty, holdMs])
  return shown
}

/** The longest an image may take to arrive before it counts as missing. */
export const IMAGE_WAIT_MS = 6_000

/** A cover URL that is only handed on once the picture has actually loaded (no half-drawn or broken cover), with the old cover kept meanwhile. */
export function useLoadedImage(url: string, holdMs = 12_000): string {
  const [ready, setReady] = useState('')
  useEffect(() => {
    if (!url) return
    let alive = true
    const img = new Image()
    img.onload = () => { if (alive) setReady(url) }
    img.onerror = () => { /* a broken picture never replaces a good one */ }
    img.src = url
    return () => { alive = false }
  }, [url])
  // the first cover shows as it loads; later ones only once loaded (the old one stays until then)
  const candidate = !url ? '' : ready === url ? url : ready ? '' : url
  return useHeldValue(candidate, v => !v, '', holdMs)
}
