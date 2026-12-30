'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { apiGet } from '@/lib/auth'
import { PlayerDialog, type Ep } from '@/components/EpisodeRow'
import RoomShell, { useRoom, type RoomShow } from './RoomShell'
import ColumnShell, { Bay } from './ColumnShell'
import { useRoomWide } from '@/lib/useRoomWide'
import { catColor } from './geometry'
import Sleeves, { featuredItems, type SleeveItem } from './Sleeves'
import { CATEGORY_COLORS } from './geometry'
import { click } from './sound'
import Gatefold from './Gatefold'
import AlbumsList from './AlbumsList'
import AlbumSleeve from './AlbumSleeve'
import { useAlbums } from './useAlbums'
import type { AlbumCard } from '@/lib/albumPicks'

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
  // The search bar runs across the whole top shelf; the short category dividers stand below it (Ryan, Dec 13).
  const x = L.pX(L.cx0 + 30, 40), w = L.pX(L.cx0 + L.cw - 30, 40) - x, y = L.rowsC[0][0] + 26
  const line = cat ? `${count} ${count === 1 ? 'show' : 'shows'} in ${cat}` : q.trim() ? `${count} ${count === 1 ? 'show' : 'shows'} match` : `${shows.length} ${shows.length === 1 ? 'show' : 'shows'} on the shelf`
  const [albums, setAlbums] = useState(false)
  // z 14 keeps it under the light map (z 16), so the room's light falls on it like the other paper (Ryan, Dec 28).
  return (
    <div className="searchcard" style={{ left: x, top: y, width: w, zIndex: 14 }}>
      <LibTabs albums={albums} setAlbums={setAlbums} />
      <label style={{ display: 'block', fontSize: 15, fontWeight: 700, marginBottom: 4 }} htmlFor="libsearch">{albums ? 'Find an album' : hasLibraryAccess ? 'Find a show or episode' : 'Find a show'}</label>
      <SearchField id="libsearch" q={q} setQ={setQ} />
      {albums ? <AlbumsList q={q} height={300} /> : <div style={{ marginTop: 10, fontSize: 14, fontWeight: 600, color: '#45403a' }}>{line}</div>}
      {!albums && found && (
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

/** Shows or Albums (Ryan, Dec 28: "a separate Albums tab" to learn about the music, not to play it). */
function LibTabs({ albums, setAlbums }: { albums: boolean; setAlbums: (v: boolean) => void }) {
  const tab = (on: boolean, label: string, v: boolean) => (
    <button type="button" role="tab" aria-selected={on} onClick={() => { click('switch'); setAlbums(v) }}
            style={{ border: 0, borderBottom: on ? '3px solid #0b6b47' : '3px solid transparent', background: 'none', padding: '2px 2px 4px', marginRight: 16, cursor: 'pointer', font: "700 16px 'Barlow Semi Condensed', sans-serif", color: on ? '#1b1914' : '#45403a' }}>{label}</button>
  )
  return <div role="tablist" aria-label="Library" style={{ display: 'flex', marginBottom: 8 }}>{tab(!albums, 'Shows', false)}{tab(albums, 'Albums', true)}</div>
}

function Dividers({ cat, setCat }: { cat: string; setCat: (c: string) => void }) {
  const { L } = useRoom()
  const fy = L.rowsC[0][0] + L.rowsC[0][1], slot = (L.cw - 60) / 5
  return (
    <>
      {Object.entries(CATEGORY_COLORS).map(([label, c], i) => {
        const on = cat === label
        return (
          <button key={label} type="button" className={`divider short${on ? ' on' : ''}`} aria-pressed={on}
                  style={{ left: L.pX(L.cx0 + 30 + i * slot, 120), width: L.pX(L.cx0 + 30 + (i + 1) * slot, 120) - L.pX(L.cx0 + 30 + i * slot, 120) - 8, top: L.baseY(fy, 120) - 112, ['--c' as string]: c }}
                  onClick={() => { click('switch'); setCat(on ? '' : label) }}>
            <span className="tab cat-tile" style={{ backgroundColor: c, color: '#fff', textShadow: 'none' }}>{label}</span>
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
  const [albums, setAlbums] = useState(false)
  const list = shows.filter(s => match({ key: s.id, show: s, bg: '' }))
  const searching = q.trim().length > 0
  // At least two shelves of six, like the desktop shelf: real shows first, then blank sleeves and the white "Your show here".
  const shelf = featuredItems(list, Math.max(12, Math.ceil((list.length + 1) / 6) * 6))
  const rows: SleeveItem[][] = []
  for (let i = 0; i < shelf.length; i += 6) rows.push(shelf.slice(i, i + 6))
  // Real albums in the spare places, like the desktop shelf (no blank records).
  const shelfAlbums = useAlbums(shelf.filter(f => f.blank).length ? 24 : 0)
  const [albumOpen, setAlbumOpen] = useState<AlbumCard | null>(null)
  const blankIndex = new Map(shelf.filter(f => f.blank).map((f, i) => [f.key, i]))
  return (
    <ColumnShell>
      <Bay>
        <div className="searchcard flow" style={{ width: '100%' }}>
          <LibTabs albums={albums} setAlbums={setAlbums} />
          <label style={{ display: 'block', fontSize: 16, fontWeight: 700, marginBottom: 4 }} htmlFor="libsearch-m">{albums ? 'Find an album' : hasLibraryAccess ? 'Find a show or episode' : 'Find a show'}</label>
          <SearchField id="libsearch-m" q={q} setQ={setQ} />
          {albums ? <AlbumsList q={q} height={520} max={120} /> : <div style={{ marginTop: 8, fontSize: 14, fontWeight: 600, color: '#45403a' }}>{list.length} {list.length === 1 ? 'show' : 'shows'}{cat ? ` in ${cat}` : ''}</div>}
          {!albums && found && (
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
            <button key={label} type="button" className="cat-tile" aria-pressed={cat === label} onClick={() => { click('switch'); setCat(cat === label ? '' : label) }}
                    style={{ height: 40, padding: '0 14px', border: 0, borderRadius: '6px 6px 0 0', cursor: 'pointer', font: "700 19px 'Barlow Semi Condensed', sans-serif", color: '#fff',
                      backgroundColor: c, boxShadow: cat === label ? '0 0 0 3px #f2c94c' : '0 2px 3px rgba(0,0,0,.35)', opacity: cat && cat !== label ? 0.6 : 1 }}>{label}</button>
          ))}
        </div>
      </Bay>
      {searching ? (
        // A search answers in text: the shows that match, then (above, in the search card) the episodes
        <Bay>
          <div className="paper">
            {list.length === 0 ? <p style={{ margin: 0 }}>No shows match. Try another word.</p> : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {list.map(s => (
                  <li key={s.id}>
                    <button type="button" className="ink2" style={{ display: 'block', width: '100%', textAlign: 'left', borderBottom: 0, padding: '8px 0', fontSize: 17 }} onClick={() => { click('switch'); setSheet(s) }}>
                      {s.name}{s.category && <span style={{ color: '#45403a', fontWeight: 500 }}> · {s.category}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Bay>
      ) : rows.map((r, ri) => (
        // No search: the shelf of records, filled out with blank sleeves and a "Your show here" so it never stands empty
        <Bay key={ri} label={ri === 0 ? (cat ? `${cat} shows` : 'All shows') : undefined}>
          <div className="sleeves">
            {r.map((f, i) => f.show ? (
              <button key={f.key} type="button" className="lean2" onClick={() => { click('switch'); setSheet(f.show) }} aria-label={`${f.show.name}: episodes`}
                      style={{ border: 0, padding: 0, background: 'none', transform: `perspective(900px) rotateX(${[6, 4, 7, 5, 4, 6][i]}deg)` }}>
                <span className="cover" style={{ background: f.bg }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {f.show.artworkURL && <img src={f.show.artworkURL} alt="" />}
                  {f.show.category && <span className="cat" style={{ background: `color-mix(in srgb, ${catColor(f.show.category)} 70%, #000)` }}>{f.show.category}</span>}
                  <span className="nm">{f.show.name}</span>
                </span>
              </button>
            ) : f.blank && !searching && shelfAlbums?.[blankIndex.get(f.key) ?? -1] ? (() => {
              const al = shelfAlbums[blankIndex.get(f.key)!]
              return (
                <button key={f.key} type="button" className="lean2" onClick={() => { click('switch'); setAlbumOpen(al) }} aria-label={`${al.album} by ${al.artist}: album info`}
                        style={{ border: 0, padding: 0, background: 'none', transform: `perspective(900px) rotateX(${[6, 4, 7, 5, 4, 6][i]}deg)` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <span className="cover" style={{ background: f.bg }}><img src={al.art.replace(/\d+x\d+bb/, '300x300bb')} alt="" loading="lazy" /></span>
                </button>
              )
            })() : f.blank ? (
              <span key={f.key} className="lean2" aria-hidden style={{ transform: `perspective(900px) rotateX(${[6, 4, 7, 5, 4, 6][i]}deg)` }}><span className="cover" style={{ background: f.bg }} /></span>
            ) : (
              <Link key={f.key} href="/profile" className="lean2" aria-label="Your show here: how to host a show" style={{ transform: `perspective(900px) rotateX(${[6, 4, 7, 5, 4, 6][i]}deg)` }}>
                <span className="cover" style={{ background: f.bg }}><span className="wlabel"><span className="hand">Your show here</span><span className="hole" /><span className="hand2">Ask about hosting</span></span></span>
              </Link>
            ))}
          </div>
        </Bay>
      ))}
      {sheet && <ShowSheet show={sheet} onClose={() => setSheet(null)} />}
      {albumOpen && <AlbumSleeve np={{ artist: albumOpen.artist, album: albumOpen.album, title: '' }} art={albumOpen.art} onClose={() => setAlbumOpen(null)} />}
    </ColumnShell>
  )
}

function ShowSheet({ show, onClose }: { show: RoomShow; onClose: () => void }) {
  return <Gatefold show={show} bg={show.category ? catColor(show.category) : '#1d6b4a'} onClose={onClose} />
}
