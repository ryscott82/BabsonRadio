'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useNowPlaying } from '@/lib/nowplaying'
import { UNITY, DEFAULT_POS, boostOf, gainOf, savedPos, isSafariEngine } from '@/lib/volume'
import { useListenGuard } from '@/lib/listenGuard'
import { takeTryIt } from '@/lib/splash'
import { clearEqBlock, setEqNote, blockEq, eqBlocked, verifyAnalyser, eqDebug, corsResult, applyVolume, elementVolumeWorks, attachSpectrum, probeCors, registerAudio, sharedAudio, setBoostDb, wakeSpectrum } from '@/lib/spectrum'

const STREAM_URL = process.env.NEXT_PUBLIC_STREAM_URL ?? ''

/**
 * The live stream: play and pause, the volume knob (in dB, lib/volume.ts), the equalizer check, the listening check-in and the
 * sign-up nudge for signed-out listeners. Used by the phone player (LivePlayer) and by the receiver in the listening room.
 * Mount it in one place on a page at a time: the room and the phone player are never on screen together (lib/useRoomWide.ts).
 */
export function useLiveAudio() {
  const [isPlaying, setIsPlaying]     = useState(false)
  const [isBuffering, setIsBuffering] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  // The audio element outlives this component (it's shared at module level), so coming back to Live from another page
  // re-adopts the stream that's still playing instead of showing "paused".
  useEffect(() => {
    const el = sharedAudio()
    if (!el) return
    audioRef.current = el
    const onWait = () => setIsBuffering(true)
    const onPlay = () => { setIsBuffering(false); setIsPlaying(true) }
    const onPause = () => { setIsBuffering(false); setIsPlaying(false) }
    el.addEventListener('waiting', onWait); el.addEventListener('playing', onPlay); el.addEventListener('pause', onPause)
    queueMicrotask(() => { if (!el.paused && !el.ended) setIsPlaying(true) })
    return () => { el.removeEventListener('waiting', onWait); el.removeEventListener('playing', onPlay); el.removeEventListener('pause', onPause) }
  }, [])
  const { loading, user, canListenLive: memberListen, isGuest } = useAuth()
  // Signed-out visitors can preview the live stream; they get a sign-up prompt every 5 minutes of listening.
  const previewing = !loading && !user
  const canListenLive = memberListen || previewing
  const [prompt, setPrompt] = useState(false)
  const np = useNowPlaying()
  const stopPlayback = useCallback(() => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.src = '' }
    setIsPlaying(false); setIsBuffering(false)
  }, [])
  const guard = useListenGuard(isPlaying, stopPlayback)
  // Knob travel is in dB (lib/volume.ts): -12 dB to 0 dB is the stream's own level, 0 dB to +5 dB is the boost with a soft clipper
  // (needs a stream that allows Web Audio, and not Safari, where the knob stops at 0 dB). The far left stop is off.
  const [volume, setVolume] = useState(DEFAULT_POS)
  const [canBoost, setCanBoost] = useState(false)
  const safariRef = useRef(false)
  // Whether this browser lets the page read the stream's audio: null until known (the equalizer shows meanwhile), false hides the equalizer and the boost range.
  const [eqOk, setEqOk] = useState<boolean | null>(null)
  useEffect(() => {
    const safari = isSafariEngine(navigator.userAgent, navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))
    safariRef.current = safari
    probeCors(STREAM_URL).then(v => { setCanBoost(v && !safari); setEqOk(v) }).catch(() => setEqOk(false))
    try {
      const start = savedPos(Number(localStorage.getItem('br-vol3') ?? NaN), Number(localStorage.getItem('br-vol2') ?? NaN))
      if (start !== null) queueMicrotask(() => setVolume(start))
    } catch { /* ignore */ }
  }, [])
  // Staff can switch the browser audio processing off for everyone (admin dashboard): no analyser, no boost.
  const fxOn = np?.audioFx !== false
  const fxRef = useRef(true)
  useEffect(() => { fxRef.current = fxOn }, [fxOn])
  const level = canBoost && fxOn ? volume : Math.min(volume, UNITY)
  const boostDb = boostOf(level)
  useEffect(() => {
    if (audioRef.current) applyVolume(audioRef.current, gainOf(level))
    setBoostDb(boostDb)
    try { localStorage.setItem('br-vol3', String(volume)) } catch { /* ignore */ }
  }, [volume, level, boostDb])
  // Browsers that don't let the page read the stream's sound have no real equalizer and no boost, so those controls are not shown.
  const showEq = fxOn && eqOk !== false

  // Stop immediately if access lapses (sign-out).
  useEffect(() => {
    if (!loading && !canListenLive && audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ''
      queueMicrotask(() => { setIsPlaying(false); setIsBuffering(false) })
    }
  }, [loading, canListenLive])

  // Every 5 minutes of listening while signed out, invite them to make an account (the audio keeps playing).
  useEffect(() => {
    if (!isPlaying || !previewing) return
    let seconds = 0, total = 0
    const t = setInterval(() => {
      // Signed-out visitors get 10 minutes, then the stream stops and the sign-in invitation shows.
      if (++total >= 600) { stopPlayback(); setPrompt(true); return }
      if (++seconds >= 300) { seconds = 0; setPrompt(true) }
    }, 1000)
    return () => clearInterval(t)
  }, [isPlaying, previewing, stopPlayback])
  useEffect(() => { if (user) queueMicrotask(() => setPrompt(false)) }, [user])

  // Being counted as tuned in is part of the listening check-in (lib/listenGuard.ts): one call at play, one about every 12 minutes, one at stop.

  // Adding ?eqdebug=1 to the address shows a one-line readout of the equalizer's state (for finding out why the bars look fake on a phone).
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('eqdebug')) return
    clearEqBlock() // a debug visit always retries the equalizer, so an earlier failed attempt can't hide the result
    const d = document.createElement('div')
    d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#000;color:#0f0;font:12px monospace;padding:4px 8px'
    document.body.appendChild(d)
    const t = setInterval(() => { d.textContent = `${eqDebug()} playing:${audioRef.current ? !audioRef.current.paused : '-'}` }, 400)
    return () => { clearInterval(t); d.remove() }
  }, [])

  // Warm the cross-origin check now so the first tap on Play isn't delayed by it.
  useEffect(() => { probeCors(STREAM_URL).catch(() => {}) }, [])

  async function togglePlay() {
    if (!canListenLive) return
    wakeSpectrum()
    if (!audioRef.current) {
      const el = new Audio()
      // Real equalizer needs a cross-origin-readable stream. Only opt in when the server allows it, so playback never breaks.
      // Don't wait for the check when it has already finished: on a phone the audio context has to be created and woken inside the tap itself.
      const corsOk = corsResult() ?? await probeCors(STREAM_URL)
      // Safari fails the test request but may still let the player read the stream: try it anyway and watch it (see verifyAnalyser).
      const tryAnyway = !corsOk && !eqBlocked()
      if (!corsOk) setEqNote(tryAnyway ? 'trying' : 'skipped (blocked earlier this session)')
      let attached = false
      if ((fxRef.current || !elementVolumeWorks()) && (corsOk || tryAnyway)) { el.crossOrigin = 'anonymous'; attached = attachSpectrum(el); if (!attached) el.removeAttribute('crossorigin') }
      audioRef.current = el
      registerAudio(el)
      applyVolume(audioRef.current, gainOf(level)); setBoostDb(boostDb)
      wireAudio(el)
      if (attached && tryAnyway) {
        verifyAnalyser(el, () => { setCanBoost(!safariRef.current); setEqOk(true) }, () => {
          // No sound could be read: drop the analyser and carry on with a plain player (a new element, since this one is routed through it).
          blockEq(); setCanBoost(false); setEqOk(false)
          const was = !el.paused
          el.pause(); el.src = ''
          const plain = new Audio()
          audioRef.current = plain; registerAudio(plain)
          applyVolume(plain, gainOf(level)); setBoostDb(0)
          wireAudio(plain)
          if (was) startAudio()
        })
      }
    }

    if (isPlaying) {
      audioRef.current.pause()
      audioRef.current.src = ''
      setIsPlaying(false)
    } else {
      if (!(await guard.begin())) return
      startAudio()
    }
  }

  // The first-visit splash's "Try it out" starts the stream here, from the same tap.
  const tryRef = useRef({ go: () => {}, playing: false, ok: false })
  useEffect(() => { tryRef.current = { go: () => { void togglePlay() }, playing: isPlaying, ok: canListenLive } })
  useEffect(() => {
    const run = () => { if (takeTryIt() && tryRef.current.ok && !tryRef.current.playing) tryRef.current.go() }
    window.addEventListener('br:try-it', run)
    run()
    return () => window.removeEventListener('br:try-it', run)
  }, [])

  function wireAudio(el: HTMLAudioElement) {
    el.addEventListener('waiting', () => setIsBuffering(true))
    el.addEventListener('playing', () => setIsBuffering(false))
    el.addEventListener('pause', () => { setIsBuffering(false); setIsPlaying(false) })
  }

  function startAudio() {
    if (!audioRef.current) {
      audioRef.current = new Audio(STREAM_URL)
      audioRef.current.addEventListener('waiting', () => setIsBuffering(true))
      audioRef.current.addEventListener('playing', () => setIsBuffering(false))
    }
    setIsBuffering(true)
    audioRef.current.src = STREAM_URL
    audioRef.current.play().then(() => setIsPlaying(true)).catch(console.error)
  }

  /** The person chose to listen here: the other device stops at its next check-in. */
  async function playHere() {
    if (await guard.begin(true)) startAudio()
  }

  return { np, loading, user, isGuest, previewing, canListenLive, isPlaying, isBuffering, prompt, setPrompt, guard,
    volume, setVolume, level, canBoost, fxOn, boostDb, eqOk, showEq, togglePlay, playHere }
}
export type LiveAudio = ReturnType<typeof useLiveAudio>
