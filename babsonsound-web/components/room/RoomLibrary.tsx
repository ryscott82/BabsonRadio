'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { apiGet } from '@/lib/auth'
import { PlayerDialog, type Ep } from '@/components/EpisodeRow'
import RoomShell, { useRoom, type RoomShow } from './RoomShell'
import ColumnShell, { Bay } from './ColumnShell'
import { useRoomWide } from '@/lib/useRoomWide'
import Link from 'next/link'
import { getEpisodesByShow } from '@/lib/firestore'
import { catColor } from './geometry'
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
  const wide = useRoomWide()
  return (
    <div className="room-page">
      {!wide && <LibraryColumn shows={shows} q={q} setQ={setQ} cat={cat} setCat={setCat} match={match} onPlay={setPlaying} />}
      <RoomShell page="library" shows={shows}>
        <Search q={q} setQ={setQ} cat={cat} shows={shows} onPlay={setPlaying} count={shows.filter(s => match({ key: '', show: s, bg: '' })).length} />
        <Dividers cat={cat} setCat={setCat} />
        <Sleeves items={items} firstRow={1} dim={s => (!!cat || !!needle) && !match(s)} />
      </RoomShell>
      <PlayerDialog ep={playing} onClose={() => setPlaying(null)} />
    </div>
  )
}

/** Students can also find episodes (it needs library access). */
function useEpisodeSearch(q: string) {
  const { hasLibraryAccess } = useAuth()
  const [found, setFound] = useState<Ep[] | null>(null)
  useEffect(() => {
    if (!hasLibraryAccess || q.trim().length < 2) { queueMicrotask(() => setFound(null)); return }
    const t = setTimeout(() => { apiGet<{ items: Ep[] }>(`/api/episodes?q=${encodeURIComponent(q.trim())}`).then(r => setFound(r.items)).catch(() => setFound([])) }, 250)
    return () => clearTimeout(t)
  }, [hasLibraryAccess, q])
  return { hasLibraryAccess, found }
}

