'use client'

import { shortTitle, shortArtist } from '@/lib/shortTrack'
import { PlantTint } from './PlantTint'
import AlbumSleeve from './AlbumSleeve'
import { useLoadedImage } from '@/lib/holdValue'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { useRoomWide } from '@/lib/useRoomWide'
import { useLiveAudio, type LiveAudio } from '@/components/useLiveAudio'
import PlayerDialogs from '@/components/PlayerDialogs'
import LiveShell from '@/components/LiveShell'
import { useLiveExtras } from '@/components/LiveExtras'
import EmojiGlyph from '@/components/EmojiGlyph'
import { useSkip } from '@/components/SkipButton'
import { useLiveBundle, useOverlay, noteMine } from '@/lib/liveStore'
import { voteView, type VoteView } from '@/lib/liveBundle'
import { UNITY, labelOf, gainOf } from '@/lib/volume'
import { useTape, toggleTape, seekTape, backToLive, setTapeVolume } from '@/lib/roomTape'
import { BACK_SEC, FORWARD_SEC } from '@/lib/episodePlayer'
import { setHeldMute, useLedSpectrum } from '@/lib/spectrum'
import { SpotLight, SpotWall } from './ClubSpot'

// the club spot for the trailing pothos on the home wall: a can right of its pot, aiming up and left
// The day picked on the wall calendar, shared with the Up next clipboard (null = today). A tiny store so the two stay in step wherever they sit.
let pickedDay: number | null = null
const pickListeners = new Set<() => void>()
function pickDay(n: number | null) { pickedDay = n; pickListeners.forEach(f => f()) }
function usePickedDay(): number | null {
  return useSyncExternalStore(cb => { pickListeners.add(cb); return () => { pickListeners.delete(cb) } }, () => pickedDay, () => null)
}
const HOUR = 3_600_000
// A stand-in schedule (Ryan, Dec 15) so the Up next board can be seen filled when the real schedule is empty or can't load. Set SAMPLE_UP_NEXT to false to turn it off.
const SAMPLE_UP_NEXT = true
function sampleItems(base: number, day: boolean): SchedItem[] {
  const d0 = new Date(base); d0.setMinutes(0, 0, 0)
  const rows: [string, 'auto' | 'weekly', string[]][] = [
    ['Study Hall Mix', 'auto', []], ['The Late Lounge', 'weekly', ['Maya']], ['Campus Spotlight', 'weekly', ['Jordan']],
    ['Snowed In Sessions', 'auto', []], ['Indie After Dark', 'weekly', ['Priya']], ['Overnight Ambient', 'auto', []],
  ]
  const start = day ? new Date(base).setHours(10, 0, 0, 0) : d0.getTime() + HOUR
  return rows.map(([title, source, hosts], i) => ({ id: `sample-${i}`, source, title, hosts, startAt: start + i * (day ? 2 : 1) * HOUR, endAt: start + (i + 1) * (day ? 2 : 1) * HOUR, showSlug: '', reminderKey: '' }))
}
const trailSpot = (p: { x: number; y: number }, bay: { top: number; l: number; r: number } = { top: 0, l: 0, r: 0 }) => ({ x: p.x, y: p.y, w: 290, src: '/room/pothos-trail.webp', fx: p.x + 221, fy: p.y + 156, dir: -1, group: 'b2', color: 'var(--c3)', ...bay } as const)
import type { NowPlaying } from '@/lib/nowplaying'
import RoomShell, { type RoomShow } from './RoomShell'
import ColumnShell, { Bay, Scaled } from './ColumnShell'
import Sleeves, { featuredItems } from './Sleeves'
import { bayBounds, homeSpots, roomLayout } from './geometry'
import { Arm3D, Pivot3D } from './Arm3D'
import { click, scratch } from './sound'

const COVER = '/room/default-cover.jpg' // the beaver sleeve: the cover whenever a track has no album art
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const LABELS: Record<string, string> = { '🔥': 'Fire', '❤️': 'Love', '❤': 'Love', '🦫': 'Beaver', '🤘': 'Rock', ':br:': 'Beaver' }

export interface SchedItem { id: string; source: 'weekly' | 'slot' | 'auto' | 'event'; title: string; hosts: string[]; startAt: number; endAt: number; showSlug: string; reminderKey: string; description?: string; category?: string; format?: string; imageUrl?: string }

/** The home page in the listening room. The live parts (the player, the poster, the clipboard) only run on wide windows. */
/**
 * Home in the listening room. Wide windows get the bookshelf, phones and tablets the column. The live parts (the player, the poster,
 * the clipboard) run on one of them only.
 */
export default function RoomHome({ shows }: { shows: RoomShow[] }) {
  const wide = useRoomWide()
  return (
    <div className="room-page">
      {wide ? <LiveShell><HomeLive shows={shows} /></LiveShell> : <RoomShell page="home" shows={shows} wall={<Sleeves items={featuredItems(shows, 6)} firstRow={2} />} />}
      {!wide && <LiveShell><HomeColumn shows={shows} /></LiveShell>}
    </div>
  )
}

