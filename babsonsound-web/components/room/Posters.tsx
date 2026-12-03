'use client'

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react'
import { POSTER_MAX, POSTER_MIN, SHOP, type Poster, type PosterStore } from '@/lib/posters'
import { click } from './sound'

// Poster shop: pick a poster, then hang it on the back wall or on the front edge of a shelf (in front of everything).
// While decorating, drag a poster to move it, drag its corner to resize, and use the small bar above it. The room's lighting is
// laid over everything afterwards, so a poster is lit (and dimmed in the evening) like the rest of the room.

export const OPEN_SHOP = 'br:poster-shop'

/** Poster pictures on one layer: the back wall (behind the shelf things) or in front (hanging over the shelf edges). */
export function PosterLayer({ store, front, edit, sel, setSel, roomW }: { store: PosterStore; front: boolean; edit: boolean; sel: string | null; setSel: (id: string | null) => void; roomW: number }) {
  const drag = useRef<{ id: string; mode: 'move' | 'size'; sx: number; sy: number; x: number; y: number; w: number; k: number } | null>(null)
  const list = store.posters.filter(p => p.front === front)
  if (!list.length) return null

  const down = (e: RPointerEvent, p: Poster, mode: 'move' | 'size') => {
    if (!edit) return
    e.preventDefault(); e.stopPropagation()
    const room = (e.currentTarget as HTMLElement).closest('.room') as HTMLElement
    const k = room.getBoundingClientRect().width / roomW || 1 // the stage zooms the room
    drag.current = { id: p.id, mode, sx: e.clientX, sy: e.clientY, x: p.x, y: p.y, w: p.w, k }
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
      {list.map(p => {
        const h = Math.round(p.w * p.ar), on = edit && sel === p.id
        return (
          <div key={p.id} className={`poster${front ? ' fr' : ''}${edit ? ' ed' : ''}${on ? ' sel' : ''}`}
               style={{ left: p.x, top: p.y, width: p.w, height: h } as CSSProperties}
               onPointerDown={e => down(e, p, 'move')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt="" draggable={false} />
            {front && <><i className="tape l" /><i className="tape r" /></>}
            {on && (
              <>
                <span className="size" onPointerDown={e => down(e, p, 'size')} onPointerMove={move} onPointerUp={up} aria-label="Resize" />
                <div className="pbar" onPointerDown={e => e.stopPropagation()}>
                  <button type="button" onClick={() => { click('switch'); store.patch(p.id, { front: !p.front }) }}>{p.front ? 'Move to the wall' : 'Hang in front'}</button>
                  <button type="button" onClick={() => { click('switch'); store.remove(p.id); setSel(null) }}>Remove</button>
                </div>
              </>
            )}
          </div>
        )
      })}
    </>
  )
}

/** The shop drawer: opens from "Poster shop" in the header. Add a poster, then drag it where you want it. */
export function PosterShop({ store, edit, setEdit, setSel, center }: { store: PosterStore; edit: boolean; setEdit: (v: boolean) => void; setSel: (id: string | null) => void; center: { x: number; y: number } }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const o = () => { click('switch'); setOpen(v => !v) }
    window.addEventListener(OPEN_SHOP, o)
    return () => window.removeEventListener(OPEN_SHOP, o)
  }, [])
  useEffect(() => {
    if (!open && !edit) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); setEdit(false); setSel(null) } }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open, edit, setEdit, setSel])
  if (!open && !edit) return null

  const closeAll = () => { setOpen(false); setEdit(false); setSel(null) }
  return (
    <aside className="pshop" aria-label="Poster shop">
      <header><b>Poster shop</b><button type="button" onClick={closeAll} aria-label="Close">×</button></header>
      {open && (
        <>
          <p>Pick a poster to hang in this room. Drag it where you like, and drag its corner to make it bigger.</p>
          <ul>
            {SHOP.map(a => (
              <li key={a.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.src} alt="" />
                <span>{a.title}</span>
                <button type="button" onClick={() => { click('clunk'); const id = store.add(a, Math.round(center.x - 100), Math.round(center.y - 150)); setEdit(true); setSel(id); setOpen(false) }}>Hang it</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {edit && !open && (
        <div className="row">
          <span>Decorating: drag posters, then</span>
          <button type="button" onClick={() => setOpen(true)}>Add another</button>
          <button type="button" className="go" onClick={() => { click('clunk'); setEdit(false); setSel(null) }}>Done</button>
        </div>
      )}
    </aside>
  )
}