/** The search box: a soft rounded container with a magnifier and a clear button, like an iOS search bar. */
function SearchField({ id, q, setQ }: { id: string; q: string; setQ: (v: string) => void }) {
  return (
    <div className="sbar">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>
      <input id={id} type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search the shelf" autoComplete="off" enterKeyHint="search" style={{ WebkitAppearance: 'none' }} />
      {q && <button type="button" className="clr" aria-label="Clear the search" onClick={() => setQ('')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
    </div>
  )
}

function Search({ q, setQ, cat, shows, count, onPlay }: { q: string; setQ: (v: string) => void; cat: string; shows: RoomShow[]; count: number; onPlay: (e: Ep) => void }) {
  const { L } = useRoom()
  const { hasLibraryAccess, found } = useEpisodeSearch(q)
  const x = L.pX(L.cx0 + 30, 40), y = L.baseY(L.rowsC[0][0] + L.rowsC[0][1], 40) - 200
  const line = cat ? `${count} ${count === 1 ? 'show' : 'shows'} in ${cat}` : q.trim() ? `${count} ${count === 1 ? 'show' : 'shows'} match` : `${shows.length} ${shows.length === 1 ? 'show' : 'shows'} on the shelf`
  return (
    <div className="searchcard" style={{ left: x, top: y, width: 330, zIndex: 20 }}>
      <label style={{ display: 'block', fontSize: 15, fontWeight: 700, marginBottom: 4 }} htmlFor="libsearch">{hasLibraryAccess ? 'Find a show or episode' : 'Find a show'}</label>
      <SearchField id="libsearch" q={q} setQ={setQ} />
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

/** Library on phones and tablets: search, the category dividers as tabs, and every show two or three to a shelf. Tap one for its episodes. */
function LibraryColumn({ shows, q, setQ, cat, setCat, match, onPlay }: { shows: RoomShow[]; q: string; setQ: (v: string) => void; cat: string; setCat: (c: string) => void; match: (s: SleeveItem) => boolean; onPlay: (e: Ep) => void }) {
  const { hasLibraryAccess, found } = useEpisodeSearch(q)
  const [sheet, setSheet] = useState<RoomShow | null>(null)
  const list = shows.filter(s => match({ key: s.id, show: s, bg: '' }))
  const rows: RoomShow[][] = []
  for (let i = 0; i < list.length; i += 6) rows.push(list.slice(i, i + 6))
  return (
    <ColumnShell>
      <Bay>
        <div className="searchcard flow" style={{ width: '100%' }}>
          <label style={{ display: 'block', fontSize: 16, fontWeight: 700, marginBottom: 4 }} htmlFor="libsearch-m">{hasLibraryAccess ? 'Find a show or episode' : 'Find a show'}</label>
          <SearchField id="libsearch-m" q={q} setQ={setQ} />
          <div style={{ marginTop: 8, fontSize: 14, fontWeight: 600, color: '#45403a' }}>{list.length} {list.length === 1 ? 'show' : 'shows'}{cat ? ` in ${cat}` : ''}</div>
          {found && (
            <div style={{ marginTop: 8, maxHeight: 220, overflowY: 'auto', borderTop: '1px solid rgba(27,25,20,.2)' }}>
              {found.length === 0 && <p style={{ margin: '6px 0 0', fontSize: 14, color: '#45403a' }}>No episodes match.</p>}
              {found.slice(0, 12).map(e => (
                <button key={e.id} type="button" className="ink2" style={{ display: 'block', borderBottom: 0, padding: '8px 0', fontSize: 16, width: '100%', textAlign: 'left' }} onClick={() => onPlay(e)}>
                  {e.title}<span style={{ color: '#45403a', fontWeight: 500 }}> · {e.showName}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div role="group" aria-label="Kinds of show" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          {Object.entries(CATEGORY_COLORS).map(([label, c]) => (
            <button key={label} type="button" aria-pressed={cat === label} onClick={() => { click('switch'); setCat(cat === label ? '' : label) }}
                    style={{ height: 36, padding: '0 14px', border: 0, borderRadius: '6px 6px 0 0', cursor: 'pointer', font: "700 15px 'Barlow Semi Condensed', sans-serif", color: '#fff',
                      background: `color-mix(in srgb, ${c} 70%, #000)`, boxShadow: cat === label ? '0 0 0 3px #f2c94c' : '0 2px 3px rgba(0,0,0,.35)', opacity: cat && cat !== label ? 0.6 : 1 }}>{label}</button>
          ))}
        </div>
      </Bay>
      {rows.length === 0 && <Bay><div className="paper">No shows match.</div></Bay>}
      {rows.map((r, ri) => (
        <Bay key={ri} label={ri === 0 ? 'All shows' : undefined}>
          <div className="sleeves">
            {r.map((s, i) => (
              <button key={s.id} type="button" className="lean2" onClick={() => { click('switch'); setSheet(s) }} aria-label={`${s.name}: episodes`}
                      style={{ border: 0, padding: 0, background: 'none', transform: `perspective(900px) rotateX(${[6, 4, 7, 5, 4, 6][i]}deg) rotate(${[-0.8, 0.9, -0.4, 0.6, -1.1, 0.5][i]}deg)` }}>
                <span className="cover" style={{ background: s.category ? catColor(s.category) : '#1d6b4a' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {s.artworkURL && <img src={s.artworkURL} alt="" />}
                  {s.category && <span className="cat" style={{ background: `color-mix(in srgb, ${catColor(s.category)} 70%, #000)` }}>{s.category}</span>}
                  <span className="nm">{s.name}</span>
                </span>
              </button>
            ))}
          </div>
        </Bay>
      ))}
      {sheet && <ShowSheet show={sheet} onClose={() => setSheet(null)} />}
    </ColumnShell>
  )
}

function ShowSheet({ show, onClose }: { show: RoomShow; onClose: () => void }) {
  const [eps, setEps] = useState<{ id: string; title: string }[] | null>(null)
  useEffect(() => {
    let live = true
    getEpisodesByShow(show.id).then(r => { if (live) setEps(r.map(e => ({ id: e.id, title: String(e.title ?? 'Episode') }))) })
    return () => { live = false }
  }, [show.id])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="sheetm" onClick={onClose}>
      <div className="paper" role="dialog" aria-modal="true" aria-label={show.name} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {show.artworkURL && <img src={show.artworkURL} alt="" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 2 }} />}
          <div style={{ flex: 1 }}>
            <h2>{show.name}</h2>
            <div style={{ fontSize: 15, color: '#45403a' }}>{[show.hostNames?.join(' and '), show.category].filter(Boolean).join(' · ') || 'Babson Radio'}</div>
          </div>
          <button type="button" className="ink2" onClick={onClose} aria-label="Close">Close</button>
        </div>
        {show.description && <p style={{ margin: '10px 0' }}>{show.description}</p>}
        {eps === null && <p style={{ color: '#45403a' }}>Loading the episodes…</p>}
        {eps?.length === 0 && <p style={{ color: '#45403a' }}>No episodes yet.</p>}
        {eps?.map((e, i) => (
          <div key={e.id} style={{ display: 'grid', gridTemplateColumns: '24px 1fr auto', gap: 8, padding: '8px 0', borderTop: '1px solid rgba(27,25,20,.18)' }}>
            <span style={{ color: '#4f4a42' }}>{i + 1}</span><span style={{ fontWeight: 600 }}>{e.title}</span>
            <Link href={`/shows/${show.slug}#${e.id}`} className="ink2">Play</Link>
          </div>
        ))}
        <Link href={`/shows/${show.slug}`} className="holder alu" style={{ display: 'inline-grid', marginTop: 12 }}><span>See the show</span></Link>
      </div>
    </div>
  )
}
