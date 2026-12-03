'use client'

import { useEffect, useRef, type CSSProperties, type PointerEvent as RPointerEvent } from 'react'
import { POSTER_MAX, POSTER_MIN, SHOP, type Poster, type PosterStore } from '@/lib/posters'
import { click } from './sound'
import { fitPoster, type RoomLayout } from './geometry'

// Poster shop: pick a poster and hang it on the back wall. Posters always stay behind everything in the room (the record player, plants, anything with information).
// While decorating, drag a poster to move it, drag its corner to resize, and use the small bar above it. The room's lighting is
// laid over everything afterwards, so a poster is lit (and dimmed in the evening) like the rest of the room.

export const OPEN_SHOP = 'br:poster-shop'

/** The poster pictures: on the back wall, under every other thing in the room (this layer comes first in the page). */
export function PosterLayer({ store, L }: { store: PosterStore; L: RoomLayout }) {
  return (
    <>
      {store.posters.map(p => {
        const f = fitPoster(L, p, POSTER_MAX)
        return (
          <div key={p.id} className="wposter" style={{ left: f.x, top: f.y, width: f.w, height: f.h } as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt="" draggable={false} />
          </div>
        )
      })}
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
    const f = fitPoster(L, p, POSTER_MAX)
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
        const f = fitPoster(L, p, POSTER_MAX), on = sel === p.id
        return (
          <div key={p.id} className={`phit${on ? ' sel' : ''}`} style={{ left: f.x, top: f.y, width: f.w, height: f.h } as CSSProperties}
               onPointerDown={e => down(e, p, 'move')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            {on && (
              <>
                <span className="size" onPointerDown={e => down(e, p, 'size')} onPointerMove={move} onPointerUp={up} aria-label="Resize" />
                <div className="pbar" onPointerDown={e => e.stopPropagation()}>
                  <button type="button" onClick={() => { click('switch'); store.remove(p.id); setSel(null) }}>Take it down</button>
                </div>
              </>
            )}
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
      <p>Drag a poster to move it, drag its corner to resize it, or take it down. Posters fit the shelf you put them in.</p>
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