/** What both layouts need: the stream, the needle cue and the schedule. */
function useHome() {
  const a = useLiveAudio()
  // The needle swings over as soon as Play is pressed, so it is on the record by the time the stream starts. It goes back if the stream never starts.
  const [cue, setCue] = useState(false)
  useEffect(() => {
    if (!cue) return
    if (a.isPlaying) { queueMicrotask(() => setCue(false)); return }
    const t = setTimeout(() => setCue(false), 12_000)
    return () => clearTimeout(t)
  }, [cue, a.isPlaying])
  const [items, setItems] = useState<SchedItem[] | null>(null)
  useEffect(() => {
    const load = () => apiGet<{ items: SchedItem[] }>('/api/schedule?days=30&back=14').then(r => setItems(r.items)).catch(() => setItems([]))
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 10 * 60_000)
    return () => clearInterval(t)
  }, [])
  // A recorded show on the turntable takes over from the live stream: its picture, its arm, its volume.
  const tape = useTape()
  useEffect(() => { setTapeVolume(gainOf(Math.min(a.level, UNITY))) }, [a.level])
  const armOn = a.isPlaying || a.isBuffering || cue || tape.playing || tape.buffering
  // The cover only changes when the next one has really loaded; if it never comes, the default shows after 12 s, so nothing blinks between songs.
  const wanted = useLoadedImage(tape.ep?.art || a.np?.art || '')
  return { a, cue, setCue, items, art: wanted || COVER, armOn }
}

function HomeLive({ shows }: { shows: RoomShow[] }) {
  const { a, cue, setCue, items, art, armOn } = useHome()
  const [albumOpen, setAlbumOpen] = useState(false)
  const L = useMemo(() => roomLayout('home'), [])
  const P = useMemo(() => homeSpots(L), [L])
  const np = a.np

  return (
    <>
      <RoomShell page="home" shows={shows} clear={{ x: P.tt.x, y: P.tt.y }}
        wall={<>
          <Poster np={np} a={a} x={P.poster.x} y={P.poster.y} />
          <Clipboard items={items} x={P.clip.x} y={P.clip.y} />
          <WallCalendar items={items} x={P.cal.x} y={P.cal.y} />
          <div className="lean2 openable" role="button" tabIndex={0} onClick={() => setAlbumOpen(true)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAlbumOpen(true) } }}
               style={{ left: P.sleeve.x, top: P.sleeve.y, width: P.sleeve.s, height: P.sleeve.s, transform: 'perspective(1400px) rotateX(6deg)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div className="cover" aria-label={np?.title ? `Open the album for ${np.title}` : 'Open the album'}><img src={art} alt="" /><i className="glint" /></div>
          </div>
          <Sleeves items={featuredItems(shows, 6)} firstRow={2} />
        </>}
        front={<>
          <SpotWall {...trailSpot(P.pothos, bayBounds(L, P.pothos.x + 221, P.pothos.y + 156))} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="plant" src="/room/pothos-trail.webp" alt="" style={{ left: P.pothos.x, top: P.pothos.y, width: 290 }} />
          <PlantTint src="/room/pothos-trail.webp" color="c3" dir={-1} group="b2" style={{ left: P.pothos.x, top: P.pothos.y, width: 290 }} />
          <SpotLight {...trailSpot(P.pothos, bayBounds(L, P.pothos.x + 221, P.pothos.y + 156))} />
          <div className="night-only"><span className="spec" style={{ left: P.spec.x, top: P.spec.y, width: 300, height: 8, background: 'radial-gradient(ellipse, color-mix(in srgb, var(--lc) 45%, transparent), transparent 70%)' }} /></div>
        </>}>
        <div className="rlid" style={{ left: P.lid.x, top: P.lid.y, height: P.lid.h }} />
        <Receiver a={a} x={P.rcv.x} y={P.rcv.y} cue={cue} onCue={setCue} />
        <Turntable a={a} art={art} x={P.tt.x} y={P.tt.y} h={P.tt.h} armOn={armOn} />
        <div className="pot pot-terra" style={{ left: P.pot1.x, top: P.pot1.y, width: 124, height: 96, borderRadius: '4px 4px 36% 36% / 4px 4px 26% 26%' }}><span className="rim" /></div>
      </RoomShell>
      <PlayerDialogs a={a} />
      {albumOpen && <AlbumSleeve np={np} art={art} onClose={() => setAlbumOpen(false)} />}
    </>
  )
}

