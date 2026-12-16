'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Btn } from './es2/Stage'
import { errText, helper, mmss } from './helper'

// "Record a show": BUTT's recorder only, no stream. The console's checks (as for Go live), then Record / Pause / Resume / Stop on the panel's big key.
// After Stop the take uploads by itself, named after the host and the day ("Ryan Scott, Dec 14"): the studio helper keeps the file on this PC and
// uploads it straight to AzuraCast (folder "Student recordings"), then tells the website. While it uploads, the big key shows how far it is.
// A take left on this PC (signed out mid-take, say) is uploaded the same way the next time its owner is at the booth.

export interface Upload {
  id: string; title: string; phase: 'uploading' | 'saving' | 'uploaded' | 'failed'; percent: number; error: string
  waitingForLive: boolean; retryInSec: number; attached: boolean; warning: string; createdAt: number
}
interface Take { id: string; durationSec: number; createdAt: number }
export interface RecState {
  canRecord: boolean
  recorder: { state: 'idle' | 'recording' | 'paused'; id: string; uid: string; name: string; elapsedSec: number }
  takes: Take[]; uploads: Upload[]
}

/** Polls the helper for the recorder and my uploads (local only, every 2 seconds). */
export function useRecState(getToken: () => Promise<string>) {
  const [st, setSt] = useState<RecState | null>(null)
  const load = useCallback(async () => {
    try { setSt(await helper<RecState>(`/record/state?token=${encodeURIComponent(await getToken())}`)) } catch { /* helper down: the page says so */ }
  }, [getToken])
  useEffect(() => {
    const first = setTimeout(load, 0), t = setInterval(load, 2000)
    return () => { clearTimeout(first); clearInterval(t) }
  }, [load])
  return { st, reload: load }
}

/** An upload that is not finished (or failed), and how far it is: for the panel's keys. */
export function uploadNow(st: RecState | null): { pct: number; word: string; failed: boolean; id: string } | null {
  const ups = st?.uploads ?? []
  const u = ups.find(x => x.phase === 'failed') ?? ups.find(x => x.phase !== 'uploaded')
  if (!u) return null
  const pct = u.phase === 'saving' ? 100 : Math.max(0, Math.min(100, Math.round(u.percent)))
  return { pct, word: uploadWord(u), failed: u.phase === 'failed', id: u.id }
}

/** "Ryan Scott, Dec 14": the name a recording gets. */
export const takeTitle = (host: string, at: number) => `${host.trim() || 'Studio recording'}, ${new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`

export default function RecordShow(p: {
  st: RecState | null; reload: () => void; getToken: () => Promise<string>; live: boolean; ready: boolean; myUid: string
  /** The console's checks (Mic check, Clean or Explicit, Show type) are all set; if not, what is left. */
  checksOk: boolean; checksWhy: string
  /** The small key above the big one is free (Stay is not showing there). */
  extra: boolean
  /** Who is recording: the take is named after them and the day. */
  host: string
  /** One line about uploads, for the panel's read-out ('' when there is nothing to say). */
  onStatus: (text: string) => void
}) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const { getToken, reload, host } = p

  /** Upload a take: named after the host and the day it was recorded. */
  const sent = useRef(new Set<string>())
  const upload = useCallback(async (id: string, at: number) => {
    if (sent.current.has(id)) return
    sent.current.add(id)
    try { await helper('/record/save', { token: await getToken(), id, title: takeTitle(host, at), bookingId: '', requestId: '', cleanConfirmed: false }); reload() }
    catch (e) { sent.current.delete(id); setError(errText(e)) }
  }, [getToken, reload, host])

  const act = async (label: string, path: string, then?: (r: { id?: string; durationSec?: number; mine?: boolean }) => void) => {
    setBusy(label); setError('')
    try { const r = await helper<{ id?: string; durationSec?: number; mine?: boolean }>(path, { token: await getToken() }); then?.(r); reload() }
    catch (e) { setError(errText(e)) } finally { setBusy('') }
  }

  const rec = p.st?.recorder
  const mine = !!rec && rec.uid === p.myUid
  const going = rec && rec.state !== 'idle'

  // Takes still on this PC (mine): upload them.
  const takes = p.st?.takes
  useEffect(() => { if (takes?.length) queueMicrotask(() => { for (const t of takes) void upload(t.id, t.createdAt) }) }, [takes, upload])

  const retry = async (id: string) => {
    setError('')
    try { await helper('/uploads/retry', { token: await getToken(), id }); reload() } catch (e) { setError(errText(e)) }
  }
  const up = uploadNow(p.st)
  const status = error || (up ? `Recording: ${up.word}` : (p.st?.uploads ?? []).find(u => u.warning)?.warning || '')
  const { onStatus } = p
  useEffect(() => { onStatus(status) }, [status, onStatus])
  useEffect(() => () => onStatus(''), [onStatus])

  const why = !p.st ? 'Waiting for the studio helper' : !p.st.canRecord ? 'Take the training to record' : p.live ? 'End the live show first' : !p.ready ? 'Waiting for the station to start' : p.checksOk ? 'Records on this computer only, nothing goes on air' : p.checksWhy
  return (
    <>
      {going ? (
        <>
          {rec.state === 'recording'
            ? <Btn id="golive2" kind="lv" disabled={!!busy} onClick={() => act('pause', '/record/pause')}><b>{busy === 'pause' ? '…' : 'Pause'}</b><span>keeps the take</span></Btn>
            : <Btn id="golive2" kind="lv" on disabled={!!busy || !mine} onClick={() => act('resume', '/record/resume')}><b>{busy === 'resume' ? '…' : 'Resume'}</b><span>{mine ? 'carry on' : 'only who started it'}</span></Btn>}
          <div className="eng s" style={{ left: 12, top: 329 }}>{rec.state === 'paused' ? 'Paused' : 'Recording'}{mine ? '' : `, started by ${rec.name}`}. Not on air.</div>
          <Btn id="golive" kind="lv" on disabled={!!busy}
               onClick={() => act('stop', '/record/stop', r => { if (r.id && r.mine) void upload(r.id, Date.now()) })}>
            <b>{busy === 'stop' ? 'Stopping…' : 'Stop recording'}</b>
            <span>{mmss(rec.elapsedSec)} recorded. It uploads by itself.</span>
          </Btn>
        </>
      ) : up && !up.failed ? (
        <Btn id="golive" kind="lv" disabled aria-label={`Uploading ${up.pct}% complete`}>
          <b className="upl">{up.pct >= 100 ? 'Uploaded, finishing up' : `Uploading ${up.pct}% Complete`}</b>
          <span className="keep">Go live opens when it’s done</span>
        </Btn>
      ) : (
        <Btn id="golive" kind="lv" onClick={() => act('start', '/record/start')} disabled={!!busy || !p.checksOk || !p.st?.canRecord || p.live || !p.ready}>
          <b>{busy === 'start' ? 'Starting…' : 'Record'}</b>
          <span>{why}</span>
        </Btn>
      )}
      {/* The small key above the big one: try a failed upload again. */}
      {p.extra && up?.failed && <Btn id="adsbtn" onClick={() => retry(up.id)}>Retry upload</Btn>}
    </>
  )
}

const uploadWord = (u: Upload) =>
  u.phase === 'uploaded' ? (u.attached ? 'Uploaded, attached to your show' : 'Uploaded')
    : u.phase === 'failed' ? 'Upload failed. The recording stays on this computer'
      : u.phase === 'saving' ? 'Uploaded. Telling the website…'
        : u.waitingForLive ? 'Waiting until the live show ends' : `Uploading ${u.percent}%`
