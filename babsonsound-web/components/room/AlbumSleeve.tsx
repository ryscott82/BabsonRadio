'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { lengthText, sameTrack, type AlbumInfo, type AlbumTrack } from '@/lib/albumInfo'
import { useArtVivid } from '@/lib/artColor'
import type { NowPlaying } from '@/lib/nowplaying'

// The sleeve that opens when you click the album cover (v2, Ryan Dec 28; mockups in album-sleeve/v2):
//  - wide screens: an open record, two large square panels. Left: the cover, the facts, Apple Music / Spotify and the credits for the whole album.
//    Right: side A, every track with its producer; the playing track (or the one you tap) opens to show who played, produced and wrote it.
//  - phones: a paper sleeve with two pages, Tracks and Credits, switched with the tabs or a swipe.
//  - the cover and title show at once; details fill in (saved album info comes back instantly, a first open asks iTunes and saves it for everyone).
//  - opening is four beats in about 1.2 s (lift, open, record slides out, words appear); reduced motion just fades.
// Layout knobs live in room.css under ".als" so the panels are easy to resize once Ryan has reviewed the mockups.

const enc = encodeURIComponent

function hsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  const h = d === 0 ? 0 : (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60
  return [h, s, l]
}
const luma = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 }

/** The sleeve's paint from a cover: its background color and main colors become a soft diagonal gradient; the ink is dark or light, whichever reads. */
export function sleevePaint(bg: string, colors: string[]): CSSProperties {
  const base = /^#[0-9a-f]{6}$/i.test(bg) ? bg : colors[0] || '#1f4a34'
  const mix = (a: string, b: string, p: number) => `color-mix(in srgb, ${a} ${p}%, ${b})`
  const c1 = colors[0] || base, c2 = colors[1] || colors[0] || base
  const [h] = hsl(base)
  const a = mix(base, '#ffffff', 100), b = mix(c1, base, 38), c = mix(c2, base, 34)
  const light = luma(base) > 0.58
  const ink = light ? '#1d1b17' : '#ffffff'
  void h
  return { ['--sa' as string]: a, ['--sb' as string]: b, ['--sc' as string]: c, ['--ink' as string]: ink, ['--ink-soft' as string]: light ? 'rgba(29,27,23,.72)' : 'rgba(255,255,255,.78)', ['--ink-line' as string]: light ? 'rgba(29,27,23,.2)' : 'rgba(255,255,255,.22)', ['--ink-hi' as string]: light ? 'rgba(29,27,23,.1)' : 'rgba(255,255,255,.14)' }
}

/** What the sleeve needs to know: the playing song, or just an album picked from the shelf or the Albums tab (title empty). */
export type SleeveSong = Pick<NowPlaying, 'artist' | 'album' | 'title'>

function useAlbum(np: SleeveSong | null) {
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

type Row = [string, string]

/** The credits for the whole album as label/value rows (Performed by, Produced by, Written by, Engineered by, Label). */
function albumRows(info: AlbumInfo): Row[] {
  const rows: Row[] = []
  if (info.musicians.length) rows.push(['Performed by', info.musicians.map(m => (m.roles.length ? `${m.name} (${m.roles.join(', ')})` : m.name)).join(', ')])
  if (info.producers.length) rows.push(['Produced by', info.producers.join(', ')])
  if (info.writers.length) rows.push(['Written by', info.writers.join(', ')])
  if (info.engineers.length) rows.push(['Engineered by', info.engineers.join(', ')])
  if (info.label) rows.push(['Label', info.label])
  return rows
}

/** Who made one track: its own credits where the file has them, else the album's producers. */
function trackRows(t: AlbumTrack, info: AlbumInfo): Row[] {
  const rows: Row[] = []
  for (const c of t.credits ?? []) rows.push([c.roles.length ? c.roles.map(r => r[0]!.toUpperCase() + r.slice(1)).join(', ') : 'Plays', c.name])
  const prod = t.producers?.length ? t.producers : info.producers
  if (prod.length) rows.push(['Producer', prod.join(', ')])
  if (t.writers?.length) rows.push(['Writer', t.writers.join(', ')])
  return rows
}
const producerOf = (t: AlbumTrack, info: AlbumInfo) => (t.producers?.length ? t.producers : info.producers).join(', ')

function Skeleton({ n }: { n: number }) {
  return <>{Array.from({ length: n }, (_, i) => <li key={i} className="als-sk"><span className="n">{i + 1}</span><span className="t"><i style={{ width: `${48 + ((i * 37) % 40)}%` }} /></span><span /></li>)}</>
}

function CreditTable({ rows }: { rows: Row[] }) {
  return <dl className="als-ct">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
}

function Chips({ rows }: { rows: Row[] }) {
  // the phone's credits page: one heading per role, the names as chips
  const by = new Map<string, string[]>()
  for (const [k, v] of rows) by.set(k, [...(by.get(k) ?? []), ...v.split(/,\s*(?![^()]*\))/)])
  return <div className="als-chips">{[...by].map(([k, vs]) => <section key={k}><h4>{k}</h4><p>{vs.map(v => <span key={v}>{v}</span>)}</p></section>)}</div>
}

