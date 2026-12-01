'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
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
import { UNITY, labelOf } from '@/lib/volume'
import { useLedSpectrum } from '@/lib/spectrum'
import type { NowPlaying } from '@/lib/nowplaying'
import RoomShell, { type RoomShow } from './RoomShell'
import Sleeves, { featuredItems } from './Sleeves'
import { homeSpots, roomLayout } from './geometry'
import { click, scratch } from './sound'

const COVER = '/room/cover.jpg'
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const LABELS: Record<string, string> = { '🔥': 'Fire', '❤️': 'Love', '❤': 'Love', '🦫': 'Beaver', '🤘': 'Rock', ':br:': 'Beaver' }

export interface SchedItem { id: string; source: 'weekly' | 'slot' | 'auto' | 'event'; title: string; hosts: string[]; startAt: number; endAt: number; showSlug: string; reminderKey: string; description?: string; category?: string; format?: string; imageUrl?: string }

/** The home page in the listening room. The live parts (the player, the poster, the clipboard) only run on wide windows. */
export default function RoomHome({ shows }: { shows: RoomShow[] }) {
  const wide = useRoomWide()
  if (!wide) return <RoomShell page="home" shows={shows} wall={<Sleeves items={featuredItems(shows, 6)} firstRow={2} />} />
  return <LiveShell><HomeLive shows={shows} /></LiveShell>
}

