'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { errText, library, loadPref, mmss, savePref, trackUrl, type Track } from './helper'
import { Btn, Ic, Knob, Led } from './es2/Stage'
import { enqueue, fadeGains, faderGains, leadSeconds, queueSeconds, removeAt, tapAction } from '@/lib/boothQueue'
import { SPEED_RANGE, autoFadeLabel, autoFadeMs, bpmAt, clampSpeed, resample, speedText } from '@/lib/deckAudio'
import { analyse, type Analysis } from './deckAnalysis'

// Tracks from the station's library (through the studio helper): beds for talk shows, or search the whole library.
// Tap a song: it plays when nothing is playing (or only a bed), otherwise it goes to the queue; double tap plays it now. The queue
// plays on its own and each song crossfades into the next (one fixed 3 second blend). Beds loop and are never queued.
// Two audio players take turns so one can fade out while the next fades in. The Music dial sets the music's volume only.
// Also plays a station ID (from the clock) and the ad break (the Ads playlist, one after another).
// Digital DJ decks (the "Show Digital DJ Decks" key, in any show): the two players are decks A and B, drawn in the centre. Tapping a song
// while one plays cues it on the other deck (no queue). Each deck has its own Track volume and Speed (plus or minus 8 percent, the
// tempo follows), and a waveform of the whole track: tap it to jump, or to set where a cued song starts. Auto-fade slides the A/B fader
// across in 8 beats of the playing song (3 seconds when its tempo is unknown), or drag the fader by hand. A cued song also starts by
// itself when the playing one ends. Hiding the decks puts speed and track volume back to normal for the queue.

const FADE_IN_MS = 1500, FADE_OUT_MS = 3000, GLIDE_MS = 400, TAP_WAIT_MS = 280, ID_FADE_MS = 800, XFADE_S = 3 // one fixed blend/fade time: fewer options for new hosts; the Music dial does anything more specific

type SinkAudio = HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }
const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
const startVolume = () => Number(loadPref('musicVolume', '0.6')) || 0.6

