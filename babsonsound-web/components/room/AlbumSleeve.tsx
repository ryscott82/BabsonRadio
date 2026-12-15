'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { lengthText, sameTrack, type AlbumInfo } from '@/lib/albumInfo'
import type { NowPlaying } from '@/lib/nowplaying'

// The sleeve that opens when you click the album cover (Ryan, Dec 15; design from the album sleeve mockups, option A on a wide screen, B on a phone):
// the cover and facts with Apple Music / Spotify buttons, the track list with the playing track marked, and the credits (producers, musicians...).
// Info comes from /api/album (data/album-credits.json plus iTunes). While it loads or when there is none, the sleeve still shows what is known.

const enc = encodeURIComponent

function useAlbum(np: NowPlaying | null) {
  const [state, setState] = useState<{ key: string; info: AlbumInfo | null; done: boolean }>({ key: '', info: null, done: false })
  const key = np ? `${np.artist}|${np.album}` : ''
  useEffect(() => {
    if (!np?.album) return
    let alive = true
    fetch(`/api/album?artist=${enc(np.artist)}&album=${enc(np.album)}&title=${enc(np.title)}`).then(r => (r.ok ? r.json() : null))
      .then(d => { if (alive) setState({ key, info: d?.info ?? null, done: true }) }).catch(() => { if (alive) setState({ key, info: null, done: true }) })
    return () => { alive = false }
  }, [key, np?.album, np?.artist]) // eslint-disable-line react-hooks/exhaustive-deps
  return state.key === key ? state : { key, info: null as AlbumInfo | null, done: !np?.album }
}

function Credits({ info }: { info: AlbumInfo }) {
  const rows: [string, string][] = []
  if (info.producers.length) rows.push(['Produced by', info.producers.join(', ')])
  if (info.writers.length) rows.push(['Written by', info.writers.join(', ')])
  if (info.engineers.length) rows.push(['Engineered by', info.engineers.join(', ')])
  if (info.label) rows.push(['Label', info.label])
  if (!rows.length && !info.musicians.length) return <p className="als-none">Full credits for this album are coming soon.</p>
  return (
    <div className="als-cred">
      {rows.map(([k, v]) => <p key={k}><b>{k}</b> {v}</p>)}
      {info.musicians.length > 0 && <>
        <h4>Musicians</h4>
        <ul>{info.musicians.map(m => <li key={m.name}><span>{m.name}</span>{m.roles.length > 0 && <em>{m.roles.join(', ')}</em>}</li>)}</ul>
      </>}
      {info.source && <small>Source: {info.source}</small>}
    </div>
  )
}

export default function AlbumSleeve({ np, art, onClose }: { np: NowPlaying | null; art: string; onClose: () => void }) {
  const { info, done } = useAlbum(np)
  const [tab, setTab] = useState<'tracks' | 'credits'>('tracks')
  const closeRef = useRef<HTMLButtonElement>(null)
  // The sleeve's inside is the same wall as behind the cover: the room's own wall paint (the cover's background color in club mode).
  const [wall] = useState(() => {
    if (typeof document === 'undefined') return { club: false, color: '' }
    const room = document.querySelector('.room.club')
    return { club: !!room, color: room ? getComputedStyle(room).getPropertyValue('--wall').trim() : '' }
  })
  useEffect(() => {
    closeRef.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = prev }
  }, [onClose])
  if (typeof document === 'undefined') return null
  const artist = info?.artist || np?.artist || '', album = info?.album || np?.album || np?.title || 'Babson Radio'
  const cover = art || info?.art || '/room/default-cover.jpg'
  const facts = [artist, info?.year, info?.genre, info && info.tracks.length ? `${info.tracks.length} tracks` : ''].filter(Boolean).join(' · ')
  const apple = info?.appleMusic || `https://music.apple.com/us/search?term=${enc(`${artist} ${album}`)}`
  const spotify = info?.spotify || `https://open.spotify.com/search/${enc(`${artist} ${album}`)}`
  const tracks = (
    <ol className="als-tracks">
      {info?.tracks.map(t => {
        const on = !!np && sameTrack(np.title, t.title)
        return <li key={t.n} className={on ? 'on' : ''} aria-current={on ? 'true' : undefined}><span className="n">{on ? <i className="als-eq"><u /><u /><u /></i> : t.n}</span><span className="t">{t.title}</span><span className="l">{lengthText(t.length)}</span></li>
      })}
      {!info && <li className="als-none">{done ? 'The track list for this album is not available right now.' : 'Looking up the track list…'}</li>}
    </ol>
  )
  const buttons = <div className="als-btns"><a className="als-btn" href={apple} target="_blank" rel="noopener noreferrer">Apple Music</a><a className="als-btn" href={spotify} target="_blank" rel="noopener noreferrer">Spotify</a></div>
  return createPortal(
    <div className={`als${wall.club ? ' club' : ''}`} style={wall.color ? { ['--wall' as string]: wall.color } : undefined} role="dialog" aria-modal="true" aria-label={`${album} by ${artist}`} onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <button ref={closeRef} type="button" className="als-x" onClick={onClose}>Put it back ×</button>
      <div className="als-disc" aria-hidden />
      <div className="als-gf">
        <section className="als-p als-l">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="als-cover" src={cover} alt="" />
          <h2>{album}</h2>
          <p className="als-meta">{facts}</p>
          {info && info.source === 'iTunes' && !info.producers.length && <p className="als-meta als-soft">Credits coming soon</p>}
          {buttons}
        </section>
        <section className="als-p als-r">
          <div className="als-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'tracks'} onClick={() => setTab('tracks')}>Tracks</button>
            <button type="button" role="tab" aria-selected={tab === 'credits'} onClick={() => setTab('credits')}>Credits</button>
          </div>
          <div className="als-scroll">{tab === 'tracks' ? tracks : info ? <Credits info={info} /> : <p className="als-none">{done ? 'Credits are not available yet.' : 'Looking up credits…'}</p>}</div>
        </section>
      </div>
    </div>,
    document.body,
  )
}