export default function AlbumSleeve({ np, art, onClose }: { np: SleeveSong | null; art: string; onClose: () => void }) {
  const { info, done } = useAlbum(np)
  const [tab, setTab] = useState<'tracks' | 'credits'>('tracks')
  const [picked, setPicked] = useState<number | null>(null)
  const [all, setAll] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  // The inside of the sleeve is painted from the cover itself (Ryan, Dec 15): its background color blended toward its main colors, like the printed inside of a real gatefold.
  const { colors, bg } = useArtVivid(art || undefined)
  const paint = sleevePaint(bg, colors)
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
  const mins = info ? Math.round(info.tracks.reduce((a, t) => a + t.length, 0) / 60) : 0
  const facts = [info?.year, info?.genre, info && info.tracks.length ? `${info.tracks.length} tracks` : '', mins > 0 ? `${mins} min` : ''].filter(Boolean).join(' · ')
  const apple = info?.appleMusic || `https://music.apple.com/us/search?term=${enc(`${artist} ${album}`)}`
  const spotify = info?.spotify || `https://open.spotify.com/search/${enc(`${artist} ${album}`)}`
  const playing = info?.tracks.find(t => !!np?.title && sameTrack(np.title, t.title)) ?? null
  const openN = picked ?? playing?.n ?? null
  const openTrack = info?.tracks.find(t => t.n === openN) ?? null
  const SHOWN = 6
  const list = info ? (all || info.tracks.length <= SHOWN + 1 ? info.tracks : info.tracks.slice(0, SHOWN)) : []
  const rows = info ? albumRows(info) : []
  const tracks = (
    <ol className="als-tracks">
      {list.map(t => {
        const on = playing?.n === t.n, open = openN === t.n, who = info ? trackRows(t, info) : [], prod = info ? producerOf(t, info) : ''
        return (
          <li key={t.n} className={`${on ? 'on' : ''}${open ? ' open' : ''}`} aria-current={on ? 'true' : undefined}>
            <button type="button" onClick={() => setPicked(open && picked !== null ? -1 : t.n)} aria-expanded={open}>
              <span className="n">{on ? <i className="als-eq"><u /><u /><u /></i> : t.n}</span>
              <span className="t">{t.title}{on && <small className="now"> now playing</small>}
                {open && who.length > 0
                  ? <span className="who">{who.map(([k, v]) => <span key={k + v}><b>{k}</b> {v}</span>)}</span>
                  : prod ? <small>{`Produced by ${prod}`}</small> : null}
              </span>
              <span className="l">{lengthText(t.length)}</span>
            </button>
          </li>
        )
      })}
      {!info && !done && <Skeleton n={4} />}
      {!info && done && <li className="als-none">The track list for this album is not available right now.</li>}
      {info && !all && info.tracks.length > SHOWN + 1 && <li className="als-more"><button type="button" onClick={() => setAll(true)}>Show all {info.tracks.length} tracks</button></li>}
    </ol>
  )
  const buttons = <div className="als-btns"><a className="als-btn" href={apple} target="_blank" rel="noopener noreferrer">Apple Music</a><a className="als-btn" href={spotify} target="_blank" rel="noopener noreferrer">Spotify</a></div>
  const credits = !info
    ? <p className="als-none">{done ? 'Credits are not available yet.' : 'Looking up credits…'}</p>
    : openTrack && trackRows(openTrack, info).length
      ? <><p className="als-kick">{openTrack.title}{openTrack.length ? ` · ${lengthText(openTrack.length)}` : ''}</p><Chips rows={trackRows(openTrack, info)} />{rows.length > 0 && <><p className="als-kick">Whole album</p><Chips rows={rows} /></>}</>
      : rows.length ? <Chips rows={rows} /> : <p className="als-none">Full credits for this album are coming soon.</p>
  return createPortal(
    <div className="als" style={{ ...paint, ['--label' as string]: `url(${cover})` }} role="dialog" aria-modal="true" aria-label={`${album} by ${artist}`} onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <button ref={closeRef} type="button" className="als-x" onClick={onClose}>Put it back ×</button>
      <div className="als-disc" aria-hidden />
      <div className="als-gf"
           onTouchStart={e => { const t = e.touches[0]; swipe.current = t ? { x: t.clientX, y: t.clientY } : null }}
           onTouchEnd={e => {
             const s = swipe.current, t = e.changedTouches[0]; swipe.current = null
             if (!s || !t) return
             const dx = t.clientX - s.x, dy = t.clientY - s.y
             if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) setTab(dx < 0 ? 'credits' : 'tracks') // swipe like turning the sleeve over
           }}>
        <section className="als-p als-l">
          <div className="als-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="als-cover" src={cover} alt="" />
            <div className="als-id">
              <span className="als-kind">Album</span>
              <h2>{album}</h2>
              <p className="als-meta">{artist}</p>
              {facts ? <p className="als-meta">{facts}</p> : !done && <p className="als-meta"><i className="als-bar" /></p>}
              <div className="als-wide">{buttons}</div>
            </div>
          </div>
          <div className="als-wide als-albumcred">
            <h3>Credits for the whole album</h3>
            {info ? (rows.length ? <CreditTable rows={rows} /> : <p className="als-none">Full credits for this album are coming soon.</p>)
              : done ? <p className="als-none">Credits are not available yet.</p> : <><i className="als-bar" /><i className="als-bar" style={{ width: '80%' }} /><i className="als-bar" style={{ width: '50%' }} /></>}
          </div>
        </section>
        <section className="als-p als-r">
          <div className="als-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'tracks'} onClick={() => setTab('tracks')}>Tracks</button>
            <button type="button" role="tab" aria-selected={tab === 'credits'} onClick={() => setTab('credits')}>Credits</button>
          </div>
          <h3 className="als-side">Side A · tap a track for who played and produced it</h3>
          <div className={`als-scroll als-page-${tab}`}>
            <div className="als-pg als-pg-t">{tracks}</div>
            <div className="als-pg als-pg-c">{credits}</div>
          </div>
          <div className="als-narrow">{buttons}</div>
        </section>
      </div>
    </div>,
    document.body,
  )
}
