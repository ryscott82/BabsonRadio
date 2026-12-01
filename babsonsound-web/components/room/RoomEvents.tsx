'use client'

import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiDelete, apiGetPublic } from '@/lib/auth'
import { EVENTS_CALENDAR_URL } from '@/lib/links'
import type { SoundEvent } from '@/lib/soundEvents'
import RoomShell, { useRoom, type RoomShow } from './RoomShell'
import Sleeves, { featuredItems } from './Sleeves'
import ColumnShell, { Bay } from './ColumnShell'
import { useRoomWide } from '@/lib/useRoomWide'
import { click } from './sound'

const TZ = 'America/New_York'
const PINS = ['#c22f22', '#2e5c96', '#e0b020', '#1d7850', '#c22f22', '#7a3e8c']
const TILT = [-1.6, 1.2, -0.6, 1.8, -1.1, 0.7]
const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { day: 'numeric', timeZone: TZ })
const mon = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', timeZone: TZ })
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

/** Events in the listening room: flyers on the club's cork board; the clipboard has the details, and for the E-board the form to add one. */
export default function RoomEvents({ shows, initial }: { shows: RoomShow[]; initial: SoundEvent[] | null }) {
  const wide = useRoomWide()
  return (
    <div className="room-page">
      <RoomShell page="events" shows={shows}>
        {wide && <Board initial={initial} />}
        <Sleeves items={featuredItems(shows, 3)} firstRow={1} />
      </RoomShell>
      {!wide && <EventsColumn initial={initial} />}
    </div>
  )
}

/** Events on phones and tablets: the cork board one or two flyers wide, the add form for the E-board, the calendar to subscribe to. */
function EventsColumn({ initial }: { initial: SoundEvent[] | null }) {
  const { isDirector } = useAuth()
  const { events, reload } = useSoundEvents(initial)
  const [sel, setSel] = useState<SoundEvent | null>(null)
  const [editing, setEditing] = useState<SoundEvent | null>(null)
  const list = events ?? []
  return (
    <ColumnShell>
      <Bay className="cork">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', margin: '0 2px 14px' }}>
          <h1 className="stencil" style={{ margin: 0, fontSize: 48 }}>Events</h1>
          <span className="tag" style={{ padding: '4px 10px', fontSize: 14, fontWeight: 700, color: '#2b2720', background: '#f2c94c', transform: 'rotate(-1deg)', boxShadow: '1px 2px 3px rgba(0,0,0,.35)' }}>Babson Sound, Babson Radio and the studio</span>
        </div>
        {events === null && <div className="paper">Loading the board…</div>}
        {events !== null && list.length === 0 && <div className="paper">Nothing pinned up yet. New events show up here and in the calendar below.</div>}
        <div className="flyers">
          {list.map((e, i) => (
            <button key={e.id} type="button" className="flyer" style={{ '--r': `${TILT[i % TILT.length] / 2}deg`, '--pin': PINS[i % PINS.length], minHeight: 0 } as CSSProperties}
                    aria-label={`${e.title}, ${whenLong(e)}`} onClick={() => { click('switch'); setSel(e) }}>
              <span className="pin" />
              <span className="date"><b>{day(e.startAt)}</b><i>{mon(e.startAt)}</i></span>
              <span className="ttl">{e.title}</span>
              <span className="when">{whenShort(e)}</span>
              <span className="where">{e.place}</span>
              {e.source === 'belong' && <span className="src">On Belong</span>}
            </button>
          ))}
        </div>
      </Bay>
      {isDirector && (
        <Bay>
          <div className="clipb flow" style={{ width: '100%', maxWidth: 520, margin: '14px auto 0' }}>
            <span className="nail" style={{ left: '50%', top: -14, marginLeft: -4 }} /><span className="clipm clipm2" />
            <div className="sheet"><AddEvent key={editing?.id ?? 'new'} edit={editing} onDone={() => { setEditing(null); void reload() }} /></div>
          </div>
        </Bay>
      )}
      <Bay>
        <div className="note-card flow" style={{ padding: '18px 20px', transform: 'rotate(-0.6deg)', maxWidth: 520, margin: '0 auto' }}>
          <span className="tack" style={{ left: '50%', top: -4 }} />
          <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Never miss one</div>
          <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.4 }}>Add the Babson Sound calendar to your phone. New events show up on their own. No radio shows, just events.</div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12 }}>
            <a href={webcal} className="holder alu" style={{ display: 'inline-grid' }}><span>Subscribe</span></a>
            <CopyLink />
          </div>
        </div>
      </Bay>
      {sel && (
        <div className="sheetm" onClick={() => setSel(null)}>
          <div className="paper" role="dialog" aria-modal="true" aria-label={sel.title} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="button" className="ink2" onClick={() => setSel(null)}>Close</button></div>
            <Details e={sel} canEdit={isDirector && sel.source === 'club'} onEdit={() => { setEditing(sel); setSel(null) }} onGone={() => { setSel(null); void reload() }} />
          </div>
        </div>
      )}
    </ColumnShell>
  )
}

