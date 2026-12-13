'use client'

import { useRef } from 'react'
import { SLOTS, WEEK, type Grid } from '@/lib/quietGrid'

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const label = (slot: number) => { const h = slot / 2; return h === 0 ? '12 AM' : h === 12 ? 'Noon' : h < 12 ? `${h} AM` : `${h - 12} PM` }

/**
 * A week of half-hour cells, Monday first. Press on a cell and drag across others to paint quiet hours on (or off, if you started on a quiet cell).
 * Works with a mouse, a pen or a finger: the grid takes the touch so the page doesn't scroll while you paint.
 */
export default function QuietWeekGrid({ grid, onChange }: { grid: Grid; onChange: (g: Grid) => void }) {
  const paint = useRef<{ on: boolean; g: Grid } | null>(null)
  const at = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null
    const d = el?.dataset.d, s = el?.dataset.s
    return d === undefined || s === undefined ? null : { d: Number(d), s: Number(s) }
  }
  const set = (d: number, s: number) => {
    const p = paint.current
    if (!p || p.g[d][s] === p.on) return
    p.g = p.g.map((row, i) => (i === d ? row.map((v, j) => (j === s ? p.on : v)) : row))
    onChange(p.g)
  }
  return (
    <div className="select-none" style={{ touchAction: 'none' }}
      onPointerDown={e => { const c = at(e.clientX, e.clientY); if (!c) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); paint.current = { on: !grid[c.d][c.s], g: grid }; set(c.d, c.s) }}
      onPointerMove={e => { if (!paint.current) return; const c = at(e.clientX, e.clientY); if (c) set(c.d, c.s) }}
      onPointerUp={() => { paint.current = null }} onPointerCancel={() => { paint.current = null }}>
      <div className="grid gap-px" style={{ gridTemplateColumns: '3.25rem repeat(7, minmax(0, 1fr))' }}>
        <div />
        {WEEK.map(d => <div key={d} className="text-center text-sm font-semibold pb-1">{DAY[d]}</div>)}
        {Array.from({ length: SLOTS }, (_, s) => (
          <div key={s} className="contents">
            <div className="text-xs opacity-70 text-right pr-1.5 leading-none" style={{ height: 11 }}>{s % 4 === 0 ? label(s) : ''}</div>
            {WEEK.map(d => (
              <div key={d} data-d={d} data-s={s} role="checkbox" aria-checked={grid[d][s]} aria-label={`${DAY[d]} ${label(s - (s % 2))}${s % 2 ? ' and a half' : ''}`}
                className={`qh-cell ${grid[d][s] ? 'qh-on' : ''} ${s % 2 ? '' : 'qh-hour'}`} style={{ height: 11 }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
