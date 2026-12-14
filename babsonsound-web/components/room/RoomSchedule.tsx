'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { openSignIn } from '@/lib/signInPrompt'
import type { SoundEvent } from '@/lib/soundEvents'
import RoomShell, { useRoom, type RoomShow } from './RoomShell'
import ColumnShell, { Bay } from './ColumnShell'
import { useRoomWide } from '@/lib/useRoomWide'
import Sleeves, { featuredItems } from './Sleeves'
import { WallCalendar, type SchedItem } from './RoomHome'
import { click } from './sound'
import { AddEvent, CopyLink, Details, useSoundEvents, webcal } from './RoomEvents'

const DAY = 86_400_000
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const short = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(':00', '')
const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime() }
const FORMAT: Record<string, string> = { show: 'Show', live: 'Live', prerecorded: 'Pre-recorded', playlist: 'Planned music' }

/** Events in the listening room: the wall calendar, big, with Babson Sound events and live shows. Click a day and it is on the clipboard beside it. */
export default function RoomSchedule({ shows, initial }: { shows: RoomShow[]; initial: SoundEvent[] | null }) {
  const wide = useRoomWide()
  return (
    <div className="room-page">
      <RoomShell page="schedule" shows={shows}>
        {wide && <Board initial={initial} />}
        <Sleeves items={featuredItems(shows, 3)} firstRow={1} />
      </RoomShell>
      {!wide && <ScheduleColumn initial={initial} shows={shows} />}
    </div>
  )
}

/** Babson Sound events that touch a day (local time), earliest first. */
const eventsOf = (list: SoundEvent[], d: number) => list.filter(e => e.startAt < d + DAY && e.endAt > d).sort((a, b) => a.startAt - b.startAt)