/** Home on phones and tablets: the record player on the receiver, the poster and clipboard, the calendar, the featured shows. */
function HomeColumn({ shows }: { shows: RoomShow[] }) {
  const { a, cue, setCue, items, art, armOn } = useHome()
  const [albumOpen, setAlbumOpen] = useState(false)
  const feat = featuredItems(shows, 6)
  return (
    <>
      <ColumnShell>
        <Bay style={{ paddingTop: 22 }}>
          <div className="rigrow">
            <div className="lean2 flow sleevebox openable" role="button" tabIndex={0} onClick={() => setAlbumOpen(true)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAlbumOpen(true) } }} style={{ transform: 'perspective(1400px) rotateX(5deg)' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="cover" aria-label={a.np?.title ? `Open the album for ${a.np.title}` : 'Open the album'}><img src={art} alt="" /><i className="glint" /></div>
            </div>
            <div className="rigbox">
              <Scaled w={580} h={264}>
                <Turntable a={a} art={art} x={70} y={0} h={133} armOn={armOn} />
                <div className="rlid" style={{ left: 0, top: 133, height: 12 }} />
                <Receiver a={a} x={0} y={145} cue={cue} onCue={setCue} />
              </Scaled>
            </div>
          </div>
        </Bay>
        <Bay>
          <div className="grid2 two">
            <Poster np={a.np} a={a} flow />
            <Clipboard items={items} flow />
          </div>
        </Bay>
        <Bay><WallCalendar items={items} flow /></Bay>
        <Bay label="Featured shows">
          <div className="sleeves">
            {feat.map((f, i) => (
              <Link key={f.key} href={f.show ? `/shows/${f.show.slug}` : '/profile'} className="lean2" style={{ transform: `perspective(900px) rotateX(${[6, 4, 7, 5, 4, 6][i % 6]}deg)` }}
                    aria-label={f.show ? f.show.name : 'Your show here: how to host a show'}>
                <span className="cover" style={{ background: f.bg }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {f.show?.artworkURL && <img src={f.show.artworkURL} alt="" />}
                  {!f.show && !f.blank && <span className="wlabel"><span className="hand">Your show here</span><span className="hole" /><span className="hand2">Ask about hosting</span></span>}
                  {f.show && <span className="nm">{f.show.name}</span>}
                </span>
              </Link>
            ))}
          </div>
        </Bay>
        <Bay style={{ height: 230, display: 'flex', alignItems: 'flex-end', gap: 18 }}>
          <div style={{ position: 'relative', width: 120, height: '100%' }}>
            <div className="pot pot-blue" style={{ left: 12, bottom: 0, top: 'auto', width: 96, height: 74, borderRadius: '4px 4px 36% 36% / 4px 4px 26% 26%' }}><span className="rim" /></div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="plant" src="/room/pothos-small.webp" alt="" style={{ left: -40, top: 'calc(100% - 118px)', width: 200, zIndex: 3 }} />
            <PlantTint src="/room/pothos-small.webp" color="c1" style={{ left: -40, top: 'calc(100% - 118px)', width: 200, zIndex: 3 }} />
          </div>
          <LeaningRecs />
        </Bay>
      </ColumnShell>
      <PlayerDialogs a={a} />
      {albumOpen && <AlbumSleeve np={a.np} art={art} onClose={() => setAlbumOpen(false)} />}
    </>
  )
}

/** What the poster says about what is on: the song, or the show and its host. Same rules as the phone player. */
function nowLines(np: NowPlaying | null) {
  const hasSong = !!np?.configured && !!np.title
  const onAir = !!(np?.isLive || np?.isShow || np?.onAirManual)
  const musicShow = !!np?.isLive && np.mode === 'music'
  const showName = np?.showTitle || np?.blockTitle || ''
  const artist = !hasSong ? 'Babson College internet radio'
    : musicShow ? (np?.artist || '')
    : onAir && np?.showTitle && !np.showOnly ? `${np.showTitle}${np.streamer ? ` with ${np.streamer}` : ''}` : (np?.artist || 'Babson Radio')
  // the poster's corner label names what is on (Ryan, Dec 15): "Now playing: Christmas music", "On air: <show>"; no separate "until" line
  const block = !onAir && showName ? (/\s|music$/i.test(showName) ? showName : `${showName} music`) : ''
  const label = onAir ? (showName ? `On air: ${showName}` : 'On air') : block ? `Now playing: ${block}` : 'Now playing'
  return { hasSong, onAir, title: hasSong ? np!.title : 'Babson Radio', artist, album: hasSong && np?.album && !np.showOnly ? `From ${np.album}` : '', label }
}

function Poster({ np, a, x = 0, y = 0, flow = false }: { np: NowPlaying | null; a: LiveAudio; x?: number; y?: number; flow?: boolean }) {
  const ex = useLiveExtras()
  const tape = useTape()
  const tp = tape.ep
  const [copied, setCopied] = useState(false)
  const t = tp ? { hasSong: false, onAir: false, title: tp.title, artist: tp.showName || 'Babson Radio', album: '', label: 'Recorded show' } : nowLines(np)
  const [now, setNow] = useState(0)
  useEffect(() => { const tick = () => setNow(Date.now()); tick(); const i = setInterval(tick, 1000); return () => clearInterval(i) }, [])
  const dur = tp ? tape.len : np?.duration ?? 0
  const el = tp ? tape.cur : np && np.duration > 0 && now ? Math.min(np.duration, np.elapsed + Math.max(0, now - np.receivedAt) / 1000) : 0
  const pct = dur > 0 ? Math.min(100, (el / dur) * 100) : 0
  const [hit, setHit] = useState(-1)
  const ht = useRef<ReturnType<typeof setTimeout> | null>(null)
  const size = t.title.length <= 12 ? 46 : t.title.length <= 22 ? 36 : 28
  const q = encodeURIComponent([np?.title, np?.artist].filter(Boolean).join(' '))
  const links = !tp && t.hasSong && !np?.showOnly && !np?.isLive
  const emojis = ex.invisible ? [] : ex.emojis.slice(0, 4)
  return (
    <div className={`poster${flow ? ' flow' : ''}`} style={flow ? { width: '100%', transform: 'rotate(0.4deg)' } : { left: x, top: y, width: 296, transform: 'rotate(0.5deg)' }} aria-live="polite">
      <span className="tack" style={{ left: 8, top: 8 }} /><span className="tack" style={{ right: 8, top: 8 }} />
      <div className="head">
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700, padding: '0 10px' }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{t.label}</span>{t.label.length <= 16 && <span style={{ flexShrink: 0, marginLeft: 8 }}>Babson Radio</span>}</div>
        <h2 style={{ position: 'relative', margin: '8px 0 0', fontSize: size, fontWeight: 700, lineHeight: 0.95, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>{t.title}</h2>
      </div>
      <div className="body">
        <div style={{ fontSize: 21, fontWeight: 700, lineHeight: 1.1 }}>{t.artist}</div>
        {t.album && <div style={{ fontSize: 15, color: '#45403a', marginTop: 2 }}>{t.album}</div>}
        <div className="prog" style={{ marginTop: 12, height: tp ? 12 : 7, visibility: dur > 0 ? 'visible' : 'hidden', cursor: tp ? 'pointer' : undefined }}
             onClick={tp ? e => { const r = e.currentTarget.getBoundingClientRect(); seekTape(((e.clientX - r.left) / r.width) * tape.len) } : undefined}><i style={{ width: `${pct}%` }} /></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3, fontSize: 12, fontWeight: 600, color: '#45403a', visibility: dur > 0 ? 'visible' : 'hidden' }}><span>{mmss(el)}</span><span>{mmss(dur)}</span></div>
        {tp && (
          <div style={{ display: 'flex', gap: 14, marginTop: 6, fontSize: 15 }}>
            <button type="button" className="ink" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }} onClick={() => seekTape(tape.cur - BACK_SEC)}>Back {BACK_SEC}</button>
            <button type="button" className="ink" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }} onClick={() => seekTape(tape.cur + FORWARD_SEC)}>Forward {FORWARD_SEC}</button>
            <button type="button" className="ink" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }}
                    onClick={() => { const link = `${window.location.origin}/episode/${encodeURIComponent(tp.id)}`; navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 3000) }).catch(() => {}) }}>{copied ? 'Link copied' : 'Share'}</button>
            <button type="button" className="ink" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit', marginLeft: 'auto' }} onClick={backToLive}>Back to live</button>
          </div>
        )}
        {links && (
          <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
            <a className="ink" href={`https://music.apple.com/us/search?term=${q}`} target="_blank" rel="noopener noreferrer">Apple Music</a>
            <a className="ink" href={`https://open.spotify.com/search/${q}`} target="_blank" rel="noopener noreferrer">Spotify</a>
          </div>
        )}
        {!tp && np?.next && t.hasSong && <div className="note" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Next: {shortTitle(np.next.title)}{np.next.artist ? ` · ${shortArtist(np.next.artist)}` : ''}</div>}
        {!tp && a.previewing && <div className="note"><Link href="/auth" className="ink2">Sign in</Link> for reminders and friends.</div>}
        {!a.loading && !a.canListenLive && <div className="note">{a.user ? (a.isGuest ? 'Listening is unavailable. Try again.' : <>Verify your email to listen. <Link href="/auth" className="ink2">Continue</Link></>) : <>Sign in or <Link href="/auth?mode=create" className="ink2">create an account</Link> to listen.</>}</div>}
        {ex.invisible
          ? <div className="note">Reactions are off in Invisible mode.</div>
          : (
            <div className="tear" role="group" aria-label="Reactions">
              {emojis.map((e, i) => (
                <button key={e} type="button" className={hit === i ? 'hit' : ''} aria-label={`React ${LABELS[e] ?? e}`}
                        onClick={() => { setHit(-1); requestAnimationFrame(() => setHit(i)); if (ht.current) clearTimeout(ht.current); ht.current = setTimeout(() => setHit(-1), 650); void ex.react(e) }}>
                  <EmojiGlyph e={e} size="22px" /><span>{LABELS[e] ?? 'React'}</span>
                </button>
              ))}
            </div>
          )}
        {ex.msg && <div className="note">{ex.msg}</div>}
      </div>
    </div>
  )
}

