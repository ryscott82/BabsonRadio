'use client'

import './room.css'
import './column.css'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import TopBar from './TopBar'
import { FooterPlate, useEvening } from './RoomShell'
import { useClub, useClubBeat } from './club'

/** The listening room on phones and tablets: the walnut top bar, one green bay per shelf, the base with the footer plate. Hidden from 800 px up (tablets of 11 inches and up get the room). */
export default function ColumnShell({ children }: { children: ReactNode }) {
  // Club lights on phones too (Ryan, Dec 28: bring the flashing lights back to mobile): each bay glows in the cover's colors and pulses with the music.
  const ref = useRef<HTMLDivElement>(null)
  const clubState = useClub()
  const evening = useEvening()
  const on = clubState.on && (evening || clubState.music)
  useClubBeat(ref, on)
  return (
    <div className="room-col">
      <div ref={ref} className={`room colr${on ? ' club' : ''}`} style={on ? clubState.style : undefined}>
        <TopBar />
        <div className="ccol">{children}</div>
        <div className="basep"><FooterPlate flow /></div>
      </div>
    </div>
  )
}

/** One shelf of the column: the green bay and the walnut shelf under it (with an aluminum label if given). */
export function Bay({ children, label, className = '', style }: { children: ReactNode; label?: string; className?: string; style?: React.CSSProperties }) {
  return (
    <>
      <div className={`pb ${className}`} style={style}>{children}</div>
      <div className="shelf">{label && <span className="label-plate alu">{label}</span>}</div>
    </>
  )
}

/** Shows a fixed-size room part (the receiver is 580 px wide) at the width there is. */
export function Scaled({ w, h, children, max = 1 }: { w: number; h: number; children: ReactNode; max?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(0.6)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setK(Math.min(max, el.clientWidth / w))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [w, max])
  return (
    <div ref={box} style={{ position: 'relative', width: '100%', height: Math.round(h * k) }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, transform: `scale(${k})`, transformOrigin: '0 0' }}>{children}</div>
    </div>
  )
}
