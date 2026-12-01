'use client'

import SongLinks from '@/components/SongLinks'
import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react'
import Link from 'next/link'
import { friendsLine } from '@/lib/presence'
import { useLiveBundle } from '@/lib/liveStore'
import FitTitle from '@/components/FitTitle'
import OnAirSign from '@/components/OnAirSign'
import FullBoard from '@/components/FullBoard'
import AtDisplayChip from '@/components/AtDisplayChip'
import SkipButton from '@/components/SkipButton'
import VolumeKnob from '@/components/VolumeKnob'
import { UNITY, labelOf } from '@/lib/volume'
import { useLiveAudio } from '@/components/useLiveAudio'
import PlayerDialogs from '@/components/PlayerDialogs'
import { ExtrasStack, ReactionKeys } from '@/components/LiveExtras'
import { useArtColor, useArtPalette } from '@/lib/artColor'
import { useArtMain } from '@/components/ArtTheme'
import { useHeld } from '@/lib/settle'
import { useLedSpectrum } from '@/lib/spectrum'

// Equalizer bars: fixed pseudo-random heights and timings so server and client render the same markup.
const CHIP = ['#E8A9A0', '#EBCB8B', '#A8D0A2', '#9CC3DB', '#C9A9D8', '#E6B88A', '#A7D4C7', '#D9A0B8']
const EQ_BARS = Array.from({ length: 40 }, (_, i) => ({ h: 0.4 + ((i * 37) % 10) / 16, d: ((i * 13) % 10) / 10, t: 0.7 + ((i * 53) % 7) / 10 }))

