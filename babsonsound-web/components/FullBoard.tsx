'use client'

import { useEffect, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import FitTitle from '@/components/FitTitle'
import OnAirSign from '@/components/OnAirSign'
import ArtDesk from '@/components/ArtDesk'
import { useArtMain, eqZoneVars } from '@/components/ArtTheme'
import { ReactionKeys } from '@/components/LiveExtras'
import BoardScenes from '@/components/BoardScenes'
import TriviaCard from '@/components/TriviaCard'
import { phaseAt } from '@/lib/trivia'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/auth'
import { getBoardDisplay, setBoardDisplay } from '@/lib/atDisplay'
import { useBoardData } from '@/lib/boardData'
import { cleanDisplayName } from '@/lib/displays'
import type { NowPlaying } from '@/lib/nowplaying'

// Full screen board for a screen on the wall: oak desk, glass clock, cover and record, the title on a brushed metal panel,
// a big LED equalizer and the reaction keys. Laid out on a 1440 x 900 stage that scales to fit any screen.
const W = 1440, H = 900
const BOARD_BARS = Array.from({ length: 56 }, (_, i) => ({ h: 0.35 + ((i * 37) % 10) / 15, d: ((i * 13) % 10) / 10, t: 0.7 + ((i * 53) % 7) / 10 }))

function GlassClock() {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const tick = () => { setNow(new Date()); t = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50) }
    tick(); return () => clearTimeout(t)
  }, [])
  const parts = now ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).formatToParts(now) : []
  const time = parts.filter(p => p.type === 'hour' || p.type === 'minute' || p.type === 'literal').map(p => p.value).join('').trim()
  const suffix = parts.find(p => p.type === 'dayPeriod')?.value ?? ''
  const date = now ? new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(now).replace(/,/g, '').toUpperCase() : ''
  return (
    <div className="hw-glass-frame hw-glass-sm" style={{ left: 860, top: 72, width: 520, height: 124 }}>
      <div className="hw-glass-screen">
        <span className="hw-glass-time">{time}</span>
        {suffix && <span className="hw-glass-ampm">{suffix}</span>}
        <span className="hw-glass-date">{date}</span>
      </div>
    </div>
  )
}

