'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { openSignIn } from '@/lib/signInPrompt'
import { CALENDAR_URL } from '@/lib/links'
import RoomShell, { useRoom, type RoomShow } from './RoomShell'
import ColumnShell, { Bay } from './ColumnShell'
import { useRoomWide } from '@/lib/useRoomWide'
import Sleeves, { featuredItems } from './Sleeves'
import type { SchedItem } from './RoomHome'
import { click } from './sound'

const DAY = 86_400_000
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const short = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(':00', '')
const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime() }
const FORMAT: Record<string, string> = { show: 'Show', live: 'Live', prerecorded: 'Pre-recorded', playlist: 'Planned music' }

/** Schedule in the listening room: the wall calendar, big. Click a day and its program is on the clipboard beside it. */
export default function RoomSchedule({ shows }: { shows: RoomShow[] }) {
  const wide = useRoomWide()
  return (
    <div className="room-page">
      <RoomShell page="schedule" shows={shows}>
        {wide && <Board />}
        <Sleeves items={featuredItems(shows, 3)} firstRow={1} />
      </RoomShell>
      {!wide && <ScheduleColumn />}
    </div>
  )
}

/** The schedule, the reminder bells and the "Show music" switch, for both layouts. */
function useSchedule() {
  const { user, isBabson } = useAuth()
  const [items, setItems] = useState<SchedItem[] | null>(null)
  const [err, setErr] = useState('')
  const [now, setNow] = useState(0)
  const [music, setMusic] = useState(false)
  const [bells, setBells] = useState<Set<string>>(new Set())
  const [note, setNote] = useState('')
  useEffect(() => {
    const load = () => apiGet<{ items: SchedItem[] }>('/api/schedule?days=30&back=14')
      .then(r => { setItems(r.items); setErr('') }).catch(e => { setErr(e instanceof Error ? e.message : 'Could not load the schedule.'); setItems(p => p ?? []) })
    queueMicrotask(() => setNow(Date.now()))
    load()
    const i = setInterval(() => { if (!document.hidden) { setNow(Date.now()); load() } }, 5 * 60_000)
    return () => clearInterval(i)
  }, [])
  useEffect(() => {
    if (!user) return
    apiGet<{ keys: string[] }>('/api/reminders').then(r => setBells(new Set(r.keys))).catch(() => {})
  }, [user])

  async function toggleBell(it: SchedItem) {
    if (!user) { openSignIn(); return }
    const on = !bells.has(it.reminderKey)
    click('switch')
    setBells(prev => { const n = new Set(prev); if (on) n.add(it.reminderKey); else n.delete(it.reminderKey); return n })
    setNote('')
    try {
      await api('/api/reminders', { key: it.reminderKey, on })
      setNote(on ? `You will be reminded 5 minutes before ${it.source === 'auto' ? `every ${it.title} block` : it.title} on your iPhone (Babson Radio app, notifications allowed).` : 'Reminder turned off.')
    } catch (e) {
      setBells(prev => { const n = new Set(prev); if (on) n.delete(it.reminderKey); else n.add(it.reminderKey); return n })
      setErr(e instanceof Error ? e.message : 'Could not save the reminder.')
    }
  }
  return { user, isBabson, items, err, now, music, setMusic, bells, note, toggleBell }
}