/** The clipboard: what is on next, and the vote for the next hour of music. */
function Clipboard({ items, x = 0, y = 0, flow = false }: { items: SchedItem[] | null; x?: number; y?: number; flow?: boolean }) {
  const { user, loading } = useAuth()
  const live = useLiveBundle({ sections: ['vote'] })
  const [v, setV] = useOverlay<VoteView | null>(voteView(live.shared, live.me), live.version)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [now, setNow] = useState(0)
  useEffect(() => { const tick = () => setNow(Date.now()); tick(); const i = setInterval(tick, 60_000); return () => clearInterval(i) }, [])
  const picked = usePickedDay()
  const dn = new Date(now || 0)
  const other = picked !== null && !!now && picked !== dn.getDate()
  // Today: the next 3 hours of slots. Another day picked on the calendar: that day's slots, as many as fit on the board.
  const inWindow = (it: SchedItem) => {
    if (!now) return false
    if (other) { const sd = new Date(it.startAt); return sd.getFullYear() === dn.getFullYear() && sd.getMonth() === dn.getMonth() && sd.getDate() === picked }
    return it.endAt > now && it.startAt > now - 60_000 && it.startAt < now + 3 * HOUR
  }
  const pick = (list: SchedItem[]) => list.filter(inWindow).sort((p, q) => p.startAt - q.startAt).slice(0, other ? 6 : 3)
  // the stand-in schedule shows whenever the real one has nothing in the window (see SAMPLE_UP_NEXT)
  const real = pick(items ?? [])
  const next = real.length === 0 && items !== null && SAMPLE_UP_NEXT && !!now ? pick(sampleItems(other ? new Date(dn.getFullYear(), dn.getMonth(), picked!, 12).getTime() : now, other)) : real
  async function vote(label: string) {
    if (!v || busy) return
    click('switch'); setBusy(true); setMsg('')
    try { setV(await api<VoteView>('/api/vote', { genre: label })); noteMine({ vote: { myVote: label, canVote: true } }) }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Try again.') }
    setBusy(false)
  }
  return (
    <div className={`clipb${flow ? ' flow' : ''}`} style={flow ? { width: '100%', marginTop: 14 } : { left: x, top: y, width: 270 }}>
      <span className="clipm clipm2" />
      <div className="sheet">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h3 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{other ? `${new Date(dn.getFullYear(), dn.getMonth(), picked!).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}` : 'Up next'}</h3>
          <Link href="/events" style={{ fontSize: 14, fontWeight: 600, color: '#083d28', textDecoration: 'none' }}>Events</Link>
        </div>
        {items === null && <div className="ur" style={{ borderBottom: 0 }}><span /><span>Loading…</span></div>}
        {items !== null && next.length === 0 && <div className="ur" style={{ borderBottom: 0 }}><b style={{ color: '#083d28' }}>All day</b><span>Music all day</span></div>}
        {next.map((it, i) => (
          <div key={it.id} className="ur" style={i === next.length - 1 ? { borderBottom: 0 } : undefined}>
            <b style={{ color: it.source === 'auto' ? '#083d28' : '#a3241a' }}>{clock(it.startAt)}</b>
            <span>{it.title}{it.source !== 'auto' && it.hosts.length ? ` with ${it.hosts[0]}` : ''}</span>
          </div>
        ))}
        {!other && !loading && !user && <p style={{ margin: '8px 0 0', fontSize: 14, fontWeight: 600 }}><Link href="/auth" className="ink2">Sign in</Link> to pick the next hour of music.</p>}
        {v && !other && (
          <>
            <div style={{ marginTop: 6, fontSize: 14, fontWeight: 700 }}>Pick the {clock(v.blockStart)} music</div>
            {v.options.map(o => {
              const on = v.myVote === o.label
              return (
                <label key={o.label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0', fontSize: 15, cursor: v.canVote ? 'pointer' : 'default' }}>
                  <button type="button" className={`cbx2${on ? ' on' : ''}`} role="checkbox" aria-checked={on} aria-label={o.label} disabled={busy || !v.canVote} onClick={e => { e.preventDefault(); void vote(o.label) }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M4 13 l5 5 L21 4" fill="none" stroke="#1d6b4a" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  <span style={{ flex: 1 }}>{o.label}</span><span style={{ fontSize: 13, color: '#36322c' }}>{o.count} {o.count === 1 ? 'vote' : 'votes'}</span>
                </label>
              )
            })}
            {v.upNext?.label && <p style={{ margin: '4px 0 0', fontSize: 13, color: '#45403a' }}>{v.upNext.label} won {clock(v.upNext.blockStart)}.</p>}
            {!v.canVote && <p style={{ margin: '4px 0 0', fontSize: 13, color: '#45403a' }}>Voting opens once a Babson student sponsors you.</p>}
          </>
        )}
        {msg && <p style={{ margin: '4px 0 0', fontSize: 13, color: '#8a1d14' }}>{msg}</p>}
      </div>
    </div>
  )
}

/** The small wall calendar: this month, live shows circled in red. Click a day to see what is on. */
export function WallCalendar({ items, x = 0, y = 0, flow = false }: { items: SchedItem[] | null; x?: number; y?: number; flow?: boolean }) {
  const [now, setNow] = useState(0)
  useEffect(() => { queueMicrotask(() => setNow(Date.now())) }, [])
  const day = usePickedDay()
  const setDay = pickDay
  const spot = flow ? { width: '100%', maxWidth: 420, margin: '18px auto 0' } : { left: x, top: y, width: 370 }
  if (!now) return <div className={`cal${flow ? ' flow' : ''}`} style={{ ...spot, height: 250, transform: 'rotate(-0.5deg)' }} />
  const d = new Date(now), yr = d.getFullYear(), mo = d.getMonth(), today = d.getDate()
  const first = new Date(yr, mo, 1).getDay(), days = new Date(yr, mo + 1, 0).getDate()
  const live = new Map<number, SchedItem[]>()
  for (const it of items ?? []) {
    if (it.source === 'auto') continue
    const s = new Date(it.startAt)
    if (s.getFullYear() === yr && s.getMonth() === mo) live.set(s.getDate(), [...(live.get(s.getDate()) ?? []), it])
  }
  const sel = day ?? today
  const cells: { n: number; mute: boolean }[] = []
  const prevDays = new Date(yr, mo, 0).getDate()
  for (let i = first - 1; i >= 0; i--) cells.push({ n: prevDays - i, mute: true })
  for (let n = 1; n <= days; n++) cells.push({ n, mute: false })
  for (let n = 1; cells.length % 7; n++) cells.push({ n, mute: true })
  const selDate = new Date(yr, mo, sel)
  const list = (live.get(sel) ?? []).sort((p, q) => p.startAt - q.startAt)
  const note = `${selDate.toLocaleDateString([], { month: 'short', day: 'numeric' })} (${DOWS[selDate.getDay()]}): ` +
    (list.length ? list.map(it => `${it.title}, ${clock(it.startAt)}`).join('; ') + '. Music the rest of the day.' : 'Music all day.')
  return (
    <div className={`cal${flow ? ' flow' : ''}`} style={{ ...spot, transform: 'rotate(-0.5deg)' }}>
      <span className="nail" style={{ left: '50%', top: -22, marginLeft: -4 }} />
      <span className="rings" />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
        <h3 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: '#083d28' }}>{d.toLocaleDateString([], { month: 'long' })}</h3>
        <span style={{ fontSize: 15, fontWeight: 600, color: '#45403a' }}>{yr}</span>
      </div>
      <div className="grid">
        {DOWS.map(w => <span key={w} className="dow">{w}</span>)}
        {cells.map((c, i) => c.mute
          ? <span key={i} className="mute">{c.n}</span>
          : <button key={i} type="button" className={sel === c.n ? 'today' : ''} style={{ cursor: 'pointer', textAlign: 'left', background: sel === c.n ? undefined : 'none', border: 0, borderRight: '1px solid rgba(27,25,20,.2)', borderBottom: '1px solid rgba(27,25,20,.2)' }}
                    aria-label={`${d.toLocaleDateString([], { month: 'long' })} ${c.n}${live.has(c.n) ? ': a live show' : ''}`} aria-pressed={sel === c.n}
                    onClick={() => { click('tick'); setDay(c.n) }}>
              {c.n}{live.has(c.n) && <i className="cring" />}
            </button>)}
      </div>
      <div style={{ marginTop: 7, fontSize: 13, color: '#3d3a32', fontWeight: 600 }}>{note}</div>
    </div>
  )
}

