'use client'

import { useEffect, useState, type CSSProperties, type PointerEvent as RPointerEvent, type RefObject } from 'react'
import { useRef } from 'react'
import { POSTER_MAX, POSTER_MIN, SHOP, useStationPosters, type Poster, type PosterStore } from '@/lib/posters'
import { click } from './sound'
import { fitPoster, stationBay, stationRect, type RoomLayout } from './geometry'

// Poster shop: pick a poster and hang it on the back wall. Posters always stay behind everything in the room (the record player, plants, anything with information).
// While decorating, drag a poster to move it, drag its corner to resize, and use the small bar above it. The room's lighting is
// laid over everything afterwards, so a poster is lit (and dimmed in the evening) like the rest of the room.

// Editing works like rearranging apps on a phone: hold a poster to start, posters wobble, each gets an x in its corner to take it down, and Done (or Escape) stops.
// The top left shelf of the home page is Babson Sound's: its posters (events and announcements, published by the E-board) hang there for everyone and cannot be moved or removed.

export const OPEN_SHOP = 'br:poster-shop'
export const HOLD_MS = 550
let heldAt = 0 // when a hold last started editing, so the tap that ends the hold does not also open a poster

/** A small stagger so the posters do not wobble in step: the same id always gets the same timing. */
const wobble = (id: string): CSSProperties => {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return { '--jd': `${-(h % 9) / 10}s`, '--jr': h % 2 ? 'normal' : 'reverse' } as CSSProperties
}

/** Hold a poster (about half a second, without moving) to start editing. Only a poster that is actually showing counts, not one hidden behind the receiver. */
export function useHoldToEdit(roomRef: RefObject<HTMLElement | null>, editing: boolean, start: () => void) {
  useEffect(() => {
    const room = roomRef.current
    if (!room || editing) return
    let timer = 0, sx = 0, sy = 0
    const stop = () => { clearTimeout(timer); timer = 0 }
    const down = (e: PointerEvent) => {
      if (e.button > 0 || !(e.target as HTMLElement).closest('.wposter')) return
      sx = e.clientX; sy = e.clientY; stop()
      timer = window.setTimeout(() => {
        timer = 0
        if (!document.elementFromPoint(sx, sy)?.closest('.wposter')) return
        heldAt = Date.now(); navigator.vibrate?.(15); click('switch'); start()
      }, HOLD_MS)
    }
    const move = (e: PointerEvent) => { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) stop() }
    room.addEventListener('pointerdown', down); room.addEventListener('pointermove', move)
    room.addEventListener('pointerup', stop); room.addEventListener('pointercancel', stop); room.addEventListener('pointerleave', stop)
    return () => { stop(); room.removeEventListener('pointerdown', down); room.removeEventListener('pointermove', move); room.removeEventListener('pointerup', stop); room.removeEventListener('pointercancel', stop); room.removeEventListener('pointerleave', stop) }
  }, [roomRef, editing, start])
}