function Board() {
  const { L } = useRoom()
  const { user, isBabson, items, err, now, music, setMusic, bells, note, toggleBell } = useSchedule()
  const [month, setMonth] = useState<{ y: number; m: number } | null>(null)
  const [sel, setSel] = useState(0)
  const [open, setOpen] = useState<SchedItem | null>(null)
  useEffect(() => {
    if (!now || month) return
    const d = new Date(now)
    queueMicrotask(() => { setSel(startOfDay(now)); setMonth({ y: d.getFullYear(), m: d.getMonth() }) })
  }, [now, month])

  const calX = L.cx0 + 40, calW = L.cw - 40 - 300 - 30 - 40, clipX = L.cx0 + L.cw - 40 - 300
  const today = now ? startOfDay(now) : 0
  const minDay = today - 14 * DAY, maxDay = today + 30 * DAY
  const list = items ?? []
  const liveOf = (d: number) => list.filter(it => it.source !== 'auto' && it.startAt < d + DAY && it.endAt > d).sort((a, b) => a.startAt - b.startAt)
  const musicOf = (d: number) => list.filter(it => it.source === 'auto' && it.startAt < d + DAY && it.endAt > d).sort((a, b) => a.startAt - b.startAt)

  // the month grid: full weeks, Sunday first
  const cells: { d: number; mute: boolean }[] = []
  if (month) {
    const first = new Date(month.y, month.m, 1), last = new Date(month.y, month.m + 1, 0)
    for (let d = startOfDay(first.getTime() - first.getDay() * DAY); d <= last.getTime() || cells.length % 7; d = startOfDay(d + DAY + 3_600_000)) cells.push({ d, mute: new Date(d).getMonth() !== month.m })
  }
  const prevM = month ? new Date(month.y, month.m - 1, 1) : null, nextM = month ? new Date(month.y, month.m + 1, 1) : null
  const canPrev = !!prevM && new Date(month!.y, month!.m, 1).getTime() > minDay
  const canNext = !!nextM && nextM.getTime() <= maxDay
  const rows = Math.max(5, Math.ceil(cells.length / 7))

  const dayLive = sel ? liveOf(sel) : [], dayMusic = sel ? musicOf(sel) : []
  const prog = [...dayLive, ...(music ? dayMusic : [])].sort((a, b) => a.startAt - b.startAt)
  const selDate = sel ? new Date(sel) : null

  return (
    <>
      <span className="piclight alu" style={{ left: calX, top: 118, width: calW }} />
      <div className="bigcal" style={{ left: calX, top: 150, width: calW }}>
        <span className="nail" style={{ left: '50%', top: -26, marginLeft: -4 }} />
        <span className="rings" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <button type="button" className="flip" disabled={!canPrev} onClick={() => { click('tear'); setMonth({ y: prevM!.getFullYear(), m: prevM!.getMonth() }) }}>‹ {prevM?.toLocaleDateString([], { month: 'long' })}</button>
          <h1 style={{ margin: 0, fontSize: 44, fontWeight: 700, color: '#0b5236' }}>{month ? new Date(month.y, month.m, 1).toLocaleDateString([], { month: 'long' }) : ''} <span style={{ color: '#45403a', fontWeight: 600 }}>{month?.y}</span></h1>
          <button type="button" className="flip" disabled={!canNext} onClick={() => { click('tear'); setMonth({ y: nextM!.getFullYear(), m: nextM!.getMonth() }) }}>{nextM?.toLocaleDateString([], { month: 'long' })} ›</button>
        </div>
        <div className="grid">
          {DOWS.map(d => <span key={d} className="dow">{d}</span>)}
          {cells.map(c => {
            const live = liveOf(c.d), mus = music ? musicOf(c.d) : []
            const cls = 'day' + (c.mute ? ' mute' : '') + (c.d === today ? ' today' : '') + (c.d === sel ? ' sel' : '')
            return (
              <button key={c.d} type="button" className={cls} style={{ height: rows === 6 ? 104 : 122 }}
                      aria-label={`${new Date(c.d).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}${live.length ? `: ${live.length} live ${live.length === 1 ? 'show' : 'shows'}` : ''}`}
                      aria-pressed={c.d === sel} onClick={() => { click('tick'); setSel(c.d); setOpen(null) }}>
                <b>{new Date(c.d).getDate()}</b>
                {live.slice(0, 2).map(it => <span key={it.id} className="ev">{short(Math.max(it.startAt, c.d))} {it.title}</span>)}
                {live.length > 2 && <span className="ev">+{live.length - 2} more</span>}
                {mus.length > 0 && <span className="ev music">{mus.length === 1 ? mus[0].title : `Music: ${mus[0].title} and ${mus.length - 1} more`}</span>}
              </button>
            )
          })}
        </div>
        {err && <p role="alert" style={{ margin: '10px 0 0', fontSize: 14, fontWeight: 700, color: '#8a1d14' }}>{err}</p>}
      </div>

      <span className="piclight alu" style={{ left: clipX, top: 118, width: 300 }} />
      <div className="clipb" style={{ left: clipX, top: 170, width: 300 }}>
        <span className="nail" style={{ left: '50%', top: -14, marginLeft: -4 }} />
        <span className="clipm clipm2" />
        <div className="sheet">
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{selDate ? (sel === today ? 'Today' : selDate.toLocaleDateString([], { weekday: 'long' })) + ', ' + selDate.toLocaleDateString([], { month: 'long', day: 'numeric' }) : ' '}</h2>
          <p style={{ margin: '2px 0 8px', fontSize: 14, color: '#45403a' }}>{items === null ? 'Loading…' : dayLive.length ? `${dayLive.length} live ${dayLive.length === 1 ? 'show' : 'shows'}` : 'No live shows'}</p>
          {items !== null && prog.length === 0 && <div className="ur" style={{ gridTemplateColumns: '78px 1fr' }}><b style={{ color: '#45403a' }}>All day</b><span>Music around the clock.</span></div>}
          <div style={{ maxHeight: 220, overflowY: 'auto' }}>
          {prog.map(it => {
            const isLive = it.startAt <= now && it.endAt > now
            return (
              <div key={it.id} className="ur click" style={{ gridTemplateColumns: '70px 1fr 26px', alignItems: 'center' }}>
                <b style={{ color: it.source === 'auto' ? '#45403a' : '#a3241a' }}>{clock(Math.max(it.startAt, sel))}</b>
                <span role="button" tabIndex={0} onClick={() => { click('switch'); setOpen(o => (o?.id === it.id ? null : it)) }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setOpen(it) }}>
                  {it.title}{it.source !== 'auto' && it.hosts.length ? ` with ${it.hosts.join(' and ')}` : ''}{isLive && <span className="live"> · Live</span>}
                </span>
                {it.endAt > now
                  ? <button type="button" className={`bell${bells.has(it.reminderKey) ? ' on' : ''}`} aria-pressed={bells.has(it.reminderKey)} aria-label={`Remind me before ${it.title}`} onClick={() => void toggleBell(it)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill={bells.has(it.reminderKey) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 01-3.4 0" /></svg>
                    </button>
                  : <span />}
              </div>
            )
          })}
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0 2px', fontSize: 15, cursor: 'pointer' }}>
            <button type="button" className={`cbx2${music ? ' on' : ''}`} role="checkbox" aria-checked={music} aria-label="Show music" onClick={e => { e.preventDefault(); click('switch'); setMusic(!music) }}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M4 13 l5 5 L21 4" fill="none" stroke="#1d6b4a" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <span>Show music</span>
          </label>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#45403a' }}>Music is a plan, not a promise: votes can change it.</p>
          {note && <p role="status" style={{ margin: '6px 0 0', fontSize: 13, fontWeight: 600, color: '#0b5236' }}>{note}</p>}
          <p style={{ margin: '8px 0 0', fontSize: 14 }}><a href={CALENDAR_URL.replace(/^https?:/, 'webcal:')} className="ink2">Subscribe to the calendar</a></p>
        </div>
      </div>

      <span className="piclight alu" style={{ left: clipX, top: 612, width: 300 }} />
      {open ? (
        <div className="note-card" style={{ left: clipX, top: 640, width: 300, padding: '18px 20px', transform: 'rotate(0.6deg)', fontWeight: 500 }}>
          <span className="tack" style={{ left: 144, top: -4 }} />
          <div style={{ fontSize: 13, fontWeight: 700, color: '#45403a' }}>{FORMAT[open.format ?? ''] ?? 'Show'}{open.category ? ` · ${open.category}` : ''}</div>
          <div style={{ fontSize: 22, fontWeight: 700, margin: '2px 0 4px' }}>{open.title}</div>
          {open.hosts.length > 0 && <div style={{ fontSize: 15 }}>with {open.hosts.join(', ')}</div>}
          <div style={{ fontSize: 15, margin: '4px 0' }}>{new Date(open.startAt).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}, {clock(open.startAt)} to {clock(open.endAt)}</div>
          {open.description && <p style={{ margin: '6px 0', fontSize: 14, whiteSpace: 'pre-wrap' }}>{open.description}</p>}
          {open.source === 'auto' && <p style={{ margin: '6px 0', fontSize: 14 }}>Planned music. Listeners vote on each hour, so this can change.</p>}
          <div style={{ display: 'flex', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
            {open.showSlug && <Link href={`/shows/${open.showSlug}`} className="ink2">See the show</Link>}
            {open.source === 'auto' && !!user && isBabson && open.endAt > now && (
              <Link className="ink2" href={`/slots?start=${Math.max(open.startAt, Math.ceil((now + 36 * 3_600_000) / 1_800_000) * 1_800_000)}&len=${Math.min(90, Math.max(30, Math.round((open.endAt - open.startAt) / 60_000)))}`}>Host here</Link>
            )}
            <button type="button" className="ink2" onClick={() => setOpen(null)}>Close</button>
          </div>
        </div>
      ) : (
        <div className="note-card" style={{ left: clipX, top: 640, width: 300, padding: '18px 20px', transform: 'rotate(0.6deg)' }}>
          <span className="tack" style={{ left: 144, top: -4 }} />
          <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>This could be your show</div>
          <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>1. Do the studio training<br />2. Pick an hour in the planner<br />3. Go on air</div>
          <Link href={user && isBabson ? '/slots' : '/members'} className="holder alu" style={{ display: 'inline-grid', marginTop: 12 }}><span>Host a show</span></Link>
        </div>
      )}
    </>
  )
}


/** Schedule on phones and tablets: the next two weeks day by day on a sheet, with the bells and the "Show music" switch. */
function ScheduleColumn() {
  const { user, isBabson, items, err, now, music, setMusic, bells, note, toggleBell } = useSchedule()
  const [open, setOpen] = useState<string | null>(null)
  const today = now ? startOfDay(now) : 0
  const days = today ? Array.from({ length: 14 }, (_, i) => startOfDay(today + i * DAY + 3_600_000)) : []
  const list = items ?? []
  return (
    <ColumnShell>
      <Bay>
        <div className="paper">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
            <h1 style={{ margin: 0, fontSize: 30, fontWeight: 700, color: '#0b5236' }}>Schedule</h1>
            <a href={CALENDAR_URL.replace(/^https?:/, 'webcal:')} className="ink2">Subscribe</a>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0 4px', fontSize: 16, cursor: 'pointer' }}>
            <button type="button" className={`cbx2${music ? ' on' : ''}`} role="checkbox" aria-checked={music} aria-label="Show music" onClick={e => { e.preventDefault(); click('switch'); setMusic(!music) }}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M4 13 l5 5 L21 4" fill="none" stroke="#1d6b4a" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <span>Show music <span style={{ fontSize: 13, color: '#45403a' }}>(a plan, not a promise: votes can change it)</span></span>
          </label>
          {note && <p role="status" style={{ margin: '4px 0', fontSize: 14, fontWeight: 600, color: '#0b5236' }}>{note}</p>}
          {err && <p role="alert" style={{ margin: '4px 0', fontSize: 14, fontWeight: 700, color: '#8a1d14' }}>{err}</p>}
          {items === null && <p>Loading…</p>}
          {days.map(d => {
            const prog = list.filter(it => (music || it.source !== 'auto') && it.startAt < d + DAY && it.endAt > d && it.endAt > now).sort((p, q) => p.startAt - q.startAt)
            if (!prog.length && d !== today) return null
            return (
              <div key={d} style={{ marginTop: 14 }}>
                <h2 style={{ margin: '0 0 4px', fontSize: 18, color: '#0b5236' }}>{d === today ? 'Today' : new Date(d).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
                {prog.length === 0 && <div className="ur" style={{ gridTemplateColumns: '78px 1fr', borderBottom: 0 }}><b style={{ color: '#45403a' }}>All day</b><span>Music around the clock.</span></div>}
                {prog.map(it => {
                  const isLive = it.startAt <= now && it.endAt > now
                  return (
                    <div key={it.id}>
                      <div className="ur click" style={{ gridTemplateColumns: '72px 1fr 30px', alignItems: 'center' }}>
                        <b style={{ color: it.source === 'auto' ? '#45403a' : '#a3241a' }}>{clock(Math.max(it.startAt, d))}</b>
                        <span role="button" tabIndex={0} onClick={() => setOpen(open === it.id ? null : it.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setOpen(it.id) }}>
                          {it.title}{it.source !== 'auto' && it.hosts.length ? ` with ${it.hosts.join(' and ')}` : ''}{isLive && <span className="live"> · Live</span>}
                        </span>
                        <button type="button" className={`bell${bells.has(it.reminderKey) ? ' on' : ''}`} aria-pressed={bells.has(it.reminderKey)} aria-label={`Remind me before ${it.title}`} onClick={() => void toggleBell(it)}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill={bells.has(it.reminderKey) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 01-3.4 0" /></svg>
                        </button>
                      </div>
                      {open === it.id && (
                        <div style={{ padding: '6px 0 10px', fontSize: 15 }}>
                          <div>{clock(it.startAt)} to {clock(it.endAt)}{it.category ? ` · ${it.category}` : ''}</div>
                          {it.description && <p style={{ margin: '4px 0', whiteSpace: 'pre-wrap' }}>{it.description}</p>}
                          <div style={{ display: 'flex', gap: 14, marginTop: 4 }}>
                            {it.showSlug && <Link href={`/shows/${it.showSlug}`} className="ink2">See the show</Link>}
                            {it.source === 'auto' && !!user && isBabson && <Link className="ink2" href={`/slots?start=${Math.max(it.startAt, Math.ceil((now + 36 * 3_600_000) / 1_800_000) * 1_800_000)}&len=${Math.min(90, Math.max(30, Math.round((it.endAt - it.startAt) / 60_000)))}`}>Host here</Link>}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </Bay>
      <Bay>
        <div className="note-card flow" style={{ padding: '18px 20px', transform: 'rotate(0.6deg)' }}>
          <span className="tack" style={{ left: '50%', top: -4 }} />
          <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>This could be your show</div>
          <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.4 }}>1. Do the studio training<br />2. Pick an hour in the planner<br />3. Go on air</div>
          <Link href={user && isBabson ? '/slots' : '/members'} className="holder alu" style={{ display: 'inline-grid', marginTop: 12 }}><span>Host a show</span></Link>
        </div>
      </Bay>
    </ColumnShell>
  )
}
