'use client'

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet, apiGetPublic } from '@/lib/auth'
import { useNowPlaying } from '@/lib/nowplaying'
import GuestPicker from '@/components/GuestPicker'
import PolicyBox from '@/components/PolicyBox'
import { guestsProblem, toPayload, type GuestChip } from '@/lib/guestPicker'
import { blockState, blocksOfDay, cancelInfo, days as buildDays, holdState, lengthChips, longestFrom, pickLength, quietWarning, timeLabel, touchesQuiet, type Range } from '@/lib/studioGrid'
import { badgeLine, badgeRows, bannedNotice, fmtWhen, INFO, needsTraining, signInPrompt, standingView, viewerOf, type Standing } from '@/lib/membersPage'
import { GUIDES, TOOLS } from '@/lib/memberResources'
import { nyParts, nyToMs } from '@/lib/slotAuto'
import { avatarHex } from '@/lib/profile'
import { getShows } from '@/lib/firestore'
import { useRoomWide } from '@/lib/useRoomWide'
import RoomShell, { useRoom, type RoomShow } from './RoomShell'
import { roomShows } from './roomShows'
import Sleeves, { featuredItems } from './Sleeves'
import { click } from './sound'

interface MeTraining { studioExpiresAt?: number | null; radioExpiresAt?: number | null; studioExpired?: boolean; radioExpired?: boolean }
interface MineShow { title: string; startAt: number; status: string }
interface GridRules { openHour: number; closeHour: number; stepMinutes: number; minMinutes: number; maxMinutes: number; maxHolds: number; lookAheadDays: number; cancelHours: number; capacity: number }
interface Grid { from: number; to: number; ranges: Range[]; quietRanges: Range[]; warning: string; rules: GridRules }
interface Booking { id: string; startAt: number; endAt: number; durationMin: number; status: string; guests: { name: string }[]; justMe: boolean; quiet: boolean }
interface Mine { upcoming: Booking[]; past: Booking[]; held: number; maxHolds: number }
interface Booked { id: string; startAt: number; endAt: number; durationMin: number; quiet: boolean; warning: string }
interface Ev { id: string; title: string; startAt: number; endAt: number; place: string; details: string }

/** Members in the listening room: the studio's control panel (the booth computer's look) in the middle of the wall unit. Only on wide windows. */
export default function RoomMembers() {
  const wide = useRoomWide()
  const [shows, setShows] = useState<RoomShow[]>([])
  useEffect(() => { if (wide) getShows().then(d => setShows(roomShows(d))) }, [wide])
  if (!wide) return null
  return (
    <RoomShell page="members" shows={shows}>
      <Panel />
      <Sleeves items={featuredItems(shows, 3)} firstRow={1} />
    </RoomShell>
  )
}