/** The black receiver: volume knob in dB, the green screen with the equalizer, Play and Skip. */
function Receiver({ a, x, y, cue, onCue }: { a: LiveAudio; x: number; y: number; cue: boolean; onCue: (v: boolean) => void }) {
  const sk = useSkip(a.np)
  const tape = useTape()
  const taped = !!tape.ep
  const on = taped ? tape.playing : a.isPlaying
  const live = useLiveBundle({ sections: ['presence'] })
  const tuned = live.shared?.presence.count ?? 0
  const eqRef = useRef<HTMLDivElement | null>(null)
  useLedSpectrum(eqRef, !taped && a.isPlaying && a.showEq)
  useSimEq(eqRef, on)
  const max = a.canBoost && a.fxOn ? 1 : UNITY
  const pos = a.level
  const drag = useRef<{ y: number; p: number } | null>(null)
  const lastDb = useRef('')
  const set = (p: number) => {
    let v = Math.max(0, Math.min(max, p))
    if (max > UNITY && Math.abs(v - UNITY) < 0.025) v = UNITY
    const l = labelOf(v)
    if (l !== lastDb.current) { lastDb.current = l; click('tick') }
    a.setVolume(v)
  }
  const np = a.np
  const left = taped ? [tape.ep!.showName, tape.ep!.title].filter(Boolean).join(' · ') : np?.isLive && (np.showTitle || np.streamer) ? `Live · ${np.showTitle || np.streamer}` : 'Babson Radio · live'
  const playLabel = (taped ? tape.buffering : a.isBuffering) ? 'Loading' : on ? 'Pause' : 'Play'
  const skipLabel = sk.mode === 'on' && sk.skip ? (sk.skip.votes >= sk.skip.needed ? 'Skipping' : `Skip ${sk.skip.votes}/${sk.skip.needed}`) : 'Skip'
  const bars = useMemo(() => Array.from({ length: 16 }, (_, i) => i), [])
  return (
    <div className="rcv" style={{ left: x, top: y }}>
      <div className="facep alu-d">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <span style={{ position: 'relative', display: 'block' }}>
            <span className="ticks" />
            <button type="button" className="vknob" role="slider" aria-label="Volume" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos * 100)} aria-valuetext={labelOf(pos)}
                    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, p: pos } }}
                    onPointerMove={e => { if (drag.current) set(drag.current.p + (drag.current.y - e.clientY) / 160) }}
                    onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
                    onDoubleClick={() => { click('clunk'); a.setVolume(Math.min(max, UNITY)) }}
                    onKeyDown={e => {
                      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); set(pos + 1 / 17) }
                      if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); set(pos - 1 / 17) }
                    }}>
              <span className="ind" style={{ transform: `rotate(${Math.round(-135 + pos * 270)}deg)` }} />
            </button>
          </span>
          <span className="eng">Volume</span>
        </div>
        <div className="dial">
          <div className="read"><span>{left}{tuned > 0 && <span className="tn"> · {tuned} tuned in</span>}</span><span>{labelOf(pos)}</span></div>
          <div ref={eqRef} className="eqm sim">
            {bars.map(i => <span key={i} className="c"><i /><b /></span>)}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto auto', gap: '8px 10px', justifyItems: 'center' }}>
          <span className={`led g${on ? ' on' : ''}`} /><span className={`led${sk.skip?.mine ? ' on' : ''}`} />
          <button type="button" className={`pkey${on ? ' on' : ''}`} aria-label={on ? 'Pause' : 'Play'} aria-pressed={on} disabled={!taped && !a.canListenLive}
                  onClick={() => { click('clunk'); if (taped) { toggleTape(); return } onCue(!a.isPlaying && !cue); void a.togglePlay() }} style={!taped && !a.canListenLive ? { opacity: 0.5 } : undefined}>
            {on
              ? <svg viewBox="0 0 24 24" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" /></svg>
              : <svg viewBox="0 0 24 24" aria-hidden><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>}
          </button>
          <button type="button" className={`pkey${sk.skip?.mine && !taped ? ' on' : ''}`} disabled={!taped && (sk.mode === 'off' || !!sk.skip?.mine)}
                  aria-label={taped ? 'Back to the live radio' : sk.mode === 'signin' ? (sk.isGuest ? 'Sign in to ask to skip this song' : 'Sign up to ask to skip this song') : sk.mode === 'off' ? 'Skipping is not available right now' : sk.skip?.mine ? 'You asked to skip this song' : 'Ask to skip this song'}
                  onClick={() => { click('clunk'); if (taped) { backToLive(); return } if (sk.mode === 'signin') sk.signIn(); else void sk.ask() }} style={!taped && sk.mode === 'off' ? { opacity: 0.5 } : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6v12l8.5-6z" fill="currentColor" /><rect x="15.5" y="6" width="2.6" height="12" rx="1" fill="currentColor" /></svg>
          </button>
          <span className="eng">{playLabel}</span><span className="eng">{taped ? 'Live' : skipLabel}</span>
        </div>
        <span className="screw" style={{ left: 4, top: 4 }} /><span className="screw" style={{ right: 4, top: 4, '--sr': '80deg' } as CSSProperties} />
        <span className="screw" style={{ left: 4, bottom: 4, '--sr': '120deg' } as CSSProperties} /><span className="screw" style={{ right: 4, bottom: 4 }} />
      </div>
      {(tape.err || a.guard.notice || sk.err) && <span className="held" style={{ top: -34 }} role="status">{tape.err || sk.err || a.guard.notice}</span>}
    </div>
  )
}

