'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { METER_CELLS, cellZone, cellsLit, levelAdvice, levelWord, type LevelState } from '@/lib/booth'
import type { MeterFrame, MeterStats } from './useInputMeter'
import { Led, Sw } from './es2/Stage'

// Level read-out on the left pane of the panel: what goes to the station (the mixer input plus BUTT's gain) as two columns of lit cells,
// "Now" (the last moment) and "1 min" (the last minute), so a few quiet words show even when the minute column barely moves.
// The word under the bar (Too quiet, Good, Sweet spot, Too loud) is the label beside the top of the "1 min" column, and the advice only
// appears for Too quiet and Too loud, so the two never disagree. Clipping peaks are a separate note. Dead air takes it over.

const TIP: Record<LevelState, string> = {
  off: 'Tap anywhere to start it.',
  silent: 'Check the mics and the mixer.',
  quiet: '',
  good: 'Fine. A little louder is the sweet spot.',
  near: 'Right where it should be.',
  loud: '',
}
const PEAK_HOLD_MS = 1500
const CELL_W = 26, CELL_H = 9, FRAME = { off: 0, green: 1, yellow: 2, red: 3 } as const

export interface AutoLevel { available: boolean; on: boolean; db: number; error: string; toggle: () => void
  /** The meter already hears the gain (the mic level itself moves), so it is not added again. */
  post?: boolean }

export default function LevelMeter({ frame, stats, error, deadAir, auto, staff = false, night }: {
  frame: RefObject<MeterFrame>; stats: MeterStats; error: string; deadAir: number; auto: AutoLevel
  /** Admins and the E-board see a short note when Auto level is not set up; nobody else sees anything about it. */
  staff?: boolean
  night: boolean
}) {
  const gain = auto.on && !auto.post ? auto.db : 0
  const state: LevelState = stats.state // already includes BUTT's gain (see useInputMeter)
  const { word, tone } = levelWord(state)
  const adv = levelAdvice(stats.mid, state)
  const action = adv.dir === 'up' ? `Turn the mixer up ${adv.amount}` : adv.dir === 'down' ? (adv.amount === 'now' ? 'Turn it down now' : `Turn the mixer down ${adv.amount}`) : ''
  const autoNote = auto.on && Math.abs(auto.db) >= 3 ? `Auto level is ${auto.db > 0 ? 'adding' : 'cutting'} ${Math.abs(Math.round(auto.db))} dB.` : ''
  const clipNote = stats.clipping && stats.on && state !== 'silent' ? 'Peaks are clipping. Turn down a little.' : ''
  const tip = error || (deadAir > 0 ? `${deadAir} seconds of silence on air.` : action || clipNote || TIP[state] || autoNote)
  const alert = deadAir > 0 || tone === 'warn' || !!error || !!clipNote
  return (
    <div className="g hf">
      <div className="eng h" style={{ left: 24, top: 64 }}>Loudness</div>
      <div className="eng s" style={{ left: 100, top: 66 }}>Mic in</div>
      <Led c={stats.on ? (alert ? 'orange' : 'green') : ''} style={{ left: 128, top: 64 }} />
      <div id="meterbox" className="lw"><Bar frame={frame} gain={gain} night={night} /></div>
      <div id="metercap" className="eng" aria-hidden><span>Now</span><span>1 min</span></div>
      <div className="zone eng" id="zone0"><b>Too loud</b><small>Turn down</small></div>
      <div className="zone eng" id="zone1"><b>Sweet spot</b><small>Aim here</small></div>
      <div className="zone eng" id="zone2"><b>Good</b></div>
      <div className="zone eng" id="zone3"><b>Too quiet</b><small>Turn up</small></div>
      <div id="fb" className="lw" aria-live="polite">
        <span id="fbmain" className={`px inv ${alert ? 'org' : ''}`}>{deadAir > 0 ? 'Dead air' : word}</span>
        <span id="fbsub" className={`px ${alert ? 'org' : 'dim'}`}>{tip}</span>
      </div>
      {/* Auto level works once the helper reports the MIDI add-on is ready; until then the switch stays off. */}
      <div className="eng s" style={{ left: 18, top: 462 }} title={!auto.available && staff ? 'Auto level isn’t set up.' : undefined}>Auto level</div>
      <Sw id="autosw" on={auto.available && auto.on} label="Auto level" onChange={() => { if (auto.available) auto.toggle() }} />
      <div id="autolcd" className="lw row px">{!auto.available ? (staff ? 'n/a' : 'off') : auto.on ? `${auto.db > 0 ? '+' : ''}${auto.db.toFixed(1)}` : 'off'}</div>
    </div>
  )
}

/** The gauge, two columns of cells lit from the bottom. Left, "Now": the loudness of the last moment (0.4 s), so a few words show
 *  straight away, with one cell that holds the latest high point for a moment. Right, "1 min": the loudness of the last minute,
 *  which is what the word and the advice are about (the same number, so they always agree). Drawn from the cells sprite, and only when something changed. */
export function Bar({ frame, gain, night }: { frame: RefObject<MeterFrame>; gain: number; night: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const g = useRef(gain)
  useEffect(() => { g.current = gain }, [gain])
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const img = new Image()
    img.src = `/booth-es2/${night ? 'night' : 'day'}/cells.png`
    let raf = 0, peak = 0, peakAt = 0, drawn = ''
    const draw = () => {
      raf = requestAnimationFrame(draw)
      if (!img.complete || !img.naturalWidth) return
      const f = frame.current, now = performance.now()
      const lvl = Number.isFinite(f.long) ? f.long : f.short
      const lit = cellsLit(Number.isFinite(lvl) ? lvl + g.current : -Infinity)
      const mom = cellsLit(Number.isFinite(f.momentary) ? f.momentary + g.current : -Infinity)
      if (mom >= peak || now - peakAt > PEAK_HOLD_MS) { peak = mom; peakAt = now }
      const key = `${mom}:${peak}:${lit}`
      if (key === drawn) return
      drawn = key
      ctx.clearRect(0, 0, CELL_W * 2, METER_CELLS * CELL_H + 2)
      for (let i = 0; i < METER_CELLS; i++) {
        const y = METER_CELLS * CELL_H + 1 - CELL_H * (i + 1)
        const now = i < mom || (i === peak - 1 && peak > mom), avg = i < lit
        ctx.drawImage(img, 0, (now ? FRAME[cellZone(i)] : FRAME.off) * CELL_H, CELL_W, CELL_H, 0, y, CELL_W, CELL_H)
        ctx.drawImage(img, 0, (avg ? FRAME[cellZone(i)] : FRAME.off) * CELL_H, CELL_W, CELL_H, CELL_W, y, CELL_W, CELL_H)
      }
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [frame, night])
  return <canvas ref={canvas} id="meter" width={CELL_W * 2} height={METER_CELLS * CELL_H + 2} role="img" aria-label="Level: now on the left, last minute on the right" />
}