/** The big green button: the Babson Sound calendar on your phone. */
function Subscribe({ big = false }: { big?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
      <a href={webcal} className={`subscribe${big ? ' big' : ''}`} onClick={() => click('switch')}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M12 14v4M10 16h4" /></svg>
        Add to my calendar
      </a>
      <CopyLink />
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

type Open = { kind: 'show'; it: SchedItem } | { kind: 'event'; e: SoundEvent } | { kind: 'add'; edit: SoundEvent | null }

function Board({ initial }: { initial: SoundEvent[] | null }) {
  const { L } = useRoom()
  const { user, isBabson, items, err, now, music, setMusic, bells, note, toggleBell } = useSchedule()
  const { isDirector } = useAuth()
  const { events, reload } = useSoundEvents(initial)
  const evs = events ?? []
  const [month, setMonth] = useState<{ y: number; m: number } | null>(null)
  const [sel, setSel] = useState(0)
  const [open, setOpen] = useState<Open | null>(null)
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

  const dayLive = sel ? liveOf(sel) : [], dayMusic = sel ? musicOf(sel) : [], dayEv = sel ? eventsOf(evs, sel) : []
  const prog = [...dayLive, ...(music ? dayMusic : [])].sort((a, b) => a.startAt - b.startAt)
  const selDate = sel ? new Date(sel) : null

  return (
    <>
      <span className="piclight alu" style={{ left: calX, top: 98, width: calW }} />
      <div className="bigcal" style={{ left: calX, top: 130, width: calW }}>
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
            const live = liveOf(c.d), mus = music ? musicOf(c.d) : [], ev = eventsOf(evs, c.d)
            const shown = [...ev.map(e => ({ k: e.id, cls: 'ev club', t: `${short(Math.max(e.startAt, c.d))} ${e.title}` })), ...live.map(it => ({ k: it.id, cls: 'ev', t: `${short(Math.max(it.startAt, c.d))} ${it.title}` }))]
            const cls = 'day' + (c.mute ? ' mute' : '') + (c.d === today ? ' today' : '') + (c.d === sel ? ' sel' : '')
            return (
              <button key={c.d} type="button" className={cls} style={{ height: rows === 6 ? 104 : 122 }}
                      aria-label={`${new Date(c.d).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}${ev.length ? `: ${ev.length} ${ev.length === 1 ? 'event' : 'events'}` : ''}${live.length ? `, ${live.length} live ${live.length === 1 ? 'show' : 'shows'}` : ''}`}
                      aria-pressed={c.d === sel} onClick={() => { click('tick'); setSel(c.d); setOpen(null) }}>
                <b>{new Date(c.d).getDate()}</b>
                {shown.slice(0, 2).map(x => <span key={x.k} className={x.cls}>{x.t}</span>)}
                {shown.length > 2 && <span className="ev">+{shown.length - 2} more</span>}
                {mus.length > 0 && <span className="ev music">{mus.length === 1 ? mus[0].title : `Music: ${mus[0].title} and ${mus.length - 1} more`}</span>}
              </button>
            )
          })}
        </div>
        {err && <p role="alert" style={{ margin: '10px 0 0', fontSize: 14, fontWeight: 700, color: '#8a1d14' }}>{err}</p>}
      </div>

      <span className="piclight alu" style={{ left: clipX, top: 98, width: 300 }} />
      <div className="clipb" style={{ left: clipX, top: 150, width: 300 }}>
        <span className="nail" style={{ left: '50%', top: -14, marginLeft: -4 }} />
        <span className="clipm clipm2" />
        <div className="sheet">
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{selDate ? (sel === today ? 'Today' : selDate.toLocaleDateString([], { weekday: 'long' })) + ', ' + selDate.toLocaleDateString([], { month: 'long', day: 'numeric' }) : ' '}</h2>
          <div style={{ maxHeight: 270, overflowY: 'auto', marginTop: 6 }}>
            {dayEv.map(e => (
              <div key={e.id} className="ur click" style={{ gridTemplateColumns: '70px 1fr', alignItems: 'center' }}>
                <b style={{ color: '#0b5236' }}>{clock(Math.max(e.startAt, sel))}</b>
                <span role="button" tabIndex={0} onClick={() => { click('switch'); setOpen(o => (o?.kind === 'event' && o.e.id === e.id ? null : { kind: 'event', e })) }} onKeyDown={k => { if (k.key === 'Enter' || k.key === ' ') setOpen({ kind: 'event', e }) }}>
                  {e.title}{e.place ? <span style={{ color: '#45403a' }}> · {e.place}</span> : null}
                </span>
              </div>
            ))}
            {prog.map(it => {
              const isLive = it.startAt <= now && it.endAt > now
              return (
                <div key={it.id} className="ur click" style={{ gridTemplateColumns: '70px 1fr 26px', alignItems: 'center' }}>
                  <b style={{ color: it.source === 'auto' ? '#45403a' : '#a3241a' }}>{clock(Math.max(it.startAt, sel))}</b>
                  <span role="button" tabIndex={0} onClick={() => { click('switch'); setOpen(o => (o?.kind === 'show' && o.it.id === it.id ? null : { kind: 'show', it })) }} onKeyDown={k => { if (k.key === 'Enter' || k.key === ' ') setOpen({ kind: 'show', it }) }}>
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
            {items !== null && events !== null && dayEv.length === 0 && prog.length === 0 && <p style={{ margin: '8px 0', fontSize: 15, color: '#45403a' }}>Nothing planned.</p>}
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0 2px', fontSize: 15, cursor: 'pointer' }}>
            <button type="button" className={`cbx2${music ? ' on' : ''}`} role="checkbox" aria-checked={music} aria-label="Show music" onClick={e => { e.preventDefault(); click('switch'); setMusic(!music) }}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M4 13 l5 5 L21 4" fill="none" stroke="#1d6b4a" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <span>Show music</span>
          </label>
          {note && <p role="status" style={{ margin: '6px 0 0', fontSize: 13, fontWeight: 600, color: '#0b5236' }}>{note}</p>}
          {isDirector && <p style={{ margin: '8px 0 0' }}><button type="button" className="ink2" onClick={() => { click('switch'); setOpen({ kind: 'add', edit: null }) }}>Add an event</button></p>}
        </div>
      </div>

      <span className="piclight alu" style={{ left: clipX, top: 592, width: 300 }} />
      <div className="note-card" style={{ left: clipX, top: 620, width: 300, padding: '18px 20px', transform: 'rotate(0.6deg)', fontWeight: 500, maxHeight: 330, overflowY: 'auto' }}>
        <span className="tack" style={{ left: 144, top: -4 }} />
        {open?.kind === 'event' ? (
          <>
            <Details e={open.e} canEdit={isDirector && open.e.source === 'club'} onEdit={() => setOpen({ kind: 'add', edit: open.e })} onGone={() => { setOpen(null); void reload() }} />
            <button type="button" className="ink2" style={{ marginTop: 8 }} onClick={() => setOpen(null)}>Close</button>
          </>
        ) : open?.kind === 'add' ? (
          <AddEvent key={open.edit?.id ?? 'new'} edit={open.edit} onDone={() => { setOpen(null); void reload() }} />
        ) : open?.kind === 'show' ? (
          <>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#45403a' }}>{FORMAT[open.it.format ?? ''] ?? 'Show'}{open.it.category ? ` · ${open.it.category}` : ''}</div>
            <div style={{ fontSize: 22, fontWeight: 700, margin: '2px 0 4px' }}>{open.it.title}</div>
            {open.it.hosts.length > 0 && <div style={{ fontSize: 15 }}>with {open.it.hosts.join(', ')}</div>}
            <div style={{ fontSize: 15, margin: '4px 0' }}>{new Date(open.it.startAt).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}, {clock(open.it.startAt)} to {clock(open.it.endAt)}</div>
            {open.it.description && <p style={{ margin: '6px 0', fontSize: 14, whiteSpace: 'pre-wrap' }}>{open.it.description}</p>}
            <div style={{ display: 'flex', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
              {open.it.showSlug && <Link href={`/shows/${open.it.showSlug}`} className="ink2">See the show</Link>}
              {open.it.source === 'auto' && !!user && isBabson && open.it.endAt > now && (
                <Link className="ink2" href={`/slots?start=${Math.max(open.it.startAt, Math.ceil((now + 36 * 3_600_000) / 1_800_000) * 1_800_000)}&len=${Math.min(90, Math.max(30, Math.round((open.it.endAt - open.it.startAt) / 60_000)))}`}>Host here</Link>
              )}
              <button type="button" className="ink2" onClick={() => setOpen(null)}>Close</button>
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Never miss an event</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 14 }}>Babson Sound events on your phone, kept up to date.</div>
            <Subscribe big />
          </>
        )}
      </div>
    </>
  )
}


/** Events on phones and tablets: subscribe first, then the next two weeks day by day (events, live shows, and music when switched on). */
function ScheduleColumn({ initial, shows }: { initial: SoundEvent[] | null; shows: RoomShow[] }) {
  const { user, isBabson, items, err, now, music, setMusic, bells, note, toggleBell } = useSchedule()
  const { isDirector } = useAuth()
  const { events, reload } = useSoundEvents(initial)
  const evs = events ?? []
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState<SoundEvent | null | false>(false)
  const today = now ? startOfDay(now) : 0
  const days = today ? Array.from({ length: 14 }, (_, i) => startOfDay(today + i * DAY + 3_600_000)) : []
  const list = items ?? []
  return (
    <ColumnShell>
      <Bay>
        <div className="paper">
          <h1 style={{ margin: '0 0 12px', fontSize: 30, fontWeight: 700, color: '#0b5236' }}>Events</h1>
          <Subscribe big />
          {isDirector && adding === false && <p style={{ margin: '12px 0 0' }}><button type="button" className="ink2" onClick={() => setAdding(null)}>Add an event</button></p>}
          {adding !== false && <div style={{ marginTop: 14 }}><AddEvent key={adding?.id ?? 'new'} edit={adding} onDone={() => { setAdding(false); void reload() }} /></div>}
        </div>
      </Bay>
      <Bay>
        <div className="paper">
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 0 4px', fontSize: 16, cursor: 'pointer' }}>
            <button type="button" className={`cbx2${music ? ' on' : ''}`} role="checkbox" aria-checked={music} aria-label="Show music" onClick={e => { e.preventDefault(); click('switch'); setMusic(!music) }}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M4 13 l5 5 L21 4" fill="none" stroke="#1d6b4a" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <span>Show music</span>
          </label>
          {note && <p role="status" style={{ margin: '4px 0', fontSize: 14, fontWeight: 600, color: '#0b5236' }}>{note}</p>}
          {err && <p role="alert" style={{ margin: '4px 0', fontSize: 14, fontWeight: 700, color: '#8a1d14' }}>{err}</p>}
          {items === null && <p>Loading…</p>}
          {days.map(d => {
            const ev = eventsOf(evs, d).filter(e => e.endAt > now)
            const prog = list.filter(it => (music || it.source !== 'auto') && it.startAt < d + DAY && it.endAt > d && it.endAt > now).sort((p, q) => p.startAt - q.startAt)
            if (!prog.length && !ev.length && d !== today) return null
            return (
              <div key={d} style={{ marginTop: 14 }}>
                <h2 style={{ margin: '0 0 4px', fontSize: 18, color: '#0b5236' }}>{d === today ? 'Today' : new Date(d).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
                {prog.length === 0 && ev.length === 0 && <p style={{ margin: 0, fontSize: 15, color: '#45403a' }}>Nothing planned.</p>}
                {ev.map(e => (
                  <div key={e.id}>
                    <div className="ur click" style={{ gridTemplateColumns: '72px 1fr', alignItems: 'center' }}>
                      <b style={{ color: '#0b5236' }}>{clock(Math.max(e.startAt, d))}</b>
                      <span role="button" tabIndex={0} onClick={() => setOpen(open === e.id ? null : e.id)} onKeyDown={k => { if (k.key === 'Enter' || k.key === ' ') setOpen(e.id) }}>{e.title}{e.place ? <span style={{ color: '#45403a' }}> · {e.place}</span> : null}</span>
                    </div>
                    {open === e.id && <div style={{ padding: '6px 0 10px' }}><Details e={e} canEdit={isDirector && e.source === 'club'} onEdit={() => { setAdding(e); window.scrollTo({ top: 0, behavior: 'smooth' }) }} onGone={() => { setOpen(null); void reload() }} /></div>}
                  </div>
                ))}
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
      {/* Portrait tablets and phones keep the room's wall calendar and the featured records (Ryan, Dec 14) */}
      <Bay><WallCalendar items={items} flow /></Bay>
      <Bay label="Featured shows">
        <div className="sleeves">
          {featuredItems(shows, 6).map((f, k) => (
            <Link key={f.key} href={f.show ? `/shows/${f.show.slug}` : '/profile'} className="lean2" style={{ transform: `perspective(900px) rotateX(${[6, 4, 7, 5, 4, 6][k % 6]}deg)` }}
                  aria-label={f.show ? f.show.name : 'Your show here: how to host a show'} aria-hidden={f.blank ? true : undefined} tabIndex={f.blank ? -1 : undefined}>
              <span className="cover" style={{ background: f.bg }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {f.show?.artworkURL && <img src={f.show.artworkURL} alt="" />}
                {!f.show && !f.blank && <span className="wlabel"><span className="hand">Your show here</span><span className="hole" /><span className="hand2">Ask about hosting</span></span>}
                {f.show && <span className="nm">{f.show.name}</span>}
              </span>
            </Link>
          ))}
        </div>
      </Bay>
    </ColumnShell>
  )
}