/** The turntable: the record spins while you listen. Hold it to stop it (the music mutes until you let go; the stream keeps loading), drag it to scratch. */
function Turntable({ a, art, x, y, h, armOn }: { a: LiveAudio; art: string; x: number; y: number; h: number; armOn: boolean }) {
  const rec = useRef<HTMLDivElement | null>(null)
  const angle = useRef(0)
  const held = useRef(false)
  const last = useRef({ a: 0, t: 0, s: 0 })
  const [hold, setHold] = useState(false)
  const tape = useTape()
  const playing = a.isPlaying || tape.playing
  useEffect(() => {
    let raf = 0, prev = performance.now()
    const loop = (t: number) => {
      const dt = t - prev; prev = t
      raf = requestAnimationFrame(loop)
      // Nothing to draw while the tab is hidden, the record is stopped, or a finger is scratching it (the drag draws itself): skip the style write (it was every frame, forever).
      if (document.hidden || !playing || held.current) return
      angle.current = (angle.current + dt * 360 / 1800) % 360
      if (rec.current) rec.current.style.transform = `rotate(${angle.current}deg)`
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing])
  const angleOf = (e: React.PointerEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return Math.atan2((e.clientY - (r.top + r.height / 2)) / Math.max(1, r.height), (e.clientX - (r.left + r.width / 2)) / Math.max(1, r.width)) * 180 / Math.PI
  }
  const up = () => { if (!held.current) return; held.current = false; setHold(false); setHeldMute(false) }
  useEffect(() => () => setHeldMute(false), []) // never leave the music muted if the turntable goes away mid-hold
  const D = 300, O = 26
  return (
    <div className="tt3" style={{ left: x, top: y, height: h }}>
      <div className="top" style={{ bottom: 54, transform: 'perspective(6000px) rotateX(78deg)' }}>
        <span className="platter2" style={{ left: 22, top: 22, width: 308, height: 308 }} />
        <div ref={rec} className="record record-photo grab" role="img" aria-label="The record: hold it to stop it and mute the music, drag to scratch"
             style={{ inset: 'auto', left: O, top: O, width: D, height: D, boxShadow: '0 1px 2px rgba(0,0,0,.5), inset 0 0 0 2px #050505', touchAction: 'none' }}
             onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); held.current = true; last.current = { a: angleOf(e, e.currentTarget), t: performance.now(), s: 0 }; setHold(true); setHeldMute(true) }}
             onPointerMove={e => {
               if (!held.current || !rec.current) return
               const ang = angleOf(e, rec.current)
               let d = ang - last.current.a; if (d > 180) d -= 360; if (d < -180) d += 360
               const now = performance.now(), dt = Math.max(1, now - last.current.t)
               angle.current += d; rec.current.style.transform = `rotate(${angle.current}deg)`
               const speed = Math.abs(d) / dt
               if (speed > 0.05 && now - last.current.s > 28) { last.current.s = now; scratch(speed, Math.sign(d)) }
               last.current.a = ang; last.current.t = now
             }}
             onPointerUp={up} onPointerCancel={up}>
          <span className="mark" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="label"><img src={art} alt="" draggable={false} /></span>
          <span className="dot" />
        </div>
        <div className="glare" style={{ inset: 'auto', left: O, top: O, width: D, height: D }} />
        <svg viewBox="0 0 440 352" width="440" height="352" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} aria-hidden>
          <defs>
            <radialGradient id="rbase" cx=".4" cy=".35" r=".7"><stop offset="0" stopColor="#e2e4e6" /><stop offset="1" stopColor="#6d7074" /></radialGradient>
          </defs>
          <circle cx="404" cy="318" r="9" fill="url(#rbase)" /><rect x="400" y="312" width="8" height="5" rx="1" fill="#2a2a2b" />
        </svg>
        <span className="armshadow" style={{ transform: `translate(9px, 12px) rotate(${armOn ? 31.8 : -2}deg)` }}><i /></span>
        <Pivot3D cx={392} cy={56} />
        <span className="stand3 metal3" style={{ left: 398, top: 296, width: 8, height: 22, borderRadius: '3px 3px 0 0' }} />
        <span className="stand3" style={{ left: 352, top: 92, width: 6, height: 26, borderRadius: 3, background: 'linear-gradient(90deg, #2a2b2d, #8a8d91, #2a2b2d)' }} />
        <div className="rig" style={{ transform: `rotate(${armOn ? 31.8 : -2}deg)` }}><Arm3D /></div>
      </div>
      <div className="front" style={{ bottom: 0 }}>
        <span className="badge alu">Babson Sound</span>
      </div>
      {hold && <span className="held">Let go to play</span>}
    </div>
  )
}