function HomeLive({ shows }: { shows: RoomShow[] }) {
  const a = useLiveAudio()
  const L = useMemo(() => roomLayout('home'), [])
  const P = useMemo(() => homeSpots(L), [L])
  const np = a.np
  const art = np?.art || COVER
  const [items, setItems] = useState<SchedItem[] | null>(null)
  useEffect(() => {
    const load = () => apiGet<{ items: SchedItem[] }>('/api/schedule?days=30&back=14').then(r => setItems(r.items)).catch(() => setItems([]))
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 10 * 60_000)
    return () => clearInterval(t)
  }, [])

  return (
    <>
      <RoomShell page="home" shows={shows}
        wall={<>
          <Poster np={np} a={a} x={P.poster.x} y={P.poster.y} />
          <Clipboard items={items} x={P.clip.x} y={P.clip.y} />
          <WallCalendar items={items} x={P.cal.x} y={P.cal.y} />
          <div className="lean2" style={{ left: P.sleeve.x, top: P.sleeve.y, width: P.sleeve.s, height: P.sleeve.s, transform: 'perspective(1400px) rotateX(6deg) rotate(-0.6deg)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div className="cover" role="img" aria-label={np?.title ? `Cover for ${np.title}` : 'Babson Radio'}><img src={art} alt="" /></div>
          </div>
          <Sleeves items={featuredItems(shows, 6)} firstRow={2} />
        </>}
        front={<>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="plant" src="/room/pothos-trail.webp" alt="" style={{ left: P.pothos.x, top: P.pothos.y, width: 290 }} />
          <div className="night-only"><span className="spec" style={{ left: P.spec.x, top: P.spec.y, width: 300, height: 8, background: 'radial-gradient(ellipse, color-mix(in srgb, var(--lc) 45%, transparent), transparent 70%)' }} /></div>
        </>}>
        <Receiver a={a} x={P.rcv.x} y={P.rcv.y} />
        <Turntable a={a} art={art} x={P.tt.x} y={P.tt.y} h={P.tt.h} />
        <div className="pot" style={{ left: P.pot1.x, top: P.pot1.y, width: 124, height: 96, borderRadius: '4px 4px 36% 36% / 4px 4px 26% 26%' }}><span className="rim" /></div>
      </RoomShell>
      <PlayerDialogs a={a} />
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
  const until = np?.showEnd ? ` until ${clock(np.showEnd)}` : ''
  const showLine = onAir && showName ? `${musicShow ? 'On air: ' : 'Live'}${musicShow ? showName : ''}${until}` : showName ? `On ${showName}${until}` : 'Music around the clock'
  return { hasSong, onAir, title: hasSong ? np!.title : 'Babson Radio', artist, album: hasSong && np?.album && !np.showOnly ? `From ${np.album}` : '', showLine }
}

function Poster({ np, a, x, y }: { np: NowPlaying | null; a: LiveAudio; x: number; y: number }) {
  const ex = useLiveExtras()
  const t = nowLines(np)
  const [now, setNow] = useState(0)
  useEffect(() => { const tick = () => setNow(Date.now()); tick(); const i = setInterval(tick, 1000); return () => clearInterval(i) }, [])
  const el = np && np.duration > 0 && now ? Math.min(np.duration, np.elapsed + Math.max(0, now - np.receivedAt) / 1000) : 0
  const pct = np && np.duration > 0 ? (el / np.duration) * 100 : 0
  const [hit, setHit] = useState(-1)
  const ht = useRef<ReturnType<typeof setTimeout> | null>(null)
  const size = t.title.length <= 12 ? 46 : t.title.length <= 22 ? 36 : 28
  const q = encodeURIComponent([np?.title, np?.artist].filter(Boolean).join(' '))
  const links = t.hasSong && !np?.showOnly && !np?.isLive
  const emojis = ex.invisible ? [] : ex.emojis.slice(0, 4)
  return (
    <div className="poster" style={{ left: x, top: y, width: 296, transform: 'rotate(0.5deg)' }} aria-live="polite">
      <span className="tack" style={{ left: 8, top: 8 }} /><span className="tack" style={{ right: 8, top: 8 }} />
      <div className="head">
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700, padding: '0 10px' }}><span>{t.onAir ? 'On air' : 'Now playing'}</span><span>Babson Radio</span></div>
        <h2 style={{ position: 'relative', margin: '8px 0 0', fontSize: size, fontWeight: 700, lineHeight: 0.95, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>{t.title}</h2>
      </div>
      <div className="body">
        <div style={{ fontSize: 21, fontWeight: 700, lineHeight: 1.1 }}>{t.artist}</div>
        {t.album && <div style={{ fontSize: 15, color: '#45403a', marginTop: 2 }}>{t.album}</div>}
        <div style={{ fontSize: 15, marginTop: 8, padding: '6px 0', borderTop: '1px solid rgba(27,25,20,.25)', borderBottom: '1px solid rgba(27,25,20,.25)' }}>{t.showLine}</div>
        <div className="prog" style={{ marginTop: 12, height: 7, visibility: np && np.duration > 0 ? 'visible' : 'hidden' }}><i style={{ width: `${pct}%` }} /></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3, fontSize: 12, fontWeight: 600, color: '#45403a', visibility: np && np.duration > 0 ? 'visible' : 'hidden' }}><span>{mmss(el)}</span><span>{mmss(np?.duration ?? 0)}</span></div>
        {np?.next && t.hasSong && <div className="note">Next: {np.next.title}{np.next.artist ? ` · ${np.next.artist}` : ''}</div>}
        {links && (
          <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
            <a className="ink" href={`https://music.apple.com/us/search?term=${q}`} target="_blank" rel="noopener noreferrer">Apple Music</a>
            <a className="ink" href={`https://open.spotify.com/search/${q}`} target="_blank" rel="noopener noreferrer">Spotify</a>
          </div>
        )}
        {a.previewing && <div className="note">You are previewing the live stream. <Link href="/auth" className="ink2">Sign in</Link> for reminders, friends and more.</div>}
        {!a.loading && !a.canListenLive && <div className="note">{a.user ? (a.isGuest ? 'Listening is unavailable. Try again.' : <>Verify your email to listen. <Link href="/auth" className="ink2">Continue</Link></>) : <>Sign in or <Link href="/auth?mode=create" className="ink2">create an account</Link> to listen.</>}</div>}
        {ex.invisible
          ? <div className="note">Reactions are off in Invisible mode.</div>
          : (
            <div className="tear" role="group" aria-label="Reactions">
              {emojis.map((e, i) => (
                <button key={e} type="button" className={hit === i ? 'hit' : ''} aria-label={`React ${LABELS[e] ?? e}`}
                        onClick={() => { click('tear'); setHit(i); if (ht.current) clearTimeout(ht.current); ht.current = setTimeout(() => setHit(-1), 700); void ex.react(e) }}>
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
function Clipboard({ items, x, y }: { items: SchedItem[] | null; x: number; y: number }) {
  const { user, loading } = useAuth()
  const live = useLiveBundle({ sections: ['vote'] })
  const [v, setV] = useOverlay<VoteView | null>(voteView(live.shared, live.me), live.version)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [now, setNow] = useState(0)
  useEffect(() => { const tick = () => setNow(Date.now()); tick(); const i = setInterval(tick, 60_000); return () => clearInterval(i) }, [])
  const next = (items ?? []).filter(it => it.endAt > now && it.startAt > now - 60_000).sort((p, q) => p.startAt - q.startAt).slice(0, 2)
  async function vote(label: string) {
    if (!v || busy) return
    click('switch'); setBusy(true); setMsg('')
    try { setV(await api<VoteView>('/api/vote', { genre: label })); noteMine({ vote: { myVote: label, canVote: true } }) }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Try again.') }
    setBusy(false)
  }
  return (
    <div className="clipb" style={{ left: x, top: y, width: 270 }}>
      <span className="nail" style={{ left: '50%', top: -14, marginLeft: -4 }} />
      <span className="clipm clipm2" />
      <div className="sheet">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h3 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Up next</h3>
          <Link href="/schedule" style={{ fontSize: 14, fontWeight: 600, color: '#083d28', textDecoration: 'none' }}>Full schedule</Link>
        </div>
        {items === null && <div className="ur" style={{ borderBottom: 0 }}><span /><span>Loading…</span></div>}
        {items !== null && next.length === 0 && <div className="ur" style={{ borderBottom: 0 }}><b style={{ color: '#083d28' }}>All day</b><span>Music around the clock</span></div>}
        {next.map((it, i) => (
          <div key={it.id} className="ur" style={i === next.length - 1 ? { borderBottom: 0 } : undefined}>
            <b style={{ color: it.source === 'auto' ? '#083d28' : '#a3241a' }}>{clock(it.startAt)}</b>
            <span>{it.title}{it.source !== 'auto' && it.hosts.length ? ` with ${it.hosts[0]}` : ''}</span>
          </div>
        ))}
        {!loading && !user && <p style={{ margin: '8px 0 0', fontSize: 14, fontWeight: 600 }}><Link href="/auth" className="ink2">Sign in</Link> to pick the next hour of music.</p>}
        {v && (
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
function WallCalendar({ items, x, y }: { items: SchedItem[] | null; x: number; y: number }) {
  const [now, setNow] = useState(0)
  useEffect(() => { queueMicrotask(() => setNow(Date.now())) }, [])
  const [day, setDay] = useState<number | null>(null)
  if (!now) return <div className="cal" style={{ left: x, top: y, width: 370, height: 250, transform: 'rotate(-0.5deg)' }} />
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
    (list.length ? list.map(it => `${it.title}, ${clock(it.startAt)}`).join('; ') + '. Music the rest of the day.' : 'No live shows. Music all day.')
  return (
    <div className="cal" style={{ left: x, top: y, width: 370, transform: 'rotate(-0.5deg)' }}>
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
function Receiver({ a, x, y }: { a: LiveAudio; x: number; y: number }) {
  const sk = useSkip(a.np)
  const live = useLiveBundle({ sections: ['presence'] })
  const tuned = live.shared?.presence.count ?? 0
  const eqRef = useRef<HTMLDivElement | null>(null)
  useLedSpectrum(eqRef, a.isPlaying && a.showEq)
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
  const left = np?.isLive && (np.showTitle || np.streamer) ? `Live · ${np.showTitle || np.streamer}` : 'Babson Radio · live'
  const playLabel = a.isBuffering ? 'Loading' : a.isPlaying ? 'Pause' : 'Play'
  const skipLabel = sk.mode === 'on' && sk.skip ? (sk.skip.votes >= sk.skip.needed ? 'Skipping' : `Skip ${sk.skip.votes}/${sk.skip.needed}`) : 'Skip'
  const bars = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ d: -((i * 37) % 11) / 10, t: (0.9 + ((i * 53) % 9) / 10).toFixed(2) })), [])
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
          <div ref={eqRef} className={`eqm${a.isPlaying ? '' : ' paused'}`}>
            {bars.map((b, i) => <span key={i} className="c"><i style={{ animationDelay: `${b.d}s`, animationDuration: `${b.t}s` }} /></span>)}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto auto', gap: '8px 10px', justifyItems: 'center' }}>
          <span className={`led g${a.isPlaying ? ' on' : ''}`} /><span className={`led${sk.skip?.mine ? ' on' : ''}`} />
          <button type="button" className={`pkey${a.isPlaying ? ' on' : ''}`} aria-label={a.isPlaying ? 'Pause' : 'Play'} aria-pressed={a.isPlaying} disabled={!a.canListenLive}
                  onClick={() => { click('clunk'); void a.togglePlay() }} style={!a.canListenLive ? { opacity: 0.5 } : undefined}>
            {a.isPlaying
              ? <svg viewBox="0 0 24 24" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" /></svg>
              : <svg viewBox="0 0 24 24" aria-hidden><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>}
          </button>
          <button type="button" className={`pkey${sk.skip?.mine ? ' on' : ''}`} disabled={sk.mode === 'off' || !!sk.skip?.mine}
                  aria-label={sk.mode === 'signin' ? (sk.isGuest ? 'Sign in to ask to skip this song' : 'Sign up to ask to skip this song') : sk.mode === 'off' ? 'Skipping is not available right now' : sk.skip?.mine ? 'You asked to skip this song' : 'Ask to skip this song'}
                  onClick={() => { click('clunk'); if (sk.mode === 'signin') sk.signIn(); else void sk.ask() }} style={sk.mode === 'off' ? { opacity: 0.5 } : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6v12l8.5-6z" fill="currentColor" /><rect x="15.5" y="6" width="2.6" height="12" rx="1" fill="currentColor" /></svg>
          </button>
          <span className="eng">{playLabel}</span><span className="eng">{skipLabel}</span>
        </div>
        <span className="screw" style={{ left: 4, top: 4 }} /><span className="screw" style={{ right: 4, top: 4, '--sr': '80deg' } as CSSProperties} />
        <span className="screw" style={{ left: 4, bottom: 4, '--sr': '120deg' } as CSSProperties} /><span className="screw" style={{ right: 4, bottom: 4 }} />
      </div>
      {(a.guard.notice || sk.err) && <span className="held" style={{ top: -34 }} role="status">{sk.err || a.guard.notice}</span>}
    </div>
  )
}

/** The turntable: the record spins while you listen. Hold it to stop it, drag it to scratch (the stream keeps going; it is only the record). */
function Turntable({ a, art, x, y, h }: { a: LiveAudio; art: string; x: number; y: number; h: number }) {
  const rec = useRef<HTMLDivElement | null>(null)
  const angle = useRef(0)
  const held = useRef(false)
  const last = useRef({ a: 0, t: 0, s: 0 })
  const [hold, setHold] = useState(false)
  const playing = a.isPlaying
  useEffect(() => {
    let raf = 0, prev = performance.now()
    const loop = (t: number) => {
      const dt = t - prev; prev = t
      if (!held.current && playing) angle.current = (angle.current + dt * 360 / 1800) % 360
      if (rec.current) rec.current.style.transform = `rotate(${angle.current}deg)`
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing])
  const angleOf = (e: React.PointerEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return Math.atan2((e.clientY - (r.top + r.height / 2)) / Math.max(1, r.height), (e.clientX - (r.left + r.width / 2)) / Math.max(1, r.width)) * 180 / Math.PI
  }
  const up = () => { if (!held.current) return; held.current = false; setHold(false) }
  const D = 300, O = 26
  return (
    <div className="tt3" style={{ left: x, top: y, height: h }}>
      <span className="foot" style={{ left: 26 }} /><span className="foot" style={{ right: 26 }} />
      <div className="top" style={{ bottom: 63, transform: 'perspective(6000px) rotateX(78deg)' }}>
        <span className="platter2" style={{ left: 22, top: 22, width: 308, height: 308 }} />
        <div ref={rec} className="record grab" role="img" aria-label="The record: hold it to stop it, drag to scratch"
             style={{ inset: 'auto', left: O, top: O, width: D, height: D, boxShadow: '0 1px 2px rgba(0,0,0,.5), inset 0 0 0 2px #050505', touchAction: 'none' }}
             onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); held.current = true; last.current = { a: angleOf(e, e.currentTarget), t: performance.now(), s: 0 }; setHold(true) }}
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
          <span className="label" style={{ left: '31%', top: '31%', width: '38%', height: '38%' }}><img src={art} alt="" draggable={false} /></span>
          <span className="dot" />
        </div>
        <div className="glare" style={{ inset: 'auto', left: O, top: O, width: D, height: D }} />
        <svg viewBox="0 0 440 352" width="440" height="352" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} aria-hidden>
          <defs>
            <radialGradient id="rbase" cx=".4" cy=".35" r=".7"><stop offset="0" stopColor="#e2e4e6" /><stop offset="1" stopColor="#6d7074" /></radialGradient>
          </defs>
          <circle cx="404" cy="318" r="9" fill="url(#rbase)" /><rect x="400" y="312" width="8" height="5" rx="1" fill="#2a2a2b" />
          <circle cx="392" cy="56" r="24" fill="url(#rbase)" /><circle cx="392" cy="56" r="14" fill="#222324" stroke="#9a9da1" strokeWidth="2" />
        </svg>
        <span className="armshadow" style={{ transform: `translate(9px, 12px) rotate(${playing ? 31.8 : -2}deg)` }}><i /></span>
        <span className="stand3 metal3" style={{ left: 380, top: 36, width: 24, height: 20, borderRadius: '3px 3px 0 0' }} />
        <span className="stand3 metal3" style={{ left: 398, top: 296, width: 8, height: 22, borderRadius: '3px 3px 0 0' }} />
        <span className="stand3" style={{ left: 352, top: 92, width: 6, height: 26, borderRadius: 3, background: 'linear-gradient(90deg, #2a2b2d, #8a8d91, #2a2b2d)' }} />
        <div className="rig" style={{ transform: `translateZ(22px) rotate(${playing ? 31.8 : -2}deg)` }}>
          <span className="cw" />
          <span className="tube metal3" />
          <span className="hs">
            <span className="hang3" style={{ left: 5, top: 10, width: 14, height: 18, background: 'linear-gradient(90deg, #8f1d16, #d83a2c 45%, #7a1711)', borderRadius: '0 0 2px 2px' }} />
            <span className="hang3" style={{ left: 10, top: 22, width: 3, height: 21, background: '#d8dadc' }} />
          </span>
        </div>
      </div>
      <div className="front" style={{ bottom: 9 }}>
        <span className="badge alu">Babson Sound</span>
      </div>
      {hold && <span className="held">Stopped by hand. Let go to play.</span>}
    </div>
  )
}
