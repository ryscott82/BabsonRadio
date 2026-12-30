'use client'

import { sleeveSpots, catColor, PLACEHOLDER_BGS } from './geometry'
import { useState } from 'react'
import { useRoom, type RoomShow } from './RoomShell'
import { useAlbums } from './useAlbums'
import AlbumSleeve from './AlbumSleeve'
import type { AlbumCard } from '@/lib/albumPicks'
import { click } from './sound'

export interface SleeveItem { key: string; show: RoomShow | null; bg: string; blank?: boolean }

/** Up to `n` sleeves: the real shows first (featured ones first), then plain sleeves for shows to come, and a white label to say "your show here" last. */
export function featuredItems(shows: RoomShow[], n: number, white = true): SleeveItem[] {
  const real = shows.slice(0, white ? n - 1 : n).map(s => ({ key: 'f-' + s.id, show: s, bg: s.category ? catColor(s.category) : '#1d6b4a' }))
  const out: SleeveItem[] = [...real]
  let i = 0
  while (out.length < (white ? n - 1 : n)) out.push({ key: 'p-' + i, show: null, bg: PLACEHOLDER_BGS[i++ % PLACEHOLDER_BGS.length], blank: true })
  if (white) out.push({ key: 'white', show: null, bg: '#ece6d6' })
  return out
}

/** 12" sleeves standing three to a shelf, from `firstRow` down. Click one to take it off the shelf. */
export default function Sleeves({ items, firstRow, dim }: { items: SleeveItem[]; firstRow: number; dim?: (s: SleeveItem) => boolean }) {
  const { L, pop, take } = useRoom()
  const spots = sleeveSpots(L, items.length, firstRow)
  // No blank records (Ryan, Dec 28): the spare places hold real albums from the station's music; click one for its sleeve.
  const blanks = items.filter(it => it.blank).length
  const albums = useAlbums(blanks ? 24 : 0)
  const [open, setOpen] = useState<AlbumCard | null>(null)
  let bi = 0
  return (
    <>
      {items.map((it, i) => {
        const p = spots[i], s = it.show
        const al = it.blank ? albums?.[bi++] : undefined
        if (al) return (
          <div key={it.key} className={`lean2${dim?.(it) ? ' dim' : ''}`}
               style={{ left: p.x, top: p.y, width: p.s, height: p.s, transform: `perspective(1400px) rotateX(${p.lean}deg)` }}>
            <button type="button" className="cover" style={{ background: it.bg }} aria-label={`${al.album} by ${al.artist}: album info`} onClick={() => { click('switch'); setOpen(al) }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={al.art.replace(/\d+x\d+bb/, '600x600bb')} alt="" loading="lazy" />
            </button>
          </div>
        )
        const white = !s && !it.blank
        return (
          <div key={it.key} className={`lean2${pop?.key === it.key ? ' gone' : ''}${dim?.(it) ? ' dim' : ''}`}
               style={{ left: p.x, top: p.y, width: p.s, height: p.s, transform: `perspective(1400px) rotateX(${p.lean}deg)` }}>
            <button type="button" className="cover" style={{ background: it.bg }}
                    aria-label={s ? `${s.name}: take it off the shelf` : 'Your show here: how to host a show'}
                    onClick={() => take({ key: it.key, show: s, bg: s ? it.bg : '#ece6d6', x: p.x + 40, y: p.y - 30 })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s?.artworkURL && <img src={s.artworkURL} alt="" />}
              {white && <span className="wlabel"><span className="hand">Your show here</span><span className="hole" /><span className="hand2">Ask about hosting</span></span>}
              {s && s.category && L.isLib && <span className="cat" style={{ background: `color-mix(in srgb, ${catColor(s.category)} 70%, #000)` }}>{s.category}</span>}
              {s && <span className="nm">{s.name}</span>}
            </button>
          </div>
        )
      })}
      {open && <AlbumSleeve np={{ artist: open.artist, album: open.album, title: '' }} art={open.art} onClose={() => setOpen(null)} />}
    </>
  )
}