/**
 * When the browser can't read the stream (no real equalizer), the screen still moves like music: a beat in the lows, a snare in the mids,
 * hi-hats up top, a fast rise and a slow fall, and peaks that hang for a moment. The real spectrum (lib/spectrum.ts) marks the box
 * data-real="true" and this steps aside.
 */
function useSimEq(ref: React.RefObject<HTMLDivElement | null>, playing: boolean) {
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const n = box.children.length
    const lv = new Array<number>(n).fill(0), pk = new Array<number>(n).fill(0), hold = new Array<number>(n).fill(0), wob = new Array<number>(n).fill(0)
    let raf = 0, last = performance.now(), t = 0, idle = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(100, now - last) / 1000; last = now
      if (document.hidden || box.dataset.real === 'true') return
      t += dt
      const beat = (t * 2.05) % 1, kick = Math.exp(-beat * 9)
      const snare = Math.exp(-(((t * 2.05) + 0.5) % 1) * 12) * (Math.floor(t * 2.05) % 2 ? 1 : 0.35)
      const hat = Math.exp(-((t * 8.2) % 1) * 18)
      let any = false
      for (let i = 0; i < n; i++) {
        const f = i / Math.max(1, n - 1)
        wob[i] = (wob[i] + (Math.random() - 0.5) * 0.18) * 0.92
        let target = (0.62 - 0.32 * f) + 0.35 * kick * Math.max(0, 1 - f * 3) + 0.3 * snare * Math.exp(-Math.pow((f - 0.45) / 0.18, 2)) + 0.44 * hat * Math.max(0, f - 0.55) + wob[i]
        target = playing ? Math.max(0.03, Math.min(0.97, target)) : 0
        lv[i] += (target - lv[i]) * (target > lv[i] ? 0.55 : 0.09)
        if (lv[i] >= pk[i]) { pk[i] = lv[i]; hold[i] = 0.45 } else if ((hold[i] -= dt) < 0) pk[i] = Math.max(lv[i], pk[i] - dt * 0.6)
        if (lv[i] > 0.005 || pk[i] > 0.005) any = true
        const c = box.children[i] as HTMLElement
        c.style.setProperty('--lv', lv[i].toFixed(3)); c.style.setProperty('--pk', pk[i].toFixed(3))
      }
      if (!playing && !any && ++idle > 10) cancelAnimationFrame(raf)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [ref, playing])
}

/** Phone and tablet: six records leaning right on the bay's side wall. Each one stands on the shelf and rests on its neighbour, and the last one's top touches the wall. */
function LeaningRecs() {
  const deg = 7, th = deg * Math.PI / 180, w = 6, W = 80
  const colors = ['#1d6b4a', '#ece6d6', '#2e5c96', '#c46a2b', '#1b1a17', '#aa3030']
  const last = W + 1 - 180 * Math.sin(th) // the last record's foot (its right edge); +1 tucks its top corner into the wall
  const recs = colors.map((c, i) => ({ c, h: 176 + (i % 3) * 2, x: last - w - (colors.length - 1 - i) * w / Math.cos(th) }))
  return (
    <div className="rec2" aria-hidden style={{ position: 'relative', width: W, height: 180, marginLeft: 'auto' }}>
      {recs.map((r, i) => <i key={i} style={{ position: 'absolute', left: r.x, bottom: 0, height: r.h, background: r.c, transform: `rotate(${deg}deg)`, transformOrigin: '100% 100%' }} />)}
    </div>
  )
}
