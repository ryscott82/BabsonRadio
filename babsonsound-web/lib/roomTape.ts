'use client'

import { useSyncExternalStore } from 'react'
import { apiGet } from '@/lib/auth'
import { applyVolume, sharedAudio } from '@/lib/spectrum'
import { clampTime, positionKey, resumeAt } from '@/lib/episodePlayer'
import { EP_PARAM, epParamOf, episodePath, isEpisodePath } from '@/lib/episodeLink'

// A recorded show playing in the listening room: the record player and the receiver play it instead of the live stream, from AzuraCast
// (the same audio address the episode page uses). One recording at a time; starting it stops the live stream, and starting the live stream
// (or "Back to live" on the receiver) stops it. State lives here, outside React, so it keeps playing while you move between pages.

/** kind: the show's category (a Music show turns the club lights on at once); hosts: their names, shown on the poster. */
export interface TapeEp { id: string; title: string; showName: string; art: string; duration: number; kind?: string; hosts?: string[] }
export interface Tape { ep: TapeEp | null; playing: boolean; buffering: boolean; cur: number; len: number; err: string }

let state: Tape = { ep: null, playing: false, buffering: false, cur: 0, len: 0, err: '' }
let audio: HTMLAudioElement | null = null
let level = 1 // volume 0 to 1, set from the receiver's knob
let lastSaved = 0
const subs = new Set<() => void>()
const set = (p: Partial<Tape>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const snap = () => state
const serverSnap = (): Tape => ({ ep: null, playing: false, buffering: false, cur: 0, len: 0, err: '' })
const SERVER = serverSnap()

export const useTape = (): Tape => useSyncExternalStore(subscribe, snap, () => SERVER)
/** The recorded show playing right now, read outside React (reactions use it to save the moment they were tapped). */
export const tapeNow = (): Tape => state

function stopLive() {
  const live = sharedAudio()
  if (live) { live.pause(); live.src = '' }
}

function remember(t: number) {
  if (!state.ep || Math.abs(t - lastSaved) < 5) return
  lastSaved = t
  try { localStorage.setItem(positionKey(state.ep.id), String(Math.floor(t))) } catch { /* nothing remembered */ }
}

function element(): HTMLAudioElement {
  if (audio) return audio
  const el = new Audio()
  el.preload = 'metadata'
  el.addEventListener('playing', () => set({ playing: true, buffering: false }))
  el.addEventListener('waiting', () => set({ buffering: true }))
  el.addEventListener('pause', () => set({ playing: false, buffering: false }))
  el.addEventListener('timeupdate', () => { set({ cur: el.currentTime }); remember(el.currentTime) })
  el.addEventListener('durationchange', () => { if (Number.isFinite(el.duration)) set({ len: el.duration }) })
  el.addEventListener('ended', () => { set({ playing: false }); if (state.ep) try { localStorage.removeItem(positionKey(state.ep.id)) } catch { /* nothing remembered */ } })
  el.addEventListener('error', () => { void refreshTape(el) })
  el.volume = level
  audio = el
  return el
}

// The audio link expires after 15 minutes. When it stops working (a seek or a resume after a long pause), fetch a fresh one and carry on
// from the same spot. At most once every 30 seconds, so a recording that really is broken still shows its error.
let lastRefresh = 0
async function refreshTape(el: HTMLAudioElement) {
  const ep = state.ep
  if (!ep || !el.getAttribute('src') || Date.now() - lastRefresh < 30_000) { set({ playing: false, buffering: false, err: 'This recording could not be played. Try again in a moment.' }); return }
  lastRefresh = Date.now()
  const t = state.cur, wasPlaying = state.playing || state.buffering
  try {
    const { url } = await apiGet<{ url: string }>(`/api/episodes/${encodeURIComponent(ep.id)}/audio`)
    if (state.ep?.id !== ep.id) return
    const back = () => { el.removeEventListener('loadedmetadata', back); el.currentTime = clampTime(t, Number.isFinite(el.duration) ? el.duration : state.len) }
    el.addEventListener('loadedmetadata', back)
    el.src = url
    if (wasPlaying) await el.play()
  } catch { set({ playing: false, buffering: false, err: 'This recording could not be played. Try again in a moment.' }) }
}

/** Put a recording on the turntable and start it (from where this device stopped last time). Call it from a tap, so the browser allows sound. */
export async function playEpisode(ep: TapeEp, opts: { start?: number; quiet?: boolean } = {}) {
  if (state.ep?.id === ep.id && !state.err) { if (!opts.quiet && audio?.paused) toggleTape(); return } // already on the turntable: leave it as it is
  const el = element()
  stopLive()
  set({ ep, playing: false, buffering: true, cur: 0, len: ep.duration || 0, err: '' })
  try {
    const { url } = await apiGet<{ url: string }>(`/api/episodes/${encodeURIComponent(ep.id)}/audio`)
    if (state.ep?.id !== ep.id) return // something else was chosen meanwhile
    el.src = url
    let at = opts.start ?? 0
    if (!at) try { at = Number(localStorage.getItem(positionKey(ep.id))) } catch { /* none */ }
    const start = () => {
      el.removeEventListener('loadedmetadata', start)
      const d = Number.isFinite(el.duration) ? el.duration : ep.duration
      const t = resumeAt(at, d)
      if (t > 0) el.currentTime = clampTime(t, d)
    }
    el.addEventListener('loadedmetadata', start)
    setAddress(ep)
    await el.play()
  } catch (e) {
    // A browser may refuse to start sound by itself (a shared link): the recording stays on the turntable, ready for Play.
    if (state.ep?.id === ep.id) set(opts.quiet && (e as Error).name === 'NotAllowedError' ? { buffering: false, playing: false } : { buffering: false, playing: false, err: (e as Error).message || 'Could not play this.' })
  }
}

export function toggleTape() {
  if (!audio || !state.ep) return
  if (audio.paused) audio.play().catch(() => set({ err: 'Your browser could not play this.' }))
  else audio.pause()
}
export function seekTape(t: number) { if (audio) { audio.currentTime = clampTime(t, state.len); set({ cur: audio.currentTime }) } }
export function setTapeVolume(v: number) { level = Math.min(1, Math.max(0, v)); if (audio) applyVolume(audio, level) }

/** The address bar follows the record on the player, so copying it shares that recording: /episode/<show>/<episode>/<short id> on the home
 *  page, and ?ep=<short id>~<show> on every other page (lib/episodeLink.ts). Back on the radio it is the plain address again. */
export function setAddress(ep: TapeEp | null) {
  if (typeof window === 'undefined') return
  const u = new URL(window.location.href)
  const onPlayer = u.pathname === '/' || isEpisodePath(u.pathname)
  if (ep) {
    if (onPlayer) { u.pathname = episodePath(ep); u.searchParams.delete(EP_PARAM) }
    else u.searchParams.set(EP_PARAM, epParamOf(ep))
  } else {
    if (isEpisodePath(u.pathname)) u.pathname = '/'
    u.searchParams.delete(EP_PARAM)
  }
  const next = u.pathname + u.search + u.hash
  if (next !== window.location.pathname + window.location.search + window.location.hash) window.history.replaceState(window.history.state, '', next)
}

/** Take the recording off and go back to the live stream (which then waits for Play). */
export function backToLive() {
  setAddress(null)
  if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load() }
  set({ ep: null, playing: false, buffering: false, cur: 0, len: 0, err: '' })
}
