'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { BAND_HZ, attachSpectrum, boostCurve, probeCors, registerAudio, setBoostDb, setBoostSettings, sharedAudio, type BoostSettings } from '@/lib/spectrum'
import { BAND_RANGE, BOOST_RANGES, DEFAULT_AUDIO_LIGHT, LIGHT_RANGES, cleanAudioLight, type AudioLight, type LightPattern, type LightTuning } from '@/lib/audioLight'
import { setClubTuning, useClubBeat } from '@/components/room/club'

const STREAM_URL = process.env.NEXT_PUBLIC_STREAM_URL ?? ''
const FREQS = Array.from({ length: 120 }, (_, i) => 20 * Math.pow(1000, i / 119))
const fmtHz = (hz: number) => (hz >= 1000 ? `${hz / 1000}k` : String(hz))

const LIGHT_LABELS: Record<Exclude<keyof LightTuning, 'pattern'>, [string, string]> = {
  fadeSec: ['Fade time', ' s'], depth: ['How much the beat moves the lights', ''], restLevel: ['Brightness of the lights not on the beat', ''],
  sensitivity: ['Beat sensitivity (lower = more beats)', '×'], floor: ['Ignore bass below', ''], minGapMs: ['Shortest gap between beats', ' ms'],
  idleLevel: ['Brightness when there is no beat', ''], idleAfterSec: ['Settle after no beat for', ' s'], chaseSec: ['Color chase along the strips, one lap', ' s'],
}
const BOOST_LABELS: Record<keyof typeof BOOST_RANGES, [string, string]> = {
  level: ['Overall volume added', ' dB'], comp: ['Glue compression', ''], overdrive: ['Overdrive amount (0 = none)', ''],
  drive: ['Overdrive: how hard it is driven', ''], crunchHz: ['Overdrive: only above', ' Hz'], sparkle: ['Sparkle (shimmer on the highs)', ''],
}
const PATTERNS: [LightPattern, string][] = [['chase', 'Chase: one light at a time, in turn'], ['alternate', 'Alternate: two pairs take turns'], ['together', 'Together: every light on every beat']]

/**
 * Admin > Developer settings > Audio and lighting. The volume knob's boost (EQ and overdrive) and the club lights' beat tuning, live:
 * play the radio here, move a slider, hear and see it at once. Save puts the numbers on the site for every listener.
 */
