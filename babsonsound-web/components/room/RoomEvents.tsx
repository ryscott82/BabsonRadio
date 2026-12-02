'use client'

// Babson Sound events: the helpers the Events page uses (details card, the add form for the E-board, the calendar to subscribe to).

import { useCallback, useEffect, useState } from 'react'
import { api, apiDelete, apiGetPublic } from '@/lib/auth'
import { EVENTS_CALENDAR_URL } from '@/lib/links'
import type { SoundEvent } from '@/lib/soundEvents'
import { click } from './sound'

const TZ = 'America/New_York'
const time = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ })
const sameDay = (a: number, b: number) => new Date(a).toLocaleDateString('en-CA', { timeZone: TZ }) === new Date(b).toLocaleDateString('en-CA', { timeZone: TZ })
export const whenShort = (e: SoundEvent) => `${new Date(e.startAt).toLocaleDateString('en-US', { weekday: 'short', timeZone: TZ })} ${time(e.startAt)} – ${sameDay(e.startAt, e.endAt) ? time(e.endAt) : `${new Date(e.endAt).toLocaleDateString('en-US', { weekday: 'short', timeZone: TZ })} ${time(e.endAt)}`}`
export const whenLong = (e: SoundEvent) => `${new Date(e.startAt).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: TZ })} · ${time(e.startAt)} – ${time(e.endAt)}`
export const webcal = EVENTS_CALENDAR_URL.replace(/^https?:/, 'webcal:')

/** One event's .ics, for "Add to my calendar". */
export function oneIcs(e: SoundEvent): string {
  const st = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Babson Radio//Event//EN', 'BEGIN:VEVENT', `UID:${e.id.replace(/[^A-Za-z0-9._:-]/g, '')}@babsonradio.com`,
    `DTSTAMP:${st(Date.now())}`, `DTSTART:${st(e.startAt)}`, `DTEND:${st(e.endAt)}`, `SUMMARY:${esc(e.title)}`, ...(e.place ? [`LOCATION:${esc(e.place)}`] : []),
    ...(e.details ? [`DESCRIPTION:${esc(e.details)}`] : []), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`
}

/** The events everyone sees, kept fresh while the page is open. */
export function useSoundEvents(initial: SoundEvent[] | null) {
  const [events, setEvents] = useState<SoundEvent[] | null>(initial)
  const load = useCallback(() => apiGetPublic<{ events: SoundEvent[] }>('/api/events/all').then(r => setEvents(r.events)).catch(() => setEvents(e => e ?? [])), [])
  useEffect(() => { queueMicrotask(() => { void load() }) }, [load])
  return { events, reload: load }
}

export function CopyLink() {
  const [done, setDone] = useState(false)
  return (
    <button type="button" className="ink2" onClick={() => { void navigator.clipboard?.writeText(EVENTS_CALENDAR_URL).then(() => { setDone(true); setTimeout(() => setDone(false), 2000) }) }}>
      {done ? 'Copied' : 'Copy the link'}
    </button>
  )
}

export function Details({ e, canEdit, onEdit, onGone }: { e: SoundEvent; canEdit: boolean; onEdit: () => void; onGone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState(false)
  const [err, setErr] = useState('')
  async function takeDown() {
    setBusy(true); setErr('')
    try { await apiDelete(`/api/events/club?id=${encodeURIComponent(e.id)}`, {}); click('tear'); onGone() }
    catch (x) { setErr(x instanceof Error ? x.message : 'Could not take it down.') }
    setBusy(false)
  }
  return (
    <>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#45403a' }}>{whenLong(e)}</div>
      <h2 style={{ margin: '2px 0 6px', fontSize: 22, fontWeight: 700 }}>{e.title}</h2>
      {e.place && <div style={{ fontSize: 15 }}>{e.place}</div>}
      {e.details && <p style={{ margin: '8px 0', fontSize: 14, lineHeight: 1.35, whiteSpace: 'pre-wrap', maxHeight: 220, overflowY: 'auto' }}>{e.details}</p>}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 8 }}>
        <a className="ink2" href={oneIcs(e)} download={`${e.title.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}.ics`}>Add to my calendar</a>
        {e.belongUrl && <a className="ink2" href={e.belongUrl} target="_blank" rel="noopener noreferrer">See it on Belong</a>}
        {canEdit && <button type="button" className="ink2" onClick={onEdit}>Edit</button>}
        {canEdit && !ask && <button type="button" className="ink2" onClick={() => setAsk(true)}>Take it down</button>}
      </div>
      {ask && (
        <div style={{ marginTop: 10, fontSize: 14 }}>
          Take “{e.title}” off the board and the calendar?
          <div style={{ display: 'flex', gap: 12, marginTop: 6 }}>
            <button type="button" className="ink2" disabled={busy} onClick={() => void takeDown()}>Take it down</button>
            <button type="button" className="ink2" onClick={() => setAsk(false)}>Keep it</button>
          </div>
        </div>
      )}
      {err && <p role="alert" style={{ margin: '6px 0 0', fontSize: 13, color: '#8a1d14' }}>{err}</p>}
    </>
  )
}

/** yyyy-mm-dd and hh:mm in Eastern for a time, and back. */
const etParts = (ms: number) => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))
  const g = (t: string) => p.find(x => x.type === t)?.value ?? '00'
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` }
}
export function etToMs(date: string, hhmm: string): number {
  const [y, m, d] = date.split('-').map(Number), [h, mi] = hhmm.split(':').map(Number)
  if (!y || !m || !d || !Number.isFinite(h) || !Number.isFinite(mi)) return NaN
  const guess = Date.UTC(y, m - 1, d, h, mi)
  const back = etParts(guess)
  const [by, bm, bd] = back.date.split('-').map(Number), [bh, bmi] = back.time.split(':').map(Number)
  return guess + (guess - Date.UTC(by, bm - 1, bd, bh, bmi))
}

