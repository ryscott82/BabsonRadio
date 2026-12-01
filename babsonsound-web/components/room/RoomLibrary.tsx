'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { apiGet } from '@/lib/auth'
import { PlayerDialog, type Ep } from '@/components/EpisodeRow'
import RoomShell, { useRoom, type RoomShow } from './RoomShell'
import Sleeves, { featuredItems, type SleeveItem } from './Sleeves'
import { CATEGORY_COLORS } from './geometry'
import { click } from './sound'

const SHELF = 15 // five shelves of three; the lighting is baked for this many

/** Library in the listening room: every show on the shelves, record-store dividers by category, and a search card. */
export default function RoomLibrary({ shows }: { shows: RoomShow[] }) {
  const [cat, setCat] = useState('')
  const [q, setQ] = useState('')
  const [playing, setPlaying] = useState<Ep | null>(null)
  const items: SleeveItem[] = featuredItems(shows.slice(0, SHELF - 1), SHELF)
  const needle = q.trim().toLowerCase()
  const match = (s: SleeveItem) => {
    if (!s.show) return !cat && !needle
    if (cat && (s.show.category ?? '').toLowerCase() !== cat.toLowerCase()) return false
    if (!needle) return true
    return [s.show.name, s.show.category, s.show.description, ...(s.show.hostNames ?? [])].some(v => (v ?? '').toLowerCase().includes(needle))
  }
  return (
    <>
      <RoomShell page="library" shows={shows}>
        <Search q={q} setQ={setQ} cat={cat} shows={shows} onPlay={setPlaying} count={shows.filter(s => match({ key: '', show: s, bg: '' })).length} />
        <Dividers cat={cat} setCat={setCat} />
        <Sleeves items={items} firstRow={1} dim={s => (!!cat || !!needle) && !match(s)} />
      </RoomShell>
      <PlayerDialog ep={playing} onClose={() => setPlaying(null)} />
    </>
  )
}

function Search({ q, setQ, cat, shows, count, onPlay }: { q: string; setQ: (v: string) => void; cat: string; shows: RoomShow[]; count: number; onPlay: (e: Ep) => void }) {
  const { L } = useRoom()
  const { hasLibraryAccess } = useAuth()
  const [found, setFound] = useState<Ep[] | null>(null)
  useEffect(() => {
    if (!hasLibraryAccess || q.trim().length < 2) { queueMicrotask(() => setFound(null)); return }
    const t = setTimeout(() => { apiGet<{ items: Ep[] }>(`/api/episodes?q=${encodeURIComponent(q.trim())}`).then(r => setFound(r.items)).catch(() => setFound([])) }, 250)
    return () => clearTimeout(t)
  }, [hasLibraryAccess, q])
  const x = L.pX(L.cx0 + 30, 40), y = L.baseY(L.rowsC[0][0] + L.rowsC[0][1], 40) - 200
  const line = cat ? `${count} ${count === 1 ? 'show' : 'shows'} in ${cat}` : q.trim() ? `${count} ${count === 1 ? 'show' : 'shows'} match` : `${shows.length} ${shows.length === 1 ? 'show' : 'shows'} on the shelf`
  return (
    <div className="searchcard" style={{ left: x, top: y, width: 330, zIndex: 20 }}>
      <label style={{ display: 'block', fontSize: 15, fontWeight: 700, marginBottom: 4 }} htmlFor="libsearch">{hasLibraryAccess ? 'Find a show or episode' : 'Find a show'}</label>
      <input id="libsearch" value={q} onChange={e => setQ(e.target.value)} placeholder="Search the shelf" autoComplete="off" />
      <div style={{ marginTop: 10, fontSize: 14, fontWeight: 600, color: '#45403a' }}>{line}</div>
      {found && (
        <div style={{ marginTop: 8, maxHeight: 180, overflowY: 'auto', borderTop: '1px solid rgba(27,25,20,.2)' }}>
          {found.length === 0 && <p style={{ margin: '6px 0 0', fontSize: 14, color: '#45403a' }}>No episodes match.</p>}
          {found.slice(0, 12).map(e => (
            <button key={e.id} type="button" className="ink2" style={{ display: 'block', borderBottom: 0, padding: '6px 0', fontSize: 15, width: '100%' }} onClick={() => onPlay(e)}>
              {e.title}<span style={{ color: '#45403a', fontWeight: 500 }}> · {e.showName}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Dividers({ cat, setCat }: { cat: string; setCat: (c: string) => void }) {
  const { L } = useRoom()
  const fy = L.rowsC[0][0] + L.rowsC[0][1]
  return (
    <>
      {Object.entries(CATEGORY_COLORS).map(([label, c], i) => {
        const on = cat === label
        return (
          <button key={label} type="button" className={`divider${on ? ' on' : ''}`} aria-pressed={on}
                  style={{ left: L.pX(L.cx0 + 400 + i * 132, 120), top: L.baseY(fy, 120) - 270, ['--c' as string]: c }}
                  onClick={() => { click('switch'); setCat(on ? '' : label) }}>
            <span className="tab" style={{ background: `color-mix(in srgb, ${c} 70%, #000)`, color: '#fff', textShadow: 'none' }}>{label}</span>
            <span className="card" />
          </button>
        )
      })}
    </>
  )
}