function Board({ initial }: { initial: SoundEvent[] | null }) {
  const { L } = useRoom()
  const { isDirector } = useAuth()
  const { events, reload } = useSoundEvents(initial)
  const [sel, setSel] = useState<string | null>(null)
  const [editing, setEditing] = useState<SoundEvent | null>(null)
  const list = events ?? []
  const picked = list.find(e => e.id === sel) ?? null
  const bw = L.cw - 40 - 300 - 30 - 40, bx = L.cx0 + 40, sx = L.cx0 + L.cw - 40 - 300
  return (
    <>
      <span className="piclight alu" style={{ left: bx, top: 98, width: bw }} />
      <div className="corkb" style={{ left: bx, top: 130, width: bw, height: 890 }}>
        <div className="cork-in" style={{ overflowY: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, margin: '4px 6px 14px' }}>
            <h1 className="stencil" style={{ margin: 0 }}>Events</h1>
            <span className="tag">Babson Sound, Babson Radio and the studio</span>
          </div>
          {events === null && <p className="flyer" style={{ minHeight: 0, cursor: 'default', display: 'block', maxWidth: 420 }}>Loading the board…</p>}
          {events !== null && list.length === 0 && (
            <div className="flyer" style={{ minHeight: 0, display: 'block', cursor: 'default', maxWidth: 420 }}>
              <span className="pin" />
              <span className="ttl" style={{ display: 'block' }}>Nothing pinned up yet</span>
              <span className="when" style={{ display: 'block', marginTop: 4 }}>New events show up here and in the calendar you can subscribe to.</span>
            </div>
          )}
          <div className="flyers">
            {list.map((e, i) => (
              <button key={e.id} type="button" className={`flyer${sel === e.id ? ' on' : ''}`} style={{ '--r': `${TILT[i % TILT.length]}deg`, '--pin': PINS[i % PINS.length] } as CSSProperties}
                      aria-pressed={sel === e.id} aria-label={`${e.title}, ${whenLong(e)}`} onClick={() => { click('switch'); setSel(sel === e.id ? null : e.id); setEditing(null) }}>
                <span className="pin" />
                <span className="date"><b>{day(e.startAt)}</b><i>{mon(e.startAt)}</i></span>
                <span className="ttl">{e.title}</span>
                <span className="when">{whenShort(e)}</span>
                <span className="where">{e.place}</span>
                {e.source === 'belong' && <span className="src">On Belong</span>}
              </button>
            ))}
          </div>
        </div>
      </div>

      <span className="piclight alu" style={{ left: sx, top: 98, width: 300 }} />
      <div className="clipb" style={{ left: sx, top: 150, width: 300 }}>
        <span className="nail" style={{ left: '50%', top: -14, marginLeft: -4 }} />
        <span className="clipm clipm2" />
        <div className="sheet">
          {picked && !editing ? (
            <Details e={picked} canEdit={isDirector && picked.source === 'club'} onEdit={() => setEditing(picked)}
                     onGone={() => { setSel(null); void reload() }} />
          ) : isDirector ? (
            <AddEvent key={editing?.id ?? 'new'} edit={editing} onDone={() => { setEditing(null); setSel(null); void reload() }} />
          ) : list[0] ? (
            <>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#45403a' }}>Next up</div>
              <Details e={list[0]} canEdit={false} onEdit={() => {}} onGone={() => {}} />
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 15 }}>When the E-board pins up an event, its details show here.</p>
          )}
        </div>
      </div>

      <span className="piclight alu" style={{ left: sx, top: 700, width: 300 }} />
      <div className="note-card" style={{ left: sx, top: 728, width: 300, padding: '18px 20px', transform: 'rotate(-0.6deg)' }}>
        <span className="tack" style={{ left: 144, top: -4 }} />
        <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Never miss one</div>
        <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>Add the Babson Sound calendar to your phone. New events show up on their own. No radio shows, just events.</div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12 }}>
          <a href={webcal} className="holder alu" style={{ display: 'inline-grid' }}><span>Subscribe</span></a>
          <CopyLink />
        </div>
      </div>
    </>
  )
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