function Panel() {
  const { L } = useRoom()
  const { user, userDoc, loading, isBabson, isGuest, isDirector, isArts, studioTrained, radioTrained } = useAuth()
  const viewer = viewerOf({ signedIn: !!user, isGuest, isBabson })
  const student = viewer === 'student'
  const np = useNowPlaying()
  const [now, setNow] = useState(0)
  useEffect(() => { const t = () => setNow(Date.now()); t(); const i = setInterval(t, 30_000); return () => clearInterval(i) }, [])
  const [standing, setStanding] = useState<Standing | null>(null)
  const [training, setTraining] = useState<MeTraining | null>(null)
  const [shows, setShows] = useState<MineShow[]>([])
  const [mine, setMine] = useState<Mine | null>(null)
  const [events, setEvents] = useState<Ev[] | null>(null)
  useEffect(() => {
    if (!student) return
    apiGet<Standing>('/api/me/standing').then(setStanding).catch(() => {})
    apiGet<{ training?: MeTraining }>('/api/me').then(m => setTraining(m.training ?? null)).catch(() => {})
    apiGet<{ requests: MineShow[] }>('/api/slots/mine').then(r => setShows(r.requests)).catch(() => {})
  }, [student])
  useEffect(() => { apiGetPublic<{ events: Ev[] }>('/api/events/club').then(r => setEvents(r.events)).catch(() => setEvents([])) }, [])

  const x = L.cx0 + 30, w = L.cw - 60
  const badges = badgeRows(training, { studio: studioTrained, radio: radioTrained })
  const untrained = !isDirector && needsTraining(badges)
  const sv = standing ? standingView(standing) : null
  const next = shows.filter(s => s.startAt > now && (s.status === 'approved' || s.status === 'pending')).sort((a, b) => a.startAt - b.startAt)[0]
  const name = [userDoc?.firstName, userDoc?.lastName].filter(Boolean).join(' ') || userDoc?.displayName || user?.displayName || user?.email || ''
  const initials = name.split(/\s+/).map((p: string) => p[0] ?? '').join('').slice(0, 2).toUpperCase() || 'BR'
  const role = isDirector ? 'E-board' : isArts ? 'BabsonARTS' : 'Member'
  const onAir = !!(np?.isLive || np?.isShow || np?.onAirManual)
  const clock = now ? new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''
  const prompt = signInPrompt(viewer)

  return (
    <>
      <span className="piclight alu" style={{ left: x, top: 114, width: w }} />
      <div className="es2" style={{ left: x, top: 140, width: w, height: 1190, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, height: 56, flex: 'none' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/beaver.png" alt="" style={{ width: 42, height: 42 }} />
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>Babson Radio studio</h1>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 12, alignItems: 'center' }}>
            <span className="lcd2" style={{ padding: '6px 12px', fontSize: 22 }}>Studio · {clock}</span>
            <span className={`led${onAir ? ' on' : ''}`} style={{ width: 12, height: 12 }} /><span className="lab">On air</span>
          </div>
        </div>

        {loading ? <div style={{ flex: 1 }} /> : !student ? (
          <div className="inset" style={{ marginTop: 14 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 700 }}>Studio pass</h2>
            <div className="lcd2">{prompt}</div>
            {viewer === 'signed-out' && <div style={{ marginTop: 12 }}><Link href="/auth" className="ekey go">Sign in</Link></div>}
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, marginTop: 14, flex: 'none' }}>
              <div className="inset">
                <h2 style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 700 }}>Studio pass</h2>
                <div className="lcd2" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                  <span className="big" style={{ color: avatarHex(typeof userDoc?.avatarColor === 'string' ? userDoc.avatarColor : undefined) }}>{initials}</span>
                  <span>{name}<br /><span className="dim">{role}</span><br />
                    {isDirector ? 'Training not needed' : badges[0]?.expired ? 'Training ended' : untrained ? 'Not trained yet' : badgeLine(badges[0]).replace('Training: ', 'Trained, ')}
                    {' · '}{sv ? sv.headline : 'Checking standing'}</span>
                </div>
                {sv && sv.tone !== 'good' && <p className="sub" style={{ margin: '8px 0 0' }}>{sv.detail}</p>}
                {untrained
                  ? <div style={{ marginTop: 10 }}><Link href="/training" className="ekey go">{badges.some(b => b.expired) ? 'Retake the training' : 'Take the training'}</Link></div>
                  : <p className="sub" style={{ margin: '10px 0 0' }}>One training covers the studio, the radio and going live.</p>}
              </div>
              <div className="inset">
                <h2 style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 700 }}>Host a show</h2>
                {bannedNotice(standing)
                  ? <p className="note">{bannedNotice(standing)}</p>
                  : <>
                      <div className="lcd2">Your next show <span className="dim">{next ? `${next.title}, ${fmtWhen(next.startAt)}${next.status === 'pending' ? ' (pending)' : ''}` : 'none yet'}</span><br />
                        Studio booked <span className="dim">{mine ? `${mine.held} of ${mine.maxHolds}` : '…'}</span></div>
                      <div style={{ display: 'flex', gap: 10, marginTop: 12 }}><Link href="/slots" className="ekey go">Host a show</Link><Link href="/slots#mine" className="ekey">My shows</Link></div>
                    </>}
              </div>
            </div>
            <Studio standing={standing} mine={mine} onMine={setMine} now={now} />
          </>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 18, marginTop: 18, flex: 1, minHeight: 0 }}>
          <div className="raised scroll">
            <h2 style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 700 }}>Studio rules</h2>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 15, fontWeight: 600, lineHeight: 1.45 }}>
              {INFO.rules.map(r => <li key={r}>{r}</li>)}
              <li>{INFO.cleanHours}</li>
              <li>{INFO.quietHours}</li>
            </ul>
            <p className="sub" style={{ margin: '8px 0 0' }}>{INFO.contactNote} <Link href="/support">Support</Link></p>
          </div>
          <div className="raised scroll">
            <h2 style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 700 }}>Resources</h2>
            {TOOLS.map(t => {
              const locked = t.trained && !(studioTrained || radioTrained)
              return (
                <div key={t.href} style={{ display: 'grid', gridTemplateColumns: '196px 1fr', gap: 10, alignItems: 'center', marginBottom: 7 }}>
                  {locked
                    ? <span className="ekey" style={{ height: 36, fontSize: 15, padding: '0 10px', display: 'grid', placeItems: 'center', opacity: 0.8, cursor: 'default' }} title="Opens once you finish the training">{t.title}</span>
                    : <Link href={t.href} className="ekey" style={{ height: 36, fontSize: 15, padding: '0 10px' }}>{t.title}</Link>}
                  <span className="sub" style={{ fontSize: 13 }}>{t.summary}{locked ? ' Opens once you finish the training.' : ''}</span>
                </div>
              )
            })}
            {GUIDES.map(g => (
              <div key={g.slug} style={{ display: 'grid', gridTemplateColumns: '196px 1fr', gap: 10, alignItems: 'center', marginBottom: 7 }}>
                <Link href={`/members/guides/${g.slug}`} className="ekey" style={{ height: 36, fontSize: 15, padding: '0 10px' }}>{g.title}</Link>
                <span className="sub" style={{ fontSize: 13 }}>{g.summary}</span>
              </div>
            ))}
            <h2 style={{ margin: '14px 0 8px', fontSize: 18, fontWeight: 700 }}>Studio events</h2>
            {events === null ? <p className="sub">Loading…</p> : events.length === 0 ? <p className="sub">No club events are planned yet. Check back soon.</p> : (
              <ul className="plain">{events.map(e => (
                <li key={e.id} className="row" style={{ display: 'block' }}>
                  <b>{e.title}</b><br /><span className="sub">{fmtWhen(e.startAt)}{e.place ? ` · ${e.place}` : ''}</span>
                  {e.details && <p className="sub" style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap' }}>{e.details}</p>}
                </li>
              ))}</ul>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

/** Book the studio: a week of pads, one per hour. Green is yours, red is booked, striped is quiet hours, dark is free. */
function Studio({ standing, mine, onMine, now }: { standing: Standing | null; mine: Mine | null; onMine: (m: Mine) => void; now: number }) {
  const { studioTrained } = useAuth()
  const banned = bannedNotice(standing)
  const [week, setWeek] = useState(0)
  const [grids, setGrids] = useState<Record<number, Grid>>({})
  const [pick, setPick] = useState<number | null>(null)
  const [len, setLen] = useState(60)
  const [chips, setChips] = useState<GuestChip[]>([])
  const [justMe, setJustMe] = useState(false)
  const [policy, setPolicy] = useState(false)
  const [done, setDone] = useState<Booked | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [askCancel, setAskCancel] = useState('')
  const base = now || 0
  const weekDays = useMemo(() => (base ? buildDays(base, 7 * (week + 1)).slice(week * 7) : []), [base, week])

  const loadGrid = useCallback(async (wk: number, force = false) => {
    if (!base) return
    const wd = buildDays(base, 7 * (wk + 1)).slice(wk * 7)
    if (!force && grids[wk]) return
    try {
      const g = await apiGet<Grid>(`/api/studio/open?from=${Math.max(base, wd[0].startMs)}&to=${wd[6].startMs + 86_400_000}`)
      setGrids(prev => ({ ...prev, [wk]: g }))
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not load the studio times.') }
  }, [base, grids])
  const loadMine = useCallback(async () => {
    try { onMine(await apiGet<Mine>('/api/studio/mine')) } catch (e) { setErr(e instanceof Error ? e.message : 'Could not load your bookings.') }
  }, [onMine])
  useEffect(() => { if (studioTrained) queueMicrotask(() => { void loadMine() }) }, [studioTrained, loadMine])
  useEffect(() => { if (studioTrained && !banned && base) queueMicrotask(() => { void loadGrid(week) }) }, [studioTrained, banned, week, loadGrid, base])

  const grid = grids[week], rules = grid?.rules
  const hold = holdState(mine?.held ?? 0, rules?.maxHolds ?? mine?.maxHolds ?? 2)
  const hours = rules ? Array.from({ length: Math.max(0, rules.closeHour - rules.openHour) }, (_, i) => rules.openHour + i) : []
  const mineRanges: Range[] = (mine?.upcoming ?? []).map(b => ({ startAt: b.startAt, endAt: b.endAt }))

  const pickDay = pick ? weekDays.find(d => pick >= d.startMs && pick < d.startMs + 86_400_000) : null
  const closeMs = useMemo(() => {
    if (!rules || !pickDay) return 0
    const p = nyParts(pickDay.startMs + 3_600_000)
    return nyToMs(p.y, p.m, p.d, rules.closeHour, 0)
  }, [rules, pickDay])
  const longest = grid && rules && pick ? longestFrom(pick, { ranges: grid.ranges, closeMs, maxMinutes: rules.maxMinutes }) : 0
  const lens = rules ? lengthChips(longest, rules.minMinutes, rules.maxMinutes) : []
  const length = pickLength(len, lens)
  const warn = grid && pick && length ? quietWarning(grid.quietRanges, pick, pick + length * 60_000) : ''

  async function book(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    const p = guestsProblem(chips, justMe)
    if (p) { setErr(p); return }
    if (!policy) { setErr('Tick the box to agree to the policy.'); return }
    if (!pick || !length) return
    setBusy(true)
    try {
      const r = await api<Booked>('/api/studio/book', { startAt: pick, durationMin: length, guests: toPayload(chips), justMe, policyAck: true })
      click('clunk'); setDone(r); setPick(null); setChips([]); setJustMe(false); setPolicy(false)
      await Promise.all([loadGrid(week, true), loadMine()])
    } catch (error) { setErr(error instanceof Error ? error.message : 'Could not book the studio.') }
    setBusy(false)
  }
  async function cancel(id: string) {
    setErr(''); setBusy(true)
    try { await api('/api/studio/cancel', { id }); setAskCancel(''); await Promise.all([loadGrid(week, true), loadMine()]) }
    catch (error) { setErr(error instanceof Error ? error.message : 'Could not cancel.') }
    setBusy(false)
  }

  const head = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Book the studio</h2>
      <span className="sub">Walk in when it is free. Book to hold it, up to {rules?.maxHolds ?? mine?.maxHolds ?? 2} at a time.</span>
      {studioTrained && !banned && weekDays.length > 0 && (
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="ekey" style={{ height: 36 }} disabled={week === 0} onClick={() => { click('tick'); setWeek(w => w - 1); setPick(null) }}>‹ Last week</button>
          <span className="lcd2" style={{ padding: '4px 10px', fontSize: 22 }}>{weekDays[0].short} – {weekDays[6].short}</span>
          <button type="button" className="ekey" style={{ height: 36 }} disabled={week >= Math.ceil((rules?.lookAheadDays ?? 30) / 7) - 1} onClick={() => { click('tick'); setWeek(w => w + 1); setPick(null) }}>Next week ›</button>
        </div>
      )}
    </div>
  )

  if (!studioTrained) return (
    <div className="inset" style={{ marginTop: 18, flex: 'none' }}>{head}
      <p className="note">Booking the studio needs the training. It takes one session: a short video, a quiz and the agreement.</p>
      <Link href="/training" className="ekey go">Get trained</Link>
    </div>
  )
  if (banned) return <div className="inset" style={{ marginTop: 18, flex: 'none' }}>{head}<p className="note">{banned}</p></div>

  return (
    <div className="inset" style={{ marginTop: 18, flex: 'none' }}>
      {head}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 18 }}>
        <div>
          {!grid ? <p className="sub">Loading the studio times…</p> : (
            <div style={{ display: 'grid', gridTemplateColumns: '64px repeat(7, 1fr)', gap: 5, alignItems: 'center' }}>
              <span />
              {weekDays.map(d => <span key={d.key} className="lab" style={{ textAlign: 'center' }}>{d.short}</span>)}
              {hours.map((h, hi) => (
                <Row key={h} label={weekDays[0] ? timeLabel(blocksOfDay(weekDays[0].startMs, rules!.openHour, rules!.closeHour)[hi * 2] ?? 0).replace(':00', '') : ''}>
                  {weekDays.map(d => {
                    const blocks = blocksOfDay(d.startMs, rules!.openHour, rules!.closeHour)
                    const a = blocks[hi * 2], b = blocks[hi * 2 + 1] ?? a + 30 * 60_000
                    if (a === undefined) return <span key={d.key} />
                    const s1 = blockState(a, { ranges: grid.ranges, now: base, lookAheadDays: rules!.lookAheadDays })
                    const s2 = blockState(b, { ranges: grid.ranges, now: base, lookAheadDays: rules!.lookAheadDays })
                    const isMine = touchesQuiet(mineRanges, a, b + 30 * 60_000)
                    const start = s1 === 'free' ? a : s2 === 'free' ? b : null
                    const past = s2 === 'past', far = s1 === 'far'
                    const booked = !isMine && start === null && !past && !far
                    const quiet = touchesQuiet(grid.quietRanges, a, b + 30 * 60_000)
                    const sel = pick !== null && (pick === a || pick === b)
                    const cls = 'pad' + (sel ? ' sel' : isMine ? ' mine' : past ? ' past' : far ? ' closed' : booked ? ' booked' : quiet ? ' quiet' : '')
                    const what = isMine ? 'yours' : past ? 'past' : far ? 'not open yet' : booked ? 'booked' : quiet ? 'free, quiet hours' : 'free'
                    return (
                      <button key={d.key} type="button" className={cls} aria-label={`${d.label} ${timeLabel(a)}: ${what}`}
                              disabled={start === null || hold.full} onClick={() => { if (start === null) return; click('tick'); setPick(start); setDone(null); setErr('') }} />
                    )
                  })}
                </Row>
              ))}
            </div>
          )}
          <div className="sub" style={{ display: 'flex', gap: 18, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <span><span className="pad mine" style={{ display: 'inline-block', width: 26, height: 14, verticalAlign: 'middle' }} /> Yours</span>
            <span><span className="pad booked" style={{ display: 'inline-block', width: 26, height: 14, verticalAlign: 'middle' }} /> Booked</span>
            <span><span className="pad quiet" style={{ display: 'inline-block', width: 26, height: 14, verticalAlign: 'middle' }} /> Quiet hours: no loud DJ sets</span>
            <span>Dark: free, click to book</span>
          </div>
        </div>

        <div className="form scroll" style={{ maxHeight: 470 }}>
          {err && <p className="err" role="alert" style={{ margin: '0 0 8px' }}>{err}</p>}
          {done && (
            <div role="status" style={{ marginBottom: 12 }}>
              <p className="note" style={{ margin: 0 }}>Booked: {fmtWhen(done.startAt)} to {timeLabel(done.endAt)}.</p>
              {done.warning && <p className="sub" style={{ margin: '4px 0 0' }}>{done.warning}</p>}
              <Link href={`/slots?start=${done.startAt}&len=${Math.min(done.durationMin, 90)}&type=live`} className="sub">Schedule this to air</Link>
            </div>
          )}
          {pick ? (
            <form onSubmit={book} style={{ display: 'grid', gap: 10 }}>
              <div className="lcd2" style={{ fontSize: 22 }}>{fmtWhen(pick)}{length ? ` to ${timeLabel(pick + length * 60_000)}` : ''}</div>
              <div role="group" aria-label="Length" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {lens.map(m => <button key={m} type="button" className={`chip${length === m ? ' on' : ''}`} aria-pressed={length === m} onClick={() => { click('tick'); setLen(m) }}>{m} min</button>)}
              </div>
              {warn && <p className="sub" style={{ margin: 0 }}>{warn}</p>}
              <GuestPicker chips={chips} onChips={setChips} justMe={justMe} onJustMe={setJustMe} capacity={rules?.capacity ?? 12} />
              <PolicyBox checked={policy} onChange={setPolicy} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="ekey go" disabled={busy}>{busy ? 'Booking…' : 'Book the studio'}</button>
                <button type="button" className="ekey" onClick={() => setPick(null)}>Cancel</button>
              </div>
            </form>
          ) : (
            <>
              <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>My bookings</h3>
              <p className="sub" style={{ margin: '0 0 6px' }}>{hold.line}</p>
              {mine && mine.upcoming.length === 0 && <p className="sub">Nothing booked. Walk in anytime the studio is free.</p>}
              <ul className="plain">
                {mine?.upcoming.map(b => {
                  const c = cancelInfo(b.startAt, base, rules?.cancelHours ?? 2)
                  return (
                    <li key={b.id} className="row" style={{ display: 'block' }}>
                      <b>{fmtWhen(b.startAt)} to {timeLabel(b.endAt)}</b><br />
                      <span className="sub">{b.justMe ? 'Just you' : `${b.guests.length} ${b.guests.length === 1 ? 'guest' : 'guests'}`}{b.quiet ? ' · quiet hours' : ''}</span>
                      {c.canCancel && (askCancel === b.id
                        ? <div style={{ marginTop: 6 }}><p className="sub" style={{ margin: '0 0 6px' }}>{c.line}</p>
                            <div style={{ display: 'flex', gap: 8 }}><button type="button" className="ekey go" style={{ height: 34 }} disabled={busy} onClick={() => cancel(b.id)}>Cancel booking</button><button type="button" className="ekey" style={{ height: 34 }} onClick={() => setAskCancel('')}>Keep it</button></div></div>
                        : <div style={{ marginTop: 6 }}><button type="button" className="ekey" style={{ height: 34 }} onClick={() => setAskCancel(b.id)}>Cancel</button></div>)}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <><span className="lab" style={{ textAlign: 'right', paddingRight: 6 } as CSSProperties}>{label}</span>{children}</>
}

