'use client'

import { useState } from 'react'
import type { AlbumCard } from '@/lib/albumPicks'
import AlbumSleeve from './AlbumSleeve'
import { useAlbums } from './useAlbums'
import { click } from './sound'

/** The Library's Albums tab: albums from the station's music to learn more about (not played on demand). Tap one for its sleeve. */
export default function AlbumsList({ q, max = 60, height = 260 }: { q: string; max?: number; height?: number }) {
  const all = useAlbums()
  const [open, setOpen] = useState<AlbumCard | null>(null)
  const needle = q.trim().toLowerCase()
  const list = (all ?? []).filter(a => !needle || `${a.artist} ${a.album}`.toLowerCase().includes(needle))
  const liked = list.some(a => a.why === 'liked')
  return (
    <div>
      <p style={{ margin: '8px 0 6px', fontSize: 14, fontWeight: 600, color: '#45403a' }}>
        {!all ? 'Finding albums…' : list.length === 0 ? 'No albums match.' : liked ? 'From artists you rated, then more from the station' : 'Albums from the music we play. Open one for its tracks and who made it.'}
      </p>
      <div style={{ maxHeight: height, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 10 }}>
        {list.slice(0, max).map(a => (
          <button key={a.key} type="button" onClick={() => { click('switch'); setOpen(a) }} aria-label={`${a.album} by ${a.artist}`}
                  style={{ border: 0, padding: 0, background: 'none', cursor: 'pointer', textAlign: 'left', color: 'inherit' }}>
            <span style={{ display: 'block', aspectRatio: '1', borderRadius: 3, overflow: 'hidden', background: '#2a2722', boxShadow: '0 3px 6px rgba(0,0,0,.35)' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {a.art ? <img src={a.art.replace(/\d+x\d+bb/, '300x300bb')} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                : <span style={{ display: 'grid', placeItems: 'center', height: '100%', padding: 6, color: '#f2efe8', font: "700 13px/1.1 'Barlow Semi Condensed', sans-serif", textAlign: 'center' }}>{a.album}</span>}
            </span>
            <span style={{ display: 'block', marginTop: 4, fontSize: 13, fontWeight: 700, lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.album}</span>
            <span style={{ display: 'block', fontSize: 12, fontWeight: 500, color: '#45403a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.artist}{a.year ? ` · ${a.year}` : ''}</span>
          </button>
        ))}
      </div>
      {open && <AlbumSleeve np={{ artist: open.artist, album: open.album, title: '' }} art={open.art} onClose={() => setOpen(null)} />}
    </div>
  )
}