export default function LivePlayer({ pane = false }: { pane?: boolean }) {
  // Phones get a one line title (it shrinks a little, then scrolls) to save space.
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(max-width: 639px)')
    const on = () => setNarrow(q.matches)
    on()
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  const { np, loading, user, isGuest, canListenLive, isPlaying, isBuffering, prompt, setPrompt, guard, setVolume, level, canBoost, fxOn, boostDb, showEq, togglePlay, playHere } = useLiveAudio()
  // Listener count (everyone) and connected friends (names only for verified students, never invisible people) come with the rest of the
  // live page in two shared calls (lib/liveStore.ts): the count from the cached shared half, friends and groups from your own half.
  const live = useLiveBundle({ sections: ['presence'] })
  const listenerCount = live.shared?.presence.count ?? 0
  const friends = live.me?.presence?.friends ?? []
  const groups = live.me?.presence?.groups ?? []
  const hasSong = !!np?.configured && !!np.title
  // Live shows get the ON AIR sign and "Show name with Host" where the artist goes. The auto DJ keeps the artist, no sign.
  const onAir = !!(np?.isLive || np?.isShow || np?.onAirManual)
  // Lines that would change the amp's height wait a moment, in case the data is only reloading. Their space is reserved so nothing jumps.
  const nextHeld = useHeld(hasSong ? np?.next : null, 1000, 5000)
  const previewHeld = useHeld(!loading && !user ? true : null, 1000, 5000)
  const showLineHeld = useHeld(!onAir && np?.showTitle ? np.showTitle : null, 1000, 5000)
  // A music show (the host's Talk / Music switch in the booth): the song is the star, with the show name on top. A talk show with music playing
  // gets a small now-playing bar on the cover instead.
  const musicShow = !!np?.isLive && np.mode === 'music'
  const showName = np?.showTitle || np?.blockTitle || ''
  const mini = !!np?.isLive && np.mode === 'talk' && np.track ? np.track : null
  const subline = musicShow
    ? (np?.artist || '')
    : onAir && np?.showTitle && !np.showOnly
      ? `${np.showTitle}${np.streamer ? ` with ${np.streamer}` : ''}`
      : (np?.artist || 'Babson Radio')
  // Color of the record's center label: always the album picture's dominant color (the station green until a cover loads).
  const artColor = useArtColor(np?.art || undefined)
  const palette = useArtPalette(np?.art || undefined)
  const glow = palette[0] || artColor || ''
  // The cover's own backdrop and filter still follow the page's color mode and the on-air show's color.
  const art = useArtMain()
  const showColor = art.full ? (np?.color || '') : ''

  // Full screen board (for a screen on the wall): just the music, big, over the visualizer.
  const [board, setBoard] = useState(false)
  const [awake, setAwake] = useState(true)
  const boardRef = useRef<HTMLDivElement | null>(null)
  const openBoard = useCallback(() => {
    setBoard(true); setAwake(true)
    queueMicrotask(() => boardRef.current?.requestFullscreen?.().catch(() => {}))
  }, [])
  const closeBoard = useCallback(() => {
    setBoard(false)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }, [])
  useEffect(() => {
    if (!board) return
    const onFs = () => { if (!document.fullscreenElement) setBoard(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeBoard() }
    document.addEventListener('fullscreenchange', onFs)
    window.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('fullscreenchange', onFs); window.removeEventListener('keydown', onKey) }
  }, [board, closeBoard])
  // Tell the emoji rain the board is up, so reactions from phones fall big over it (even if the browser refuses full screen).
  useEffect(() => {
    if (!board) return
    document.body.dataset.board = '1'
    return () => { delete document.body.dataset.board }
  }, [board])
  // Controls fade away a few seconds after the mouse stops, so the board stays clean.
  useEffect(() => {
    if (!board || !awake) return
    const t = setTimeout(() => setAwake(false), 3500)
    return () => clearTimeout(t)
  }, [board, awake])
  const eqRef = useRef<HTMLDivElement | null>(null)
  const boardEqRef = useRef<HTMLDivElement | null>(null)
  useLedSpectrum(eqRef, isPlaying && showEq)
  useLedSpectrum(boardEqRef, isPlaying && board && showEq, 12)
  const [clock, setClock] = useState(0)
  useEffect(() => { const t = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(t) }, [])
  // Progress between polls: elapsed at the time of the last poll plus the seconds since.
  const pct = np && np.duration > 0
    ? Math.min(100, ((np.elapsed + Math.max(0, clock - np.receivedAt) / 1000) / np.duration) * 100) : 0


  // The card keeps one fixed height: the room held for the optional "On air" and "Next" lines is
  // given back as even spacing between everything in the card when those lines are empty.
  const panelRef = useRef<HTMLDivElement | null>(null)
  const nextRef = useRef<HTMLParagraphElement | null>(null)
  useLayoutEffect(() => {
    const el = panelRef.current
    if (!el) return
    const fit = () => {
      el.style.minHeight = ''
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const nextH = nextRef.current?.offsetHeight ?? 0
      const slack = (showLineHeld ? 0 : 1.5 * rem) + (nextHeld ? Math.max(0, 2.5 * rem - nextH) : 3 * rem)
      el.style.minHeight = `${el.offsetHeight + slack}px`
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  })

  return (
    <>
    <div className={`relative ${pane ? '' : ''}`}>
      {musicShow && showName && (
        <div className="mb-6 text-center" aria-live="polite">
          <p className="hw-sub text-xs font-semibold">On air</p>
          <p className="font-display text-br-dk-text text-2xl sm:text-3xl line-clamp-2">{showName}</p>
        </div>
      )}
      <div className={`flex flex-col gap-5 sm:gap-8 ${pane ? 'lg:grid lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:items-center' : 'md:flex-row md:items-center md:gap-12'}`}>

        {/* Cover on the desk, record peeking out, ON AIR sign on its corner (live shows only) */}
        <div className={`relative w-full max-w-[16rem] sm:max-w-[24rem] mx-auto pr-[28%] shrink-0 ${pane ? 'lg:max-w-[37rem] lg:mx-0' : ''}`}>
          <div className="hw-cover" style={glow ? ({ ['--hw-label' as string]: glow }) : undefined}>
            <div className="hw-vinyl" aria-hidden />
            <div className="hw-cover-art flex items-center justify-center"
                 style={showColor ? { background: `linear-gradient(135deg, ${showColor}, ${showColor}66 70%, #000000aa)` } : { background: 'linear-gradient(135deg,#003D27,#006644)' }}>
              {np?.art ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={np.art} alt={hasSong ? `Cover for ${np.title}` : ''} className="absolute inset-0 w-full h-full object-cover"
                     style={art.full ? undefined : { filter: 'var(--cover-filter)' }} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src="/beaver.png" alt="" className="w-[62%] h-auto drop-shadow-[0_3px_6px_rgba(0,0,0,.45)]" />
              )}
              {mini && (
                <div className="absolute inset-x-0 bottom-0 flex items-center gap-2.5 bg-black/70 px-2.5 py-2 backdrop-blur-sm" role="status" aria-label={mini.bed ? 'Background music' : 'Now playing'}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mini.art || '/beaver.png'} alt="" className={`h-9 w-9 shrink-0 rounded object-cover ${mini.art ? '' : 'bg-[#1B1B18] p-1 object-contain'}`} />
                  <span className="min-w-0 leading-tight">
                    <span className="block text-xs font-semibold text-br-gold">{mini.bed ? 'Background music' : 'Now playing'}</span>
                    <span className="block truncate text-sm text-white">{mini.title}{mini.artist ? ` · ${mini.artist}` : ''}</span>
                  </span>
                </div>
              )}
            </div>
            {onAir && <OnAirSign />}
          </div>
        </div>

        {/* The amp */}
        <div ref={panelRef} className="hw-panel hw-big min-w-0 max-sm:-mx-4 flex flex-col justify-between">
          <FitTitle marquee={narrow} lines={narrow ? 1 : 2} text={hasSong ? np!.title : 'Live Stream'} className="hw-title hw-title-fit text-[2.75rem] lg:text-[3.1rem]" />
          <p className="hw-sub !text-br-dk-text text-lg font-semibold line-clamp-2 mt-0.5">
            {hasSong ? subline : 'Babson College — Internet Radio'}
          </p>
          {showLineHeld && <p className="hw-sub text-sm mt-1">{`On air: ${showLineHeld}`}</p>}
          <div className={`hw-prog mt-5 ${hasSong && np!.duration > 0 ? '' : 'invisible'}`} aria-hidden><i style={{ width: `${hasSong && np!.duration > 0 ? pct : 0}%` }} /></div>
          {nextHeld && <p ref={nextRef} className="hw-sub text-sm mt-2 line-clamp-2">{`Next: ${nextHeld.title}${nextHeld.artist ? ` · ${nextHeld.artist}` : ''}`}</p>}

          {previewHeld && (
            <p className="hw-sub text-sm mt-3">
              You are previewing the live stream. <Link href="/auth" className="text-br-gold underline">Sign in</Link> or{' '}
              <Link href="/auth" className="text-br-gold underline">create a free account</Link> for reminders, friends and more.
            </p>
          )}
          {!loading && !canListenLive && (
            <p className="hw-sub text-sm mt-3">
              {!user
                ? <>Sign in or <Link href="/auth?mode=create" className="text-br-gold underline">create an account</Link> to listen.</>
                : isGuest
                  ? <>Listening is unavailable. Try again.</>
                  : <>Verify your email to listen. <Link href="/auth" className="text-br-gold underline">Continue</Link>.</>}
            </p>
          )}

          {showEq && (
            <div className="hw-well mt-3" aria-hidden>
              <div ref={eqRef} className="hw-eq hw-led" data-on={isPlaying}>
                {EQ_BARS.map((b, i) => (
                  <i key={i} style={{ ['--h' as string]: b.h, animationDelay: `${b.d}s`, animationDuration: `${b.t}s` }} />
                ))}
              </div>
            </div>
          )}

          {/* Volume knob, play knob, skip knob */}
          <div className="grid grid-cols-3 items-start gap-4 mt-5">
            <div className="justify-self-center"><VolumeKnob value={level} onChange={setVolume} max={canBoost && fxOn ? 1 : UNITY} unity={UNITY} boostDb={boostDb} boost={canBoost && fxOn} valueText={labelOf(level)} /></div>
            <div className="justify-self-center pt-1">
              <button
                onClick={togglePlay}
                disabled={!canListenLive}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                aria-pressed={isPlaying}
                className="sk-btn hw-knob disabled:opacity-40 w-[84px] h-[84px] rounded-full flex items-center justify-center"
              >
                {isBuffering ? (
                  <svg className="w-7 h-7 animate-spin text-current" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                  </svg>
                ) : isPlaying ? (
                  <svg className="w-7 h-7 text-current" fill="currentColor" viewBox="0 0 24 24">
                    <rect x="6" y="4" width="4" height="16" rx="1"/>
                    <rect x="14" y="4" width="4" height="16" rx="1"/>
                  </svg>
                ) : (
                  <svg className="w-7 h-7 text-current translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z"/>
                  </svg>
                )}
              </button>
            </div>
            <div className="justify-self-center pt-3"><SkipButton np={np} /></div>
          </div>
          {guard.notice && (
            <p role="status" className="text-br-gold text-sm mt-3 text-center">{guard.notice}</p>
          )}

          <ReactionKeys className="mt-6" />

          {/* Song links and full screen on one row of keys */}
          <div className="flex items-center gap-3 mt-6">
            {hasSong && !np!.showOnly && !np!.isLive && <SongLinks keys title={np!.title} artist={np!.artist} />}
            <button onClick={openBoard} className="hidden lg:inline-flex sk-key hw-pill items-center gap-2 h-8 px-4 rounded-lg text-sm font-semibold ml-auto shrink-0">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>
              Full screen
            </button>
          </div>

          {/* Tuned in: count and a stack of initials, on its own line */}
          {listenerCount > 0 && (
            <div className="flex items-center gap-3 mt-4">
              <span className="text-sm font-semibold text-br-dk-text shrink-0">{listenerCount} tuned in</span>
              <span className="flex -space-x-2 min-w-0" aria-label={friends.length > 0 ? friendsLine(friends) : undefined}>
                {friends.slice(0, 12).map((f, i) => (
                  <span key={`${f.firstName}-${i}`} className="hw-chip" style={{ background: CHIP[i % CHIP.length], zIndex: 20 - i }} title={f.firstName}>{f.firstName[0]?.toUpperCase()}</span>
                ))}
                {listenerCount > Math.min(friends.length, 12) && (
                  <span className="hw-chip hw-chip-more">+{listenerCount - Math.min(friends.length, 12)}</span>
                )}
              </span>
            </div>
          )}
          {groups.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-sm text-br-gold">
              {groups.slice(0, 3).map(g => <li key={g.text}>{g.text}</li>)}
            </ul>
          )}
        </div>
      </div>
      <PlayerDialogs a={{ guard, prompt, setPrompt, playHere }} />
    </div>
    <AtDisplayChip />
    <div className="mt-8 empty:hidden"><ExtrasStack compact={pane} /></div>
    {board && <FullBoard boardRef={boardRef} eqRef={boardEqRef} showEq={showEq} np={np} hasSong={hasSong} onAir={onAir} glow={glow} awake={awake} setAwake={setAwake} listenersNow={listenerCount}
                         isPlaying={isPlaying} canPlay={canListenLive} togglePlay={togglePlay} close={closeBoard} />}
    </>
  )
}