export default function MusicPlayer({ getToken, live, output, idCue, adCue, onAired, onIdle, onTrack, onAds, decks: decksOn, onDecks }: {
  getToken: () => Promise<string>
  live: boolean
  output: string
  idCue: number
  adCue: number
  /** A track started on air while live (for the play log and the listeners' now-playing). */
  onAired: (t: Track) => void
  /** The music stopped, or an ad or station ID is playing: listeners have no song to show. */
  onIdle?: () => void
  /** The track that is playing now (null when nothing plays). */
  onTrack?: (t: Track | null) => void
  /** The ad break is playing (true from the first ad until the last one ends). */
  onAds?: (playing: boolean) => void
  /** The Digital DJ decks are showing (the centre of the panel). */
  decks: boolean
  onDecks: (on: boolean) => void
}) {
  const decks = useRef<SinkAudio[]>([])
  const act = useRef(0)                 // which player carries the current song
  const gain = useRef([1, 1])           // each player's fade, 0 to 1, under the Music dial
  const tvol = useRef([1, 1])           // decks: each deck's Track volume, 0 to 1
  const [tvolSt, setTvolSt] = useState([1, 1])
  const speedRef = useRef([0, 0])       // decks: each deck's speed, -0.08 to +0.08
  const [speed, setSpeedSt] = useState([0, 0])
  const decksRef = useRef(decksOn)
  const [dpos, setDpos] = useState([0, 0]), [ddur, setDdur] = useState([0, 0]) // each deck's place and length
  const [run, setRun] = useState([false, false])                               // each deck is playing (heard or not)
  const seekTo = useRef<(number | null)[]>([null, null])                      // a start point waiting for the track to load
  const [anal, setAnal] = useState<Record<string, Analysis | 'wait' | 'none'>>({})
  const afId = useRef(0)                                                       // the Auto-fade running
  const [fading, setFading] = useState(false)
  const faderRef = useRef(0)
  const dial = useRef(startVolume())
  const fade = useRef(0)                // id of the single-player fade running
  const xfId = useRef(0), xfBusy = useRef(false) // the crossfade running
  const [all, setAll] = useState(false)
  const [view, setView] = useState<'lib' | 'queue'>('lib')
  const [midEl, setMidEl] = useState<HTMLElement | null>(null) // the centre panel, where the decks are drawn in Music show
  const [over, setOver] = useState(-1)                         // the deck a song is being dragged over
  const tracksRef = useRef<Track[]>([])
  const [cue, setCueState] = useState<Track | null>(null) // Music show: the song waiting on the other deck
  const cueRef = useRef<Track | null>(null)
  const [fader, setFader] = useState(0)                    // where the A/B crossfader sits: 0 = deck A, 1 = deck B
  const [deck, setDeck] = useState(0)                      // act.current, for drawing
  const setCue = useCallback((t: Track | null) => { cueRef.current = t; setCueState(t) }, [])
  const [q, setQ] = useState('')
  const [tracks, setTracks] = useState<Track[] | null>(null)
  useEffect(() => { tracksRef.current = tracks ?? [] }, [tracks])
  useEffect(() => { queueMicrotask(() => setMidEl(document.getElementById('mid'))) }, [])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [cur, setCur] = useState<Track | null>(null)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const [dur, setDur] = useState(0)
  const [volume, setVolume] = useState(startVolume)
  const [queue, setQueueState] = useState<Track[]>([])
  const curRef = useRef<Track | null>(null)
  const queueRef = useRef<Track[]>([])
  const adsRef = useRef<Track[]>([])    // an ad break plays through before the queue goes on
  const xfadeRef = useRef(XFADE_S)
  const setQueue = useCallback((next: Track[]) => { queueRef.current = next; setQueueState(next) }, [])

  const apply = useCallback(() => { decks.current.forEach((d, i) => { d.volume = clamp01(dial.current * gain.current[i] * (decksRef.current ? tvol.current[i] : 1)) }) }, [])
  /** The deck's playback speed (1 when the decks are hidden). defaultPlaybackRate too, so loading a new song keeps it. */
  const rate = useCallback((i: number) => {
    const a = decks.current[i]
    if (!a) return
    const r = decksRef.current ? 1 + speedRef.current[i] : 1
    a.defaultPlaybackRate = r; a.playbackRate = r
  }, [])
  /** A new song on a deck starts at full Track volume. */
  const freshVol = useCallback((i: number) => { tvol.current[i] = 1; setTvolSt([...tvol.current]) }, [])

  // The audio players. Each reports only while it carries the current song.
  const api = useRef<{ advance: () => void; check: (a: SinkAudio) => void; recover: () => void }>({ advance: () => {}, check: () => {}, recover: () => {} })
  useEffect(() => {
    const list = [0, 1].map(i => {
      const a = new Audio() as SinkAudio
      a.crossOrigin = 'anonymous'; a.preload = 'auto'
      const mine = () => act.current === i
      const time = () => {
        const d = Number.isFinite(a.duration) ? a.duration : 0
        setDpos(p => { const n = [...p]; n[i] = a.currentTime; return n }); setDdur(p => (p[i] === d ? p : Object.assign([...p], { [i]: d })))
        if (!mine()) return
        setPos(a.currentTime); setDur(d)
      }
      a.addEventListener('timeupdate', () => { time(); if (mine()) api.current.check(a) })
      a.addEventListener('loadedmetadata', () => {
        const at = seekTo.current[i]
        if (at !== null && Number.isFinite(a.duration)) { a.currentTime = at * a.duration; seekTo.current[i] = null }
        time()
      })
      a.addEventListener('seeked', time)
      a.addEventListener('play', () => { setRun(r => Object.assign([...r], { [i]: true })); if (mine()) setPlaying(true) })
      a.addEventListener('pause', () => { setRun(r => Object.assign([...r], { [i]: false })); if (mine()) setPlaying(false) })
      a.addEventListener('ended', () => { if (mine()) api.current.advance() })
      a.addEventListener('error', () => { if (mine()) api.current.recover() })
      return a
    })
    decks.current = list
    return () => { list.forEach(a => { a.pause(); a.src = '' }) }
  }, [])
  useEffect(() => { decks.current.forEach(a => a.setSinkId?.(output).catch(() => setError('Could not use that music output.'))) }, [output])

  // Search: typing searches the tab that is open. All tracks is music only (no beds, station IDs or recorded shows); Beds is the beds.
  const searching = q.trim().length > 0
  useEffect(() => {
    let stop = false
    const t = setTimeout(async () => {
      setLoading(true); setError('')
      try { const r = await library(await getToken(), all ? 'all' : 'beds', q); if (!stop) setTracks(r) }
      catch (e) { if (!stop) { setError(errText(e)); setTracks([]) } }
      finally { if (!stop) setLoading(false) }
    }, searching ? 250 : 0)
    return () => { stop = true; clearTimeout(t) }
  }, [all, q, searching, getToken])

  useEffect(() => { savePref('musicVolume', String(volume)) }, [volume])
  // The dial glides to its new place so the music never jumps.
  useEffect(() => {
    const from = dial.current, t0 = performance.now()
    let raf = 0
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / GLIDE_MS)
      dial.current = from + (volume - from) * k
      apply()
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [volume, apply])

  /** Fades the current song's player to a level (0 to 1) over ms. A newer fade cancels this one. */
  const ramp = useCallback((to: number, ms: number) => new Promise<void>(done => {
    const id = ++fade.current, i = act.current, from = gain.current[i], t0 = performance.now()
    const step = () => {
      if (id !== fade.current) return done()
      const k = Math.min(1, (performance.now() - t0) / ms)
      gain.current[i] = from + (to - from) * k
      apply()
      if (k < 1) requestAnimationFrame(step); else done()
    }
    requestAnimationFrame(step)
  }), [apply])

  const announce = useCallback((t: Track) => {
    curRef.current = t; setCur(t)
    if (live && !t.ad && !t.stationId) onAired(t)
  }, [live, onAired])

  /** Starts a song with nothing else playing (or after the old one fades out quickly). */
  const fresh = useCallback(async (t: Track, opts: { loop?: boolean; fadeIn?: boolean } = {}) => {
    xfId.current++; xfBusy.current = false
    const other = decks.current[1 - act.current]
    if (other) { other.pause(); gain.current[1 - act.current] = 0 }
    const a = decks.current[act.current]
    if (!a) return
    if (!a.paused) { await ramp(0, 600); a.pause() }
    if (a.dataset.tid !== t.id) freshVol(act.current)
    a.src = trackUrl(t.id, await getToken()); a.dataset.tid = t.id
    a.loop = opts.loop ?? t.bed
    fade.current++
    gain.current[act.current] = opts.fadeIn === false ? 1 : 0; apply()
    await a.play()
    announce(t); setFader(act.current)
    if (opts.fadeIn !== false) void ramp(1, FADE_IN_MS)
  }, [ramp, getToken, apply, announce, freshVol])

  /** The next song starts on the other player while this one fades out (equal power, so the loudness stays level). */
  const cross = useCallback(async (t: Track, ms: number) => {
    xfBusy.current = true
    const id = ++xfId.current, out = act.current, inn = 1 - out
    const oa = decks.current[out], ia = decks.current[inn]
    if (!oa || !ia) { xfBusy.current = false; return }
    fade.current++ // a single-player fade must not fight this one
    try {
      ia.pause()
      if (ia.dataset.tid !== t.id || !ia.src) { freshVol(inn); ia.src = trackUrl(t.id, await getToken()); ia.dataset.tid = t.id } // a cued song is already loaded
      else ia.currentTime = 0
      ia.loop = t.bed
      gain.current[inn] = 0; apply()
      await ia.play()
      if (id !== xfId.current) return
      act.current = inn; setDeck(inn)
      announce(t); setPlaying(true)
      const t0 = performance.now()
      await new Promise<void>(done => {
        const step = () => {
          if (id !== xfId.current) return done()
          const k = Math.min(1, (performance.now() - t0) / ms), g = fadeGains(k)
          gain.current[out] = g.out; gain.current[inn] = g.in; apply()
          setFader(inn === 1 ? k : 1 - k) // the crossfader follows the fade
          if (k < 1) requestAnimationFrame(step); else done()
        }
        requestAnimationFrame(step)
      })
      if (id === xfId.current) { oa.pause(); gain.current[out] = 0; gain.current[inn] = 1; apply() }
    } finally { if (id === xfId.current) xfBusy.current = false }
  }, [getToken, apply, announce, freshVol])

  /** Plays a song now: a crossfade if something is playing and the fade is on, otherwise it fades in. */
  const play = useCallback(async (t: Track, opts: { loop?: boolean; fadeIn?: boolean; crossMs?: number } = {}) => {
    setError('')
    try {
      const a = decks.current[act.current]
      const running = !!a && !a.paused && !a.ended
      const ms = opts.crossMs ?? xfadeRef.current * 1000
      if (running && opts.fadeIn !== false && ms >= 300) await cross(t, ms)
      else await fresh(t, opts)
    } catch (e) { setError(e instanceof DOMException ? 'Could not play that track.' : errText(e)) }
  }, [cross, fresh])

  /** The cued deck becomes the playing one at full level (the playing song ended, or nothing else is playing). */
  const takeCue = () => {
    const t = cueRef.current, from = act.current, to = 1 - from
    const ia = decks.current[to], oa = decks.current[from]
    if (!t || !ia || !oa) return false
    afId.current++; setFading(false); xfId.current++; xfBusy.current = false; fade.current++
    oa.pause(); gain.current[from] = 0; gain.current[to] = 1; apply()
    act.current = to; setDeck(to); setCue(null); faderRef.current = to; setFader(to)
    if (ia.paused) void ia.play().catch(() => setError('Could not play that track.'))
    announce(t); setPlaying(true)
    return true
  }

  // One song ended by itself: an ad break goes first, then the queue.
  const advance = () => {
    const ad = adsRef.current.shift()
    if (ad) { void play(ad, { loop: false, fadeIn: false }); return }
    if (takeCue()) return
    const next = queueRef.current[0]
    if (next) { setQueue(queueRef.current.slice(1)); void play(next, { loop: false, fadeIn: false }) }
  }
  // Near the end of a song with something queued, start the crossfade so it finishes as the song does.
  const check = (a: SinkAudio) => {
    const next = queueRef.current[0], c = curRef.current
    if (!next || xfBusy.current || a.loop || !c || c.ad || c.stationId || adsRef.current.length) return
    const lead = leadSeconds(a.duration, xfadeRef.current)
    const left = a.duration - a.currentTime
    if (lead > 0 && left <= lead) { setQueue(queueRef.current.slice(1)); void play(next, { crossMs: Math.max(300, left * 1000) }) }
  }
  const recover = async () => {
    const t = curRef.current, a = decks.current[act.current]
    if (!t || !a) return
    const at = a.currentTime
    try { a.src = trackUrl(t.id, await getToken()); a.dataset.tid = t.id; a.currentTime = at; await a.play() } catch { setError('The music stopped. Press Play to try again.') }
  }

  useEffect(() => { api.current = { advance, check, recover } })

  const lastId = useRef(idCue), lastAd = useRef(adCue)
  useEffect(() => {
    if (idCue === lastId.current) return
    lastId.current = idCue
    ;(async () => {
      try {
        const ids = await library(await getToken(), 'ids')
        if (!ids.length) return setError('No station IDs in the library yet.')
        await play(ids[Math.floor(Math.random() * ids.length)], { loop: false, crossMs: ID_FADE_MS })
      } catch (e) { setError(errText(e)) }
    })()
  }, [idCue, getToken, play])
  useEffect(() => {
    if (adCue === lastAd.current) return
    lastAd.current = adCue
    ;(async () => {
      try {
        const ads = await library(await getToken(), 'ads')
        if (!ads.length) return setError('No ads in the library yet.')
        adsRef.current = ads.slice(1)
        await play(ads[0], { loop: false, fadeIn: false })
      } catch (e) { setError(errText(e)) }
    })()
  }, [adCue, getToken, play])

  // ── Decks ──
  /** Loads a song on the deck that is not playing, ready to fade in. It starts at the top (tap its waveform to start somewhere else). */
  const cueTrack = useCallback(async (t: Track) => {
    setError('')
    if (xfBusy.current) xfId.current++ // a fade in progress finishes where it is
    afId.current++; setFading(false)
    const i = 1 - act.current, free = decks.current[i]
    if (!free) return
    try {
      free.pause(); gain.current[i] = 0; apply()
      seekTo.current[i] = null; freshVol(i)
      free.src = trackUrl(t.id, await getToken()); free.dataset.tid = t.id; free.loop = false; free.load()
      setCue(t)
    } catch (e) { setError(errText(e)) }
  }, [apply, getToken, setCue, freshVol])

  /** Where the A/B fader sits (0 = A, 1 = B). Moving it toward the cued deck starts that deck; reaching the end hands the song over. */
  const setFaderPos = (pos: number) => {
    const t = cueRef.current, from = act.current as 0 | 1, to = 1 - from
    const ia = decks.current[to], oa = decks.current[from]
    if (!t || !ia || !oa) { faderRef.current = from; setFader(from); return true }
    faderRef.current = pos; setFader(pos)
    const { gains, across } = faderGains(pos, from)
    gain.current[0] = gains[0]; gain.current[1] = gains[1]; apply()
    if (ia.paused && gains[to] > 0.01) { ia.loop = t.bed; void ia.play().catch(() => setError('Could not play that track.')) }
    if (across) {
      oa.pause(); gain.current[from] = 0; gain.current[to] = 1; apply()
      act.current = to; setDeck(to); setCue(null); announce(t); setPlaying(true)
      return true
    }
    return false
  }
  /** The fader, by hand: an Auto-fade that is running gives way. */
  const moveFader = (pos: number) => {
    afId.current++; setFading(false); xfId.current++; xfBusy.current = false; fade.current++
    setFaderPos(pos)
  }
  /** The tempo of the song on a deck (from its analysis), or null. */
  const bpmOf = (i: number) => { const t = i === deck ? cur : cue; const x = t ? anal[t.id] : undefined; return x && typeof x === 'object' ? x.bpm : null }
  /** Auto-fade: the fader slides to the cued deck in 8 beats of the playing song (3 seconds without a tempo). With nothing playing it just starts. */
  const autoFade = () => {
    if (!cueRef.current) return
    const from = act.current, a = decks.current[from]
    if (!a || a.paused || !curRef.current) { takeCue(); return }
    const ms = autoFadeMs(bpmOf(from), speedRef.current[from])
    const id = ++afId.current, start = faderRef.current, target = 1 - from, t0 = performance.now()
    xfId.current++; xfBusy.current = false; fade.current++
    setFading(true)
    const step = () => {
      if (id !== afId.current) return
      const k = Math.min(1, (performance.now() - t0) / ms)
      const done = setFaderPos(start + (target - start) * k)
      if (k < 1 && !done) requestAnimationFrame(step); else setFading(false)
    }
    requestAnimationFrame(step)
  }
  /** A deck's Play key. The playing deck: pause or play. The cued deck: start it at the level the fader gives it (silent while the fader
   *  is on the other side, so it can be lined up), or, with nothing else playing, it becomes the playing deck. */
  const deckPlay = async (i: number) => {
    if (i === act.current) { await playPause(); return }
    const a = decks.current[i], on = decks.current[act.current]
    if (!a || !cueRef.current) return
    if (!a.paused) { a.pause(); return }
    if (!on || on.paused || !curRef.current) { takeCue(); return }
    gain.current[i] = faderGains(faderRef.current, act.current as 0 | 1).gains[i]; apply()
    await a.play().catch(() => setError('Could not play that track.'))
  }
  /** A tap on a deck's waveform: the playing song jumps there; a cued song will start there. */
  const seekDeck = (i: number, frac: number) => {
    const a = decks.current[i]
    if (!a || !a.src) return
    const f = Math.max(0, Math.min(0.999, frac))
    if (Number.isFinite(a.duration) && a.duration > 0) a.currentTime = f * a.duration
    else seekTo.current[i] = f
  }
  const setSpeed = (i: number, s: number) => { speedRef.current[i] = clampSpeed(s); setSpeedSt([...speedRef.current]); rate(i) }
  const setTrackVol = (i: number, v: number) => { tvol.current[i] = clamp01(v); setTvolSt([...tvol.current]); apply() }

  const playPause = async () => {
    const a = decks.current[act.current]
    if (!cur && cueRef.current) { takeCue(); return }
    if (!a || !cur) return
    if (a.paused) { gain.current[act.current] = 0; apply(); await a.play().catch(() => {}); void ramp(1, FADE_IN_MS) }
    else { await ramp(0, 600); a.pause() }
  }
  const fadeOut = async () => {
    const a = decks.current[act.current]
    if (!a) return
    adsRef.current = []; xfId.current++; xfBusy.current = false; afId.current++; setFading(false)
    const other = decks.current[1 - act.current]
    if (other) { other.pause(); gain.current[1 - act.current] = 0 }
    await ramp(0, FADE_OUT_MS); a.pause(); gain.current[act.current] = 1; apply()
  }
  /** Next: the next queued song crossfades in; with an empty queue the music fades out. */
  const skip = async () => {
    if (decksOn && cueRef.current) { autoFade(); return }
    const next = queueRef.current[0]
    if (!next) { await fadeOut(); return }
    setQueue(queueRef.current.slice(1))
    await play(next, { crossMs: xfadeRef.current * 1000 })
  }

  /** A song dragged onto a deck: the free deck cues it; the deck that is carrying the sound plays it now. */
  const dropOn = (i: number, id: string) => {
    const t = tracksRef.current.find(x => x.id === id)
    if (!t) return
    if (i === act.current) void play(t); else void cueTrack(t)
  }

  // Taps. A tap that would queue waits a moment to see whether it is the first half of a double tap (play it now).
  const pending = useRef<{ t: Track; timer: ReturnType<typeof setTimeout> } | null>(null)
  const playingNow = useCallback(() => { const a = decks.current[act.current]; return a && !a.paused && curRef.current ? curRef.current : null }, [])
  const doTap = useCallback((t: Track, dbl: boolean) => {
    if (tapAction(playingNow(), t, dbl) === 'play') void play(t)
    else if (decksOn) void cueTrack(t) // decks: cue it on the other deck
    else setQueue(enqueue(queueRef.current, t))
  }, [play, setQueue, playingNow, decksOn, cueTrack])
  const onTap = (t: Track) => {
    const p = pending.current
    if (p && p.t.id === t.id) { clearTimeout(p.timer); pending.current = null; doTap(t, true); return }
    if (p) { clearTimeout(p.timer); pending.current = null; doTap(p.t, false) }
    if (tapAction(playingNow(), t, false) === 'play') { doTap(t, false); return }
    pending.current = { t, timer: setTimeout(() => { pending.current = null; doTap(t, false) }, TAP_WAIT_MS) }
  }
  useEffect(() => () => { if (pending.current) clearTimeout(pending.current.timer) }, [])

  useEffect(() => { onTrack?.(playing ? cur : null) }, [cur, playing, onTrack])
  // Decks hidden: a cued song is let go, and speed and Track volume go back to normal for the queue.
  useEffect(() => {
    decksRef.current = decksOn
    decks.current.forEach((_, i) => rate(i)); apply()
    if (decksOn) return
    afId.current++
    queueMicrotask(() => {
      setFading(false)
      if (!cueRef.current) return
      const other = decks.current[1 - act.current]
      if (other) { other.pause(); gain.current[1 - act.current] = 0 }
      gain.current[act.current] = 1; apply(); setCue(null); faderRef.current = act.current; setFader(act.current)
    })
  }, [decksOn, setCue, rate, apply])
  // Read each deck's song once for its waveform and tempo.
  const deckIds = [deck === 0 ? cur?.id : cue?.id, deck === 1 ? cur?.id : cue?.id]
  const idsKey = deckIds.join('|')
  useEffect(() => {
    if (!decksOn) return
    for (const id of idsKey.split('|')) {
      if (!id || anal[id]) continue
      queueMicrotask(() => setAnal(m => ({ ...m, [id]: 'wait' })))
      getToken().then(tk => analyse(id, trackUrl(id, tk)))
        .then(r => setAnal(m => ({ ...m, [id]: r })))
        .catch(() => setAnal(m => ({ ...m, [id]: 'none' })))
    }
  }, [decksOn, idsKey, anal, getToken])
  // Listeners have no song to show while the music is stopped, or an ad or station ID is on.
  useEffect(() => { if (!playing || !cur || cur.ad || cur.stationId) onIdle?.() }, [playing, cur, onIdle])
  useEffect(() => { onAds?.(!!playing && !!cur?.ad) }, [playing, cur, onAds])

  const deckView = (i: 0 | 1) => {
    const here = deck === i && !!cur, t = here ? cur : cue && deck !== i ? cue : null
    const an = t ? anal[t.id] : undefined, a = typeof an === 'object' ? an : null
    const bpm = a?.bpm ?? null, now = bpmAt(bpm, speed[i])
    const d = ddur[i] || a?.duration || t?.length || 0, p = Math.min(d, dpos[i])
    const running = run[i], heard = here || (running && faderGains(fader, deck as 0 | 1).gains[i] > 0.01)
    const chip = !t ? 'Empty' : here ? (running ? (live ? 'ON AIR' : 'Playing') : 'Paused') : running ? (heard ? 'Fading in' : 'Playing, fader down') : 'Cued, ready'
    return (
      <div key={i} id={i ? 'mmdeckb' : 'mmdecka'} className={`deck lw ${over === i ? 'over' : ''}`}
           onDragOver={e => { if (e.dataTransfer.types.includes('text/x-track')) { e.preventDefault(); setOver(i) } }}
           onDragLeave={() => setOver(-1)}
           onDrop={e => { e.preventDefault(); setOver(-1); dropOn(i, e.dataTransfer.getData('text/x-track')) }}>
        <span className="dkh">DECK {i ? 'B' : 'A'}</span>
        <span className={`dkchip ${here && running ? 'live' : t && !here ? 'cue' : ''}`}>{chip}</span>
        <div className={`dkcd ${running ? 'spin' : ''}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cdimg" src="/booth-es2/common/cd.png" alt="" draggable={false} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {t?.art ? <img className="art" src={t.art} alt="" draggable={false} /> : null}
          <i className="hole" />
        </div>
        <div className="dkt">
          <span className="px ttl">{t ? t.title : 'Drop a song here'}</span>
          <span className="px art2 dim">{t ? t.artist : 'or tap one in the list'}</span>
        </div>
        <div className="px dktime">{t ? `-${mmss(Math.max(0, d - p))}` : ''}<small className="dim">{t ? (here || running ? `of ${mmss(d)}` : p > 0.5 ? `starts ${mmss(p)}` : 'from the top') : ''}</small></div>
        <SpeedSlider value={speed[i]} onChange={v => setSpeed(i, v)} />
        <Wave peaks={a?.peaks ?? null} state={!t ? 'empty' : an === 'none' ? 'none' : a ? 'ok' : 'wait'} at={d ? p / d : 0} cued={!!t && !here && !running}
              onSeek={f => seekDeck(i, f)} />
        <TrackVol value={tvolSt[i]} onChange={v => setTrackVol(i, v)} />
        <div className="dkbpm">
          <span className="lb">{bpm && speed[i] ? `BPM (was ${bpm.toFixed(1)})` : 'BPM'}</span>
          <span className="v px">{now ? now.toFixed(1) : an === 'wait' ? '...' : '--'}</span>
        </div>
      </div>
    )
  }
  const decksUi = decksOn ? (
    <>
      {deckView(0)}{deckView(1)}
      <Btn id="dkpa" disabled={!(deck === 0 ? cur : cue)} onClick={() => void deckPlay(0)} aria-label={run[0] ? 'Pause deck A' : 'Play deck A'}><Ic n={run[0] ? 'pause' : 'play'} /></Btn>
      <Btn id="dkpb" disabled={!(deck === 1 ? cur : cue)} onClick={() => void deckPlay(1)} aria-label={run[1] ? 'Pause deck B' : 'Play deck B'}><Ic n={run[1] ? 'pause' : 'play'} /></Btn>
      <div id="mmxa" className={`lw row px ${deck === 0 && playing ? 'inv' : ''}`}>A</div>
      <Fader pos={fader} onMove={moveFader} enabled={!!cue} />
      <div id="mmxb" className={`lw row px ${deck === 1 && playing ? 'inv' : ''}`}>B</div>
      <Btn id="autofade" on={fading} disabled={!cue} onClick={autoFade} title="Slide the fader to the cued deck">
        <span>Auto-fade</span><small>{autoFadeLabel(bpmOf(deck))}</small>
      </Btn>
    </>
  ) : null

  const pct = Math.round(volume * 100)
  const inQueue = (id: string) => queue.filter(t => t.id === id).length
  const qLen = queueSeconds(queue)
  return (
    <div className="g hf">
      <div className="eng h" style={{ left: 640, top: 64 }}>Music</div>
      <Btn id="bedsbtn" on={view === 'lib' && !all} aria-pressed={view === 'lib' && !all} onClick={() => { setView('lib'); setAll(false); setQ('') }}>Background music</Btn>
      <Btn id="allbtn" on={view === 'lib' && all} aria-pressed={view === 'lib' && all} onClick={() => { setView('lib'); setAll(true); setQ('') }}>Music list</Btn>
      <div className="eng s" style={{ left: 886, top: 66 }}>Playing</div>
      <Led id="playled" c={playing ? 'green' : ''} />
      <div id="search" className="lw">
        <input value={q} onChange={e => { setQ(e.target.value); setView('lib') }} placeholder="Search songs or artists" autoComplete="off" spellCheck={false} aria-label="Search the library" />
      </div>

      <div id="tracks" className="lw">
        {view === 'queue' ? (
          <>
            <span className="px dim msg">{queue.length ? `Up next: ${queue.length} · ${mmss(qLen)}. Tap one to remove it.` : 'The queue is empty. Tap songs in the list to queue them, double tap to play now.'}</span>
            {queue.map((t, i) => (
              <button key={`${t.id}-${i}`} type="button" onClick={() => setQueue(removeAt(queueRef.current, i))} className="trow row" title="Remove from the queue">
                <span className="px n">{i + 1}. {t.title}{t.artist ? ` · ${t.artist}` : ''}</span>
                <span className="px dim">{mmss(t.length)}</span>
              </button>
            ))}
            {queue.length > 1 && <button type="button" className="trow row" onClick={() => setQueue([])}><span className="px n">Clear the queue</span></button>}
          </>
        ) : (
          <>
            {error && <span className="px org msg" role="alert">{error}</span>}
            {loading && !tracks?.length && <span className="px dim msg">Loading…</span>}
            {tracks?.length === 0 && !loading && !error && (
              <span className="px dim msg">{searching ? 'Nothing found.' : all ? 'The library is empty.' : 'No beds yet. Add tracks to a “Beds” playlist.'}</span>
            )}
            {tracks?.map(t => {
              const on = cur?.id === t.id, nq = inQueue(t.id)
              return (
                <button key={t.id} type="button" draggable={decksOn} onDragStart={e => { e.dataTransfer.setData('text/x-track', t.id); e.dataTransfer.effectAllowed = 'copy' }}
                        onClick={() => onTap(t)} className={`trow row ${on ? 'sel' : ''}`}>
                  <span className="px n">{on && playing ? '> ' : ''}{cue?.id === t.id ? `[${deck ? 'A' : 'B'}] ` : nq ? `[${nq}] ` : ''}{t.title}{t.artist ? ` · ${t.artist}` : ''}</span>
                  <span className="px dim">{on && playing ? `-${mmss(Math.max(0, dur - pos))}` : mmss(t.length)}</span>
                </button>
              )
            })}
          </>
        )}
      </div>

      {/* The dial sets the music's volume only (tracks, not the mics). */}
      <Knob id="music" label="Music" value={volume} min={0} max={1} text={`${pct}%`} onChange={setVolume} />
      {/* With the decks showing, each deck has its own Play key and Auto-fade does Next's job. */}
      {!decksOn && <Btn id="qbtn" on={view === 'queue'} aria-pressed={view === 'queue'} onClick={() => setView(v => (v === 'queue' ? 'lib' : 'queue'))} title="Show the queue">Queue{queue.length ? ` (${queue.length})` : ''}</Btn>}
      {!decksOn && <Btn id="nextbtn" onClick={skip} disabled={!playing} title={queue.length ? 'Crossfade into the next queued song' : 'Nothing queued: fade out'}>Next</Btn>}
      {!decksOn && <Btn id="tplay" onClick={playPause} disabled={!cur} title={playing ? 'Pause' : 'Play'} aria-label={playing ? 'Pause' : 'Play'}><Ic n={playing ? 'pause' : 'play'} /></Btn>}
      <Btn id="tfade" onClick={fadeOut} disabled={!playing}>Fade out</Btn>
      <Btn id="decksbtn" on={decksOn} aria-pressed={decksOn} onClick={() => onDecks(!decksOn)}>{decksOn ? 'Hide Digital DJ Decks' : 'Show Digital DJ Decks'}</Btn>
      {midEl && createPortal(decksUi, midEl)}
    </div>
  )
}

/** The A/B fader: a slot on the panel with a metal cap. Drag (or tap) it; it only moves while a song is cued. */
function Fader({ pos, onMove, enabled }: { pos: number; onMove: (pos: number) => void; enabled: boolean }) {
  const at = (el: HTMLElement, x: number) => { const r = el.getBoundingClientRect(); return r.width ? Math.max(0, Math.min(1, (x - r.left - r.width * 7 / 220) / (r.width * 206 / 220))) : pos }
  return (
    <div id="mmxf" className={enabled ? '' : 'off'} role="slider" aria-label="Fader, deck A to deck B" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos * 100)}
         tabIndex={enabled ? 0 : -1}
         onPointerDown={e => { if (!enabled) return; e.currentTarget.setPointerCapture(e.pointerId); onMove(at(e.currentTarget, e.clientX)) }}
         onPointerMove={e => { if (enabled && e.currentTarget.hasPointerCapture(e.pointerId)) onMove(at(e.currentTarget, e.clientX)) }}
         onKeyDown={e => { if (!enabled) return; if (e.key === 'ArrowRight') onMove(Math.min(1, pos + 0.05)); if (e.key === 'ArrowLeft') onMove(Math.max(0, pos - 0.05)) }}>
      <i className="tk" /><i className="mk" />
      <b className="cap" style={{ left: `${(pos * 206).toFixed(1)}px` }} />
    </div>
  )
}

/** A deck's Speed: a short vertical slider (up is faster), and its read-out, which puts it back to normal when tapped. */
function SpeedSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const from = (el: HTMLElement, y: number) => { const r = el.getBoundingClientRect(); const f = r.height ? (y - r.top) / r.height : 0.5; return (0.5 - f) * 2 * SPEED_RANGE }
  const top = ((1 - (value / SPEED_RANGE + 1) / 2) * 27).toFixed(1)
  return (
    <div className="dksp">
      <span className="lb">Speed</span>
      <div className="vs" role="slider" tabIndex={0} aria-label="Speed" aria-valuemin={-8} aria-valuemax={8} aria-valuenow={Math.round(value * 1000) / 10} aria-valuetext={speedText(value)}
           onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); onChange(from(e.currentTarget, e.clientY)) }}
           onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) onChange(from(e.currentTarget, e.clientY)) }}
           onKeyDown={e => { if (e.key === 'ArrowUp') onChange(value + 0.001); if (e.key === 'ArrowDown') onChange(value - 0.001) }}>
        <i /><u /><b style={{ top: `${top}px` }} />
      </div>
      <button type="button" className="rs px" onClick={() => onChange(0)} title="Back to normal speed" aria-label={`Speed ${speedText(value)}. Tap for normal speed.`}>{speedText(value).replace('%', '')}</button>
    </div>
  )
}

/** A deck's Track volume: a short horizontal slider, under the Music knob (which sets all the music). */
function TrackVol({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const from = (el: HTMLElement, x: number) => { const r = el.getBoundingClientRect(); return r.width ? (x - r.left) / r.width : value }
  const w = (value * 90).toFixed(1)
  return (
    <div className="dkvol" role="slider" tabIndex={0} aria-label="Track volume" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}
         onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); onChange(from(e.currentTarget, e.clientX)) }}
         onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) onChange(from(e.currentTarget, e.clientX)) }}
         onKeyDown={e => { if (e.key === 'ArrowRight') onChange(Math.min(1, value + 0.05)); if (e.key === 'ArrowLeft') onChange(Math.max(0, value - 0.05)) }}>
      <span className="lb">Track volume</span><span className="v px">{Math.round(value * 100)}%</span>
      <i /><s style={{ width: `${w}px` }} /><b style={{ left: `${w}px` }} />
    </div>
  )
}

/** The whole track as a waveform: lit up to where it is playing; on a cued deck, an orange mark where it will start. Tap to move. */
function Wave({ peaks, state, at, cued, onSeek }: { peaks: number[] | null; state: 'ok' | 'wait' | 'none' | 'empty'; at: number; cued: boolean; onSeek: (f: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current, ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const cs = getComputedStyle(c), lcd = cs.getPropertyValue('--lcd').trim() || '#a6ffb4', dim = cs.getPropertyValue('--dim').trim() || '#3f9457', org = cs.getPropertyValue('--org').trim() || '#ff8a4a'
    const W = c.width, H = c.height, bars = Math.floor(W / 2), mid = H / 2
    ctx.clearRect(0, 0, W, H)
    if (state !== 'ok' || !peaks) {
      ctx.fillStyle = dim; ctx.font = '11px BoothSans, sans-serif'; ctx.textBaseline = 'middle'
      ctx.fillText(state === 'wait' ? 'Reading the track...' : state === 'none' ? 'No waveform for this one' : '', 6, mid)
      return
    }
    const p = resample(peaks, bars), head = Math.round(at * bars)
    for (let b = 0; b < bars; b++) {
      const h = Math.max(1, Math.round(p[b] * (H - 4)))
      ctx.fillStyle = cued ? (b < head ? 'rgba(63,148,87,.35)' : dim) : b < head ? lcd : dim
      ctx.fillRect(b * 2, Math.round(mid - h / 2), 1, h)
    }
    const x = Math.min(W - 1, Math.round(at * W))
    ctx.fillStyle = cued ? org : '#f2fff5'
    ctx.fillRect(x, 0, 1, H)
    if (cued) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 6, 0); ctx.lineTo(x + 4, 3); ctx.lineTo(x + 6, 6); ctx.lineTo(x, 6); ctx.fill() }
  }, [peaks, state, at, cued])
  return (
    <div className="dkwave" role="slider" tabIndex={-1} aria-label="Waveform of the whole track. Tap to start from there." aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)}
         onPointerDown={e => { const r = e.currentTarget.getBoundingClientRect(); if (r.width) onSeek((e.clientX - r.left) / r.width) }}>
      <canvas ref={ref} width={168} height={58} />
    </div>
  )
}
