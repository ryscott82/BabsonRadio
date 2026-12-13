'use client'

import { useEffect, useState, type RefObject } from 'react'

/** The things people read in the room. At night each gets a soft fill light in the light map, so it stays readable but is still lit by the room (lamp pools and shadows still show on it). */
export const READ_SELECTOR = '.poster, .bigcal, .cal, .note-card, .clipb, .searchcard, .openc, .divider, .aframe, .baseplate, .rcv, .cornice .plaque, .cornice .holder'
export interface Fill { x: number; y: number; w: number; h: number }

export function useFillLights(room: RefObject<HTMLDivElement | null>, width: number): Fill[] {
  const [fills, setFills] = useState<Fill[]>([])
  useEffect(() => {
    const el = room.current
    if (!el) return
    let raf = 0
    const measure = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect(), k = r.width / width || 1
        const next = Array.from(el.querySelectorAll<HTMLElement>(READ_SELECTOR))
          .filter(n => !n.parentElement?.closest(READ_SELECTOR)) // the outer box only
          .map(n => { const b = n.getBoundingClientRect(); return { x: Math.round((b.left - r.left) / k), y: Math.round((b.top - r.top) / k), w: Math.round(b.width / k), h: Math.round(b.height / k) } })
          .filter(f => f.w > 20 && f.h > 20)
        setFills(cur => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next))
      })
    }
    measure()
    const ro = new ResizeObserver(measure); ro.observe(el)
    const mo = new MutationObserver(measure); mo.observe(el, { childList: true, subtree: true })
    return () => { cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect() }
  }, [room, width])
  return fills
}