/** E-board and admins: add an event (or change one of ours). It goes on the board, the app and the subscribe calendar. */
export function AddEvent({ edit, onDone }: { edit: SoundEvent | null; onDone: () => void }) {
  const start0 = edit ? etParts(edit.startAt) : null, end0 = edit ? etParts(edit.endAt) : null
  const [title, setTitle] = useState(edit?.title ?? '')
  const [date, setDate] = useState(start0?.date ?? '')
  const [from, setFrom] = useState(start0?.time ?? '19:00')
  const [to, setTo] = useState(end0?.time ?? '21:00')
  const [place, setPlace] = useState(edit?.place ?? '')
  const [details, setDetails] = useState(edit?.details ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function save(ev: React.FormEvent) {
    ev.preventDefault(); setErr('')
    const startAt = etToMs(date, from)
    let endAt = etToMs(date, to)
    if (endAt <= startAt) endAt += 86_400_000 // ends after midnight
    if (!title.trim() || !Number.isFinite(startAt)) { setErr('Add a title, a day and a start time.'); return }
    setBusy(true)
    try { await api('/api/events/club', { ...(edit ? { id: edit.id } : {}), title, startAt, endAt, place, details }); click('tear'); onDone() }
    catch (x) { setErr(x instanceof Error ? x.message : 'Could not pin it up.') }
    setBusy(false)
  }
  return (
    <form onSubmit={save}>
      <h2 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 700 }}>{edit ? 'Change the event' : 'Add an event'}</h2>
      <label className="fl">Title<input value={title} onChange={e => setTitle(e.target.value)} maxLength={100} placeholder="Learn to DJ night" required /></label>
      <label className="fl">Day<input type="date" value={date} onChange={e => setDate(e.target.value)} required /></label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <label className="fl">Starts<input type="time" value={from} onChange={e => setFrom(e.target.value)} required /></label>
        <label className="fl">Ends<input type="time" value={to} onChange={e => setTo(e.target.value)} required /></label>
      </div>
      <label className="fl">Where<input value={place} onChange={e => setPlace(e.target.value)} maxLength={120} placeholder="Studio, PMC basement" /></label>
      <label className="fl">Details<textarea rows={3} value={details} onChange={e => setDetails(e.target.value)} maxLength={1000} /></label>
      {err && <p role="alert" style={{ margin: '0 0 6px', fontSize: 13, color: '#8a1d14' }}>{err}</p>}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6 }}>
        <button type="submit" className="holder alu" style={{ border: 0, cursor: 'pointer' }} disabled={busy}><span>{busy ? 'Pinning…' : edit ? 'Save' : 'Pin it up'}</span></button>
        {edit ? <button type="button" className="ink2" onClick={onDone}>Cancel</button> : <span style={{ fontSize: 13, color: '#45403a' }}>E-board and admins only</span>}
      </div>
    </form>
  )
}