export default function AudioLightingPage() {
  const { isAdmin, loading } = useAuth()
  const [v, setV] = useState<AudioLight>(() => cleanAudioLight(null))
  const [saved, setSaved] = useState<AudioLight | null>(null)
  const [playing, setPlaying] = useState(false)
  const [boost, setBoost] = useState(true)
  const [msg, setMsg] = useState('')
  const audio = useRef<HTMLAudioElement | null>(null)
  const prevPlayer = useRef<HTMLAudioElement | null>(null)
  const lights = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isAdmin) return
    apiGet<AudioLight>('/api/admin/audio-light').then(r => { const c = cleanAudioLight(r); setV(c); setSaved(c) }).catch(e => setMsg((e as Error).message))
  }, [isAdmin])
  // Every change is heard and seen at once (this browser only until Save).
  useEffect(() => { setBoostSettings(v.boost); setClubTuning(v.lights) }, [v])
  useEffect(() => { setBoostDb(playing && boost ? 6 : 0) }, [boost, playing])
  useEffect(() => () => {
    const el = audio.current
    if (el) { el.pause(); el.removeAttribute('src'); el.load() }
    setBoostDb(0)
    registerAudio(prevPlayer.current)
  }, [])
  useClubBeat(lights, playing)

  const toggle = useCallback(async () => {
    setMsg('')
    if (audio.current && !audio.current.paused) { audio.current.pause(); setPlaying(false); return }
    if (!audio.current) {
      if (!STREAM_URL) { setMsg('The stream address is not set.'); return }
      if (!(await probeCors(STREAM_URL))) { setMsg('This browser does not let the page process the stream (Safari does this). Try Chrome.'); return }
      const el = new Audio()
      el.crossOrigin = 'anonymous'
      if (!attachSpectrum(el)) { setMsg('The audio engine could not start in this browser.'); return }
      el.src = STREAM_URL
      audio.current = el
      prevPlayer.current = sharedAudio()
      registerAudio(el) // the lights follow this player while the page is open
    }
    audio.current.play().then(() => setPlaying(true)).catch(() => setMsg('The stream could not start.'))
  }, [])

  const save = async () => {
    setMsg('')
    try { const r = cleanAudioLight(await api('/api/admin/audio-light', v)); setV(r); setSaved(r); setMsg('Saved. Listeners get it the next time they open the site.') }
    catch (e) { setMsg((e as Error).message) }
  }
  const setB = (patch: Partial<BoostSettings>) => setV(p => ({ ...p, boost: { ...p.boost, ...patch } }))
  const setL = (patch: Partial<LightTuning>) => setV(p => ({ ...p, lights: { ...p.lights, ...patch } }))
  const dirty = !!saved && JSON.stringify(saved) !== JSON.stringify(v)

  const W = 600, H = 200, dbToY = (db: number) => H / 2 - (Math.max(-15, Math.min(15, db)) / 15) * (H / 2 - 8)
  const hzToX = (hz: number) => (Math.log(hz / 20) / Math.log(1000)) * W
  const curve = typeof OfflineAudioContext === 'undefined' ? FREQS.map(() => 0) : boostCurve(FREQS, v.boost, 1)
  const path = curve.map((db, i) => `${i ? 'L' : 'M'}${hzToX(FREQS[i]).toFixed(1)} ${dbToY(db).toFixed(1)}`).join(' ')

  const slider = (key: string, label: string, value: number, [min, max, step]: [number, number, number], on: (n: number) => void, unit = '') => (
    <label className="block text-sm" key={key}>
      <span className="flex justify-between gap-2"><span>{label}</span><span className="tabular-nums">{value}{unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => on(Number(e.target.value))} className="w-full" />
    </label>
  )

  if (loading || !isAdmin) return <div className="min-h-[60vh]" />
  const glow = (g: string, color: string, extra: CSSProperties = {}): CSSProperties => ({
    opacity: `calc(1 - var(--club-depth, .65) + var(--club-depth, .65) * var(--${g}, .5))`,
    background: color, transition: 'none', ...extra,
  })
  return (
    <div className="px-5 lg:px-8 py-8 space-y-6">
      <header>
        <Link href="/admin" className="text-base underline underline-offset-4">Settings</Link>
        <h1 className="text-4xl font-light leading-tight mt-1">Audio and lighting</h1>
        <p className="text-base opacity-90 mt-1">Play the radio here and move the sliders: you hear and see each change at once. Nothing changes for listeners until you save.</p>
      </header>

      <div className="flex flex-wrap items-center gap-3 sticky top-0 z-10 py-2" style={{ background: 'inherit' }}>
        <button type="button" onClick={toggle} aria-pressed={playing} className="ops-btn px-4 py-2">{playing ? 'Pause the radio' : 'Play the radio'}</button>
        <button type="button" onClick={() => setBoost(b => !b)} aria-pressed={boost} className="ops-btn px-4 py-2">{boost ? 'Volume boost on (+6 dB)' : 'Volume boost off'}</button>
        <button type="button" onClick={save} disabled={!dirty} className="ops-btn px-4 py-2 disabled:opacity-50">Save for everyone</button>
        <button type="button" onClick={() => saved && setV(saved)} disabled={!dirty} className="ops-btn px-4 py-2 disabled:opacity-50">Undo changes</button>
        <button type="button" onClick={() => setV(cleanAudioLight(DEFAULT_AUDIO_LIGHT))} className="ops-btn px-4 py-2">Built-in defaults</button>
        {msg && <p className="text-sm basis-full" role="status">{msg}</p>}
      </div>

      <section className="ops-card p-5 space-y-4 min-w-0">
        <h2 className="text-xl font-light">Club lights</h2>
        <div ref={lights} className="relative h-44 rounded-xl overflow-hidden" style={{ background: '#120e1c' }} aria-label="Light preview">
          <div className="absolute left-4 right-4 top-3 h-2 rounded-full" style={glow('bs', 'linear-gradient(90deg,#6fcf93,#ee5a24,#8a5cff,#6fcf93)', { boxShadow: '0 0 18px 6px rgba(111,207,147,.55)' })} />
          <div className="absolute left-[12%] bottom-0 w-24 h-32 rounded-t-full" style={glow('bp', 'radial-gradient(ellipse at 50% 100%,#8a5cff,transparent 70%)')} />
          <div className="absolute left-[38%] top-8 w-28 h-20 rounded-md" style={glow('b3', 'radial-gradient(ellipse at 50% 0%,#ee5a24,transparent 75%)')} />
          <div className="absolute right-[14%] top-10 w-28 h-28 rounded-full" style={glow('b2', 'radial-gradient(circle,#ffd27a,transparent 68%)')} />
          <span className="absolute left-4 bottom-2 text-xs text-white/70">Strips · plant · pictures · lamp</span>
          {!playing && <span className="absolute inset-0 grid place-items-center text-sm text-white/80">Play the radio to see the lights move</span>}
        </div>
        <fieldset className="space-y-1">
          <legend className="text-sm font-semibold mb-1">Pattern</legend>
          {PATTERNS.map(([p, label]) => (
            <label key={p} className="flex items-center gap-2 text-sm"><input type="radio" name="pattern" checked={v.lights.pattern === p} onChange={() => setL({ pattern: p })} />{label}</label>
          ))}
        </fieldset>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(Object.keys(LIGHT_RANGES) as (keyof typeof LIGHT_RANGES)[]).map(k => slider(k, LIGHT_LABELS[k][0], v.lights[k], LIGHT_RANGES[k], n => setL({ [k]: n }), LIGHT_LABELS[k][1]))}
        </div>
        <p className="text-sm opacity-80">The lights on the site only move at night, with “lights match the album” on. This preview always moves.</p>
      </section>

      <section className="ops-card p-5 space-y-4 min-w-0">
        <h2 className="text-xl font-light">Volume boost: EQ and overdrive</h2>
        <p className="text-base opacity-90">What the sound does when a listener turns the volume knob all the way up.</p>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[720px] rounded-lg" style={{ background: 'rgba(0,0,0,.35)' }} role="img" aria-label="EQ curve at plus 6 decibels">
          {[-12, -6, 0, 6, 12].map(db => <line key={db} x1="0" x2={W} y1={dbToY(db)} y2={dbToY(db)} stroke="rgba(255,255,255,.18)" strokeWidth={db === 0 ? 1.5 : 1} />)}
          {[100, 1000, 10000].map(hz => <text key={hz} x={hzToX(hz) + 3} y={H - 4} fontSize="10" fill="rgba(255,255,255,.7)">{fmtHz(hz)}</text>)}
          <path d={path} fill="none" stroke="#7CFF9B" strokeWidth="2.5" />
        </svg>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {BAND_HZ.map((hz, i) => slider(`b${hz}`, `${fmtHz(hz)} Hz`, v.boost.bands[i], BAND_RANGE, n => setB({ bands: v.boost.bands.map((g, j) => (j === i ? n : g)) }), ' dB'))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(Object.keys(BOOST_RANGES) as (keyof typeof BOOST_RANGES)[]).map(k => slider(k, BOOST_LABELS[k][0], v.boost[k], BOOST_RANGES[k], n => setB({ [k]: n }), BOOST_LABELS[k][1]))}
        </div>
      </section>
    </div>
  )
}