/** The top left shelf: Babson Sound's own posters. Several take turns every eight seconds. Tap one to see it big. It never wobbles and has no x. */
let stationAt = 0 // the poster showing now, kept across pages so the shelf doesn't restart at the first one
export function StationSlot({ L, editing }: { L: RoomLayout; editing: boolean }) {
  const list = useStationPosters()
  const [i, setI] = useState(stationAt)
  useEffect(() => { stationAt = i }, [i])
  const [big, setBig] = useState(false)
  useEffect(() => {
    if (list.length < 2 || editing || big) return
    const t = setInterval(() => setI(n => n + 1), 8000)
    return () => clearInterval(t)
  }, [list.length, editing, big])
  useEffect(() => {
    if (!big) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setBig(false) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [big])
  if (stationBay(L) < 0 || list.length === 0) return null
  const p = list[i % list.length], f = stationRect(L, p.ar)
  return (
    <>
      <div className="wposter station" style={{ left: f.x, top: f.y, width: f.w, height: f.h } as CSSProperties}
           onClick={() => { if (Date.now() - heldAt > 700) { click('switch'); setBig(true) } }} role="button" tabIndex={0} aria-label={`${p.title}, a Babson Sound poster. Open it big.`}
           onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setBig(true) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.imageUrl} alt={p.title} draggable={false} />
        {editing && <span className="slotnote">Babson Sound</span>}
      </div>
      {big && (
        <button type="button" className="pbig" aria-label="Close the poster" onClick={() => setBig(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.imageUrl} alt={p.title} />
        </button>
      )}
    </>
  )
}

/** The poster pictures: on the back wall, under every other thing in the room (this layer comes first in the page). */
export function PosterLayer({ store, L, editing }: { store: PosterStore; L: RoomLayout; editing: boolean }) {
  return (
    <>
      {store.posters.map(p => {
        const f = fitPoster(L, p, POSTER_MAX, stationBay(L))
        // The middle shelves are for the page's own content on every page but home (Ryan, Dec 15): posters there only show on the home page.
        if (!L.isHome && f.x + f.w / 2 > L.cx0 && f.x + f.w / 2 < L.cx0 + L.cw) return null
        return (
          <div key={p.id} className={`wposter${editing ? ' jig' : ''}`} style={{ left: f.x, top: f.y, width: f.w, height: f.h, ...wobble(p.id) } as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt="" draggable={false} />
          </div>
        )
      })}
      <StationSlot L={L} editing={editing} />
    </>
  )
}

/** While decorating: a grab box over each poster (on top of everything, so a poster hidden behind the amp can still be moved). */
export function PosterHandles({ store, L, sel, setSel }: { store: PosterStore; L: RoomLayout; sel: string | null; setSel: (id: string | null) => void }) {
  const drag = useRef<{ id: string; mode: 'move' | 'size'; sx: number; sy: number; x: number; y: number; w: number; k: number } | null>(null)
  const down = (e: RPointerEvent, p: Poster, mode: 'move' | 'size') => {
    e.preventDefault(); e.stopPropagation()
    const room = (e.currentTarget as HTMLElement).closest('.room') as HTMLElement
    const k = room.getBoundingClientRect().width / L.W || 1 // the stage zooms the room
    const f = fitPoster(L, p, POSTER_MAX, stationBay(L))
    drag.current = { id: p.id, mode, sx: e.clientX, sy: e.clientY, x: f.x, y: f.y, w: mode === 'size' ? f.w : p.w, k }
    setSel(p.id)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const move = (e: RPointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = (e.clientX - d.sx) / d.k, dy = (e.clientY - d.sy) / d.k
    if (d.mode === 'move') store.patch(d.id, { x: Math.round(d.x + dx), y: Math.round(d.y + dy) })
    else store.patch(d.id, { w: Math.round(Math.max(POSTER_MIN, Math.min(POSTER_MAX, d.w + dx))) })
  }
  const up = () => { drag.current = null }
  return (
    <>
      {store.posters.map(p => {
        const f = fitPoster(L, p, POSTER_MAX, stationBay(L)), on = sel === p.id
        return (
          <div key={p.id} className={`phit jig${on ? ' sel' : ''}`} style={{ left: f.x, top: f.y, width: f.w, height: f.h, ...wobble(p.id) } as CSSProperties}
               onPointerDown={e => down(e, p, 'move')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <button type="button" className="pxbtn" aria-label="Take this poster down" onPointerDown={e => e.stopPropagation()}
                    onClick={e => { e.stopPropagation(); click('switch'); store.remove(p.id); setSel(null) }}>×</button>
            {on && <span className="size" onPointerDown={e => down(e, p, 'size')} onPointerMove={move} onPointerUp={up} aria-label="Resize" />}
          </div>
        )
      })}
    </>
  )
}

/** The poster shop: opening it lets you edit your layout (drag, resize, remove) and add posters. "Done" or Escape closes it. */
export function PosterShop({ store, edit, setEdit, setSel, center }: { store: PosterStore; edit: boolean; setEdit: (v: boolean) => void; setSel: (id: string | null) => void; center: { x: number; y: number } }) {
  useEffect(() => {
    const o = () => { click('switch'); setEdit(!edit); setSel(null) }
    window.addEventListener(OPEN_SHOP, o)
    return () => window.removeEventListener(OPEN_SHOP, o)
  }, [edit, setEdit, setSel])
  useEffect(() => {
    if (!edit) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setEdit(false); setSel(null) } }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [edit, setEdit, setSel])
  if (!edit) return null
  return (
    <aside className="pshop" aria-label="Poster shop">
      <header><b>Poster shop</b><button type="button" onClick={() => { setEdit(false); setSel(null) }} aria-label="Close">×</button></header>
      <p>Drag a poster to move it, drag its corner to resize it, or tap the x to take it down. The top left shelf is Babson Sound&apos;s. Hold any poster to come back here.</p>
      <ul>
        {SHOP.map(a => (
          <li key={a.id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.src} alt="" />
            <span>{a.title}</span>
            <button type="button" onClick={() => { click('clunk'); setSel(store.add(a, Math.round(center.x - 100), Math.round(center.y - 150))) }}>Hang it</button>
          </li>
        ))}
      </ul>
      <div className="row"><button type="button" className="go" onClick={() => { click('clunk'); setEdit(false); setSel(null) }}>Done</button></div>
    </aside>
  )
}
