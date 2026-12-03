'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { AUTO_GAIN_RANGE, CLIP_DBFS, autoStep, nextGain } from '@/lib/booth'
import { errText, helper, loadPref, savePref } from './helper'
import type { MeterFrame } from './useInputMeter'
import type { AutoLevel } from './LevelMeter'

/** Auto level: nudges the mic level toward the station's level. Either BUTT's Master Gain through a MIDI link (the meter hears the
 *  mic before that gain), or, on the studio PC, the Windows recording level of the mixer ("post": the meter already hears the change). */
/** Puts the mic back to its normal level (no sign-in needed). The booth calls it when it goes back to the sign-in screen. */
export const resetGain = () => helper<{ db: number }>('/gain/reset', {})

export function useAutoGain(frame: RefObject<MeterFrame>, getToken: () => Promise<string>): AutoLevel {
  const [available, setAvailable] = useState(false)
  const [error, setError] = useState('')
  const [db, setDb] = useState(0)
  const [on, setOn] = useState(() => loadPref('autoLevel', '1') === '1')
  const dbRef = useRef(0)
  const [post, setPost] = useState(false)

  // Asks the helper if the MIDI add-on is ready: now, and once a minute until it is (the control appears by itself, no site change needed).
  useEffect(() => {
    let stop = false
    const ask = () => helper<{ available: boolean; db: number; error: string; post?: boolean }>('/gain')
      .then(r => { if (stop) return; setAvailable(r.available); setError(r.error); setDb(r.db); dbRef.current = r.db; setPost(!!r.post) })
      .catch(() => { if (!stop) setAvailable(false) })
    ask()
    const t = available ? null : setInterval(ask, 60_000)
    return () => { stop = true; if (t) clearInterval(t) }
  }, [available])

  const send = useCallback(async (value: number) => {
    const r = await helper<{ db: number }>('/gain', { token: await getToken(), db: value })
    dbRef.current = r.db; setDb(r.db)
  }, [getToken])

  useEffect(() => {
    if (!on || !available) return
    let wait = 0
    const t = setInterval(() => {
      if (wait > 0) { wait--; return }
      const f = frame.current
      if (post) {
        // The meter already includes the gain, so work out a step from what it hears, then give its 3-second window time to catch up.
        const step = autoStep(f.short, f.momentary, Math.max(f.peak[0], f.peak[1]) >= CLIP_DBFS)
        const next = Math.max(AUTO_GAIN_RANGE[0], Math.min(AUTO_GAIN_RANGE[1], dbRef.current + step))
        if (Math.abs(next - dbRef.current) >= 0.3) { wait = 2; send(next).catch(e => setError(errText(e))) }
        return
      }
      const clipped = Math.max(f.peak[0], f.peak[1]) + dbRef.current >= CLIP_DBFS
      const next = nextGain(dbRef.current, f.short, f.momentary, clipped)
      if (Math.abs(next - dbRef.current) >= 0.3) send(next).catch(e => setError(errText(e)))
    }, 1000)
    return () => clearInterval(t)
  }, [on, available, post, frame, send])

  const toggle = useCallback(() => {
    const v = !on
    setOn(v); savePref('autoLevel', v ? '1' : '0')
    if (!v) send(0).catch(e => setError(errText(e))) // back to unity gain, so the mixer alone sets the level
  }, [on, send])

  return { available, on: on && available, db, error, toggle, post }
}