export default function FullBoard({ boardRef, eqRef, showEq, np, hasSong, onAir, glow, awake, setAwake, listenersNow, isPlaying, canPlay, togglePlay, close }: {
  boardRef: RefObject<HTMLDivElement | null>; eqRef: RefObject<HTMLDivElement | null>; showEq: boolean
  np: NowPlaying | null | undefined; hasSong: boolean; onAir: boolean; glow: string
  awake: boolean; setAwake: (v: boolean) => void; listenersNow: number; isPlaying: boolean; canPlay: boolean; togglePlay: () => void; close: () => void
}) {
  // Phones scroll a long title; larger screens shrink it to fit.
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(max-width: 639px), (pointer: coarse) and (max-width: 1024px)')
    const on = () => setPhone(q.matches)
    on(); q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  const [scale, setScale] = useState(1)
  // The screen's name ("The Foundry"): members name it the first time, and QR codes on the board then say which screen they came from.
  const { hasMemberAccess } = useAuth()
  const [display, setDisplay] = useState<{ id: string; name: string } | null>(null)
  const [asking, setAsking] = useState(false)
  const [draft, setDraft] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState(false)
  useEffect(() => { queueMicrotask(() => setDisplay(getBoardDisplay())) }, [])
  useEffect(() => {
    if (hasMemberAccess && !display && !asked) queueMicrotask(() => { setAsking(true); setAsked(true) })
  }, [hasMemberAccess, display, asked])
  const data = useBoardData(display?.id ?? null, !asking)
  // A trivia round takes over the right-hand column while it is open and for its reveal. The clock follows the server's time.
  const tv = data?.trivia ?? null
  const [skew, setSkew] = useState(0)
  const [tick, setTick] = useState(() => Date.now())
  useEffect(() => { if (data?.now) queueMicrotask(() => setSkew(data.now - Date.now())) }, [data?.now])
  useEffect(() => {
    if (!tv) return
    const t = setInterval(() => setTick(Date.now()), 1000)
    return () => clearInterval(t)
  }, [tv])
  const tvNow = tick + skew
  const triviaLive = tv && !asking && phaseAt(tv, tvNow) !== 'rest' ? { ...tv, phase: phaseAt(tv, tvNow) as 'open' | 'reveal' } : null
  const saveName = async () => {
    const name = cleanDisplayName(draft)
    if (!name) { setErr('Give the screen a name, like The Foundry.'); return }
    setBusy(true); setErr('')
    try {
      const r = await api<{ id: string; name: string }>('/api/displays', { name, ...(display ? { id: display.id } : {}) })
      setBoardDisplay(r); setDisplay(r); setAsking(false)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save the name.') }
    finally { setBusy(false) }
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (asking || !hasMemberAccess) return
      if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) { setDraft(display?.name ?? ''); setAsking(true) }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [asking, hasMemberAccess, display])
  const { colors } = useArtMain() // album-color mode follows into full screen
  const artStyle = colors ? ({ '--art-1': colors[0], '--art-2': colors[1], '--art-3': colors[2], ...eqZoneVars(colors) } as React.CSSProperties) : undefined
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / W, window.innerHeight / H))
    fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit)
  }, [])
  const onAirNow = onAir
  const sub = onAirNow && np?.showTitle && !np.showOnly ? `${np.showTitle}${np.streamer ? ` with ${np.streamer}` : ''}` : (np?.artist || 'Live from campus')
  return createPortal(
    <div ref={boardRef} onMouseMove={() => setAwake(true)} onClick={() => setAwake(true)}
         style={artStyle} className={`hw-board ${colors ? 'art-ui art-board ' : ''}fixed inset-0 z-[100] overflow-hidden flex items-center justify-center ${awake ? '' : 'cursor-none'}`}>
      {colors && <ArtDesk inline on colors={colors as [string, string, string, string, string, string]} />}
      <div className="relative shrink-0" style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: 'center center' }}>
        <p className="absolute font-semibold" style={{ left: 80, top: 42, fontSize: 13, letterSpacing: '0.34em', color: 'var(--br-text)', opacity: 0.7 }}>Babson Radio</p>

        {display && <p className="hw-board-name">📍 {display.name}</p>}

        <GlassClock />

        {/* Cover and record */}
        <div className="hw-cover absolute" style={{ left: 56, top: 140, width: 500, ['--hw-label' as string]: glow || undefined }}>
          <div className="hw-vinyl" style={{ left: "54%" }} aria-hidden />
          <div className="hw-cover-art flex items-center justify-center" style={{ background: 'linear-gradient(135deg,#003D27,#006644)' }}>
            {np?.art
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={np.art} alt="" className="absolute inset-0 w-full h-full object-cover" />
              : <div className="text-center"><p className="font-display text-br-brass/80">Babson</p><p className="font-display text-white text-6xl">Radio</p></div>}
          </div>
          {onAirNow && <OnAirSign />}
        </div>

        {triviaLive ? (
          <div className="hw-panel absolute" style={{ position: 'absolute', left: 860, top: 204, width: 520, height: 516, padding: '18px 22px' }}>
            <TriviaCard t={triviaLive} now={tvNow} displayId={display?.id ?? null} />
          </div>
        ) : (<>
        {/* Title */}
        <div className="hw-panel absolute" style={{ position: 'absolute', left: 860, top: 216, width: 520, height: 300, padding: '30px 40px' }}>
          <FitTitle marquee={phone} as="div" text={hasSong ? np!.title : 'Babson Radio'} className="hw-board-title" />
          <div className="hw-board-sub">{hasSong ? sub : 'Live from campus'}</div>
        </div>

        {/* Rotating card: numbers, the vote, the next show, sign-up. Each has its own QR code. */}
        <div className="hw-panel absolute" style={{ position: 'absolute', left: 860, top: 532, width: 520, height: 188, padding: '16px 20px' }}>
          <BoardScenes data={data} display={display} listenersNow={listenersNow} />
        </div>
        </>)}

        {/* Equalizer */}
        <div className="hw-well hw-board-well absolute" style={{ left: 56, top: 736, width: 740, height: 110 }} aria-hidden>
          {showEq && (
            <div ref={eqRef} className="hw-eq hw-led hw-big-led" data-on={isPlaying}>
              {BOARD_BARS.map((b, i) => <i key={i} style={{ ['--h' as string]: b.h, animationDelay: `${b.d}s`, animationDuration: `${b.t}s` }} />)}
            </div>
          )}
        </div>

        {/* Reactions */}
        <div className="hw-panel hw-board-react absolute" style={{ position: 'absolute', left: 860, top: 736, width: 520, height: 110, padding: 0 }}>
          <ReactionKeys className="h-full !flex-nowrap !gap-4 px-5" />
        </div>

        {asking && (
          <div className="hw-board-ask" onClick={e => e.stopPropagation()}>
            <div className="hw-panel">
              <h3 style={{ fontSize: 32, fontWeight: 700, color: 'var(--hw-ink, var(--br-text))' }}>Name this screen</h3>
              <p style={{ fontSize: 18, margin: '8px 0 18px', color: 'var(--hw-sub)' }}>People who scan the code join this screen, their reactions show here, and they count toward today&apos;s listeners.</p>
              <input autoFocus value={draft} maxLength={30} onChange={e => setDraft(e.target.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') void saveName() }}
                     placeholder="The Foundry" style={{ width: '100%', fontSize: 26, padding: '12px 16px', borderRadius: 10, color: '#111' }} />
              {err && <p style={{ color: '#ffb4a8', fontSize: 16, marginTop: 8 }}>{err}</p>}
              <div style={{ display: 'flex', gap: 12, marginTop: 18 }}>
                <button className="sk-key hw-pill hw-board-key" disabled={busy} onClick={() => void saveName()}>{busy ? 'Saving…' : 'Save'}</button>
                <button className="sk-key hw-pill hw-board-key" onClick={() => setAsking(false)}>{display ? 'Cancel' : 'Skip'}</button>
              </div>
            </div>
          </div>
        )}

        {/* Pause and exit */}
        <div className={`absolute flex gap-3 transition-opacity duration-500 ${awake ? 'opacity-100' : 'opacity-0 pointer-events-none'}`} style={{ right: 70, top: 24 }}>
          <button onClick={togglePlay} disabled={!canPlay} className="sk-key hw-pill hw-board-key">{isPlaying ? 'Pause' : 'Play'}</button>
          <button onClick={close} className="sk-key hw-pill hw-board-key">Exit</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
