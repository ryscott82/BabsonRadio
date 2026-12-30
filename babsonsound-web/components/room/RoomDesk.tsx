'use client'

import './room.css'
import './desk.css'
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { useNowPlaying } from '@/lib/nowplaying'
import GuestPicker from '@/components/GuestPicker'
import { guestsProblem, toPayload, untrained as untrainedGuests, type GuestChip } from '@/lib/guestPicker'
import { blockState, blocksOfDay, cancelInfo, days as buildDays, holdState, longestFrom, quietWarning, timeLabel, touchesQuiet, type Range } from '@/lib/studioGrid'
import { badgeRows, bannedNotice, fmtWhen, needsTraining, signInPrompt, standingView, viewerOf, type Standing } from '@/lib/membersPage'
import { BOOKING_KIND_LABEL, GUESTS_ACK_TEXT, bookingKind, type BookingKind } from '@/lib/studioBookCore'
import { GUIDES, TOOLS } from '@/lib/memberResources'
import { nyParts, nyToMs } from '@/lib/slotAuto'
import { avatarHex } from '@/lib/profile'
import { useRoomWide } from '@/lib/useRoomWide'
import { flipTheme } from '@/components/ThemeToggle'
import { FooterPlate, RoomHeader, Stage, useEvening } from './RoomShell'
import ColumnShell, { Bay } from './ColumnShell'
import { click } from './sound'
import RecordedShows from './RecordedShows'
import ProfileSettings from '@/components/ProfileSettings'
import HostShow from '@/components/HostShow'
import AddSongs from './AddSongs'
import ScheduleEvent from './ScheduleEvent'
import { DESK_TAB_EVENT } from '@/lib/deskTab'

interface MeTraining { studioExpiresAt?: number | null; radioExpiresAt?: number | null; studioExpired?: boolean; radioExpired?: boolean }
interface MineShow { title: string; startAt: number; status: string }
interface GridRules { openHour: number; closeHour: number; stepMinutes: number; minMinutes: number; maxMinutes: number; maxHolds: number; lookAheadDays: number; cancelHours: number; capacity: number }
interface Grid { from: number; to: number; ranges: Range[]; quietRanges: Range[]; warning: string; rules: GridRules }
interface Booking { id: string; startAt: number; endAt: number; durationMin: number; status: string; guests: { name: string }[]; justMe: boolean; quiet: boolean; kind?: string }
interface Mine { upcoming: Booking[]; past: Booking[]; held: number; maxHolds: number }
interface Booked { id: string; startAt: number; endAt: number; durationMin: number; quiet: boolean; warning: string; kind?: string }

const BEAVER = '/beaver.png'
const STEP = 30 * 60_000
const DAMAGE_ITEMS = ['Microphone', 'Headphones', 'Mixer or controller', 'Turntable', 'Speakers', 'Computer or screen', 'Cables', 'Furniture or room', 'Something else']

// the desk room: 1600 wide, the monitor in the middle of the wall, the desk under it
// One screen: 900 tall, zoomed to fit the window. The wall, desk and floor run past both sides so a wide window never shows an edge.
const H = 900, DESK_Y = 700, BLEED = 600
const M = { x: 380, y: 92, w: 840, h: 588 }
const G = {
  wallH: DESK_Y - 72, neckY: M.y + M.h - 4, neckH: DESK_Y + 20 - M.y - M.h, footY: DESK_Y + 8, edgeY: DESK_Y + 44, pedY: DESK_Y + 74, pedH: H - 60 - DESK_Y - 74,
  plateY: DESK_Y + 82, kbY: DESK_Y + 6, mouseY: DESK_Y + 10, frameY: DESK_Y - 120, lampY: DESK_Y - 186, potY: DESK_Y - 56, plantY: DESK_Y - 92,
}

/** What the desk needs about the person at it. */
function useMember() {
  const auth = useAuth()
  const { user, userDoc, isBabson, isGuest, isDirector, isArts, studioTrained, radioTrained } = auth
  const viewer = viewerOf({ signedIn: !!user, isGuest, isBabson })
  const student = viewer === 'student'
  const [now, setNow] = useState(0)
  useEffect(() => { const t = () => setNow(Date.now()); t(); const i = setInterval(t, 30_000); return () => clearInterval(i) }, [])
  const [standing, setStanding] = useState<Standing | null>(null)
  const [training, setTraining] = useState<MeTraining | null>(null)
  const [shows, setShows] = useState<MineShow[]>([])
  const [mine, setMine] = useState<Mine | null>(null)
  useEffect(() => {
    if (!student) return
    apiGet<Standing>('/api/me/standing').then(setStanding).catch(() => {})
    apiGet<{ training?: MeTraining }>('/api/me').then(m => setTraining(m.training ?? null)).catch(() => {})
    apiGet<{ requests: MineShow[] }>('/api/slots/mine').then(r => setShows(r.requests)).catch(() => {})
  }, [student])
  const loadMine = useCallback(async () => {
    try { setMine(await apiGet<Mine>('/api/studio/mine')) } catch { /* the screen says when the times do not load */ }
  }, [])
  useEffect(() => { if (student && studioTrained) queueMicrotask(() => { void loadMine() }) }, [student, studioTrained, loadMine])

  const badges = badgeRows(training, { studio: studioTrained, radio: radioTrained })
  const name = [userDoc?.firstName, userDoc?.lastName].filter(Boolean).join(' ') || userDoc?.displayName || user?.displayName || user?.email || ''
  return {
    ...auth, viewer, student, now, standing, shows, mine, loadMine, badges,
    untrained: !isDirector && needsTraining(badges),
    sv: standing ? standingView(standing) : null,
    banned: bannedNotice(standing),
    next: shows.filter(s => s.startAt > now && (s.status === 'approved' || s.status === 'pending')).sort((a, b) => a.startAt - b.startAt)[0],
    name,
    initials: name.split(/\s+/).map((p: string) => p[0] ?? '').join('').slice(0, 2).toUpperCase() || 'BR',
    role: isDirector ? 'E-board' : isArts ? 'BabsonARTS' : 'Member',
    color: avatarHex(typeof userDoc?.avatarColor === 'string' ? userDoc.avatarColor : undefined),
  }
}
type Member = ReturnType<typeof useMember>

/** Members: a walnut desk with the studio computer on it (the booth computer's look). The scheduler is on the screen; the pass, rules and the damage report are pinned to the wall. */
export default function RoomDesk() {
  const wide = useRoomWide()
  const m = useMember()
  return (
    <div className="room-page">
      {wide ? <DeskRoom m={m} /> : <DeskColumn m={m} />}
    </div>
  )
}

function DeskRoom({ m }: { m: Member }) {
  const dark = useEvening()
  const label = dark ? 'Turn the lights up' : 'Dim the lights'
  const wide = { left: -BLEED, right: -BLEED }
  return (
    <Stage fit={H}>
      <div className={`room dk${dark ? ' k-night' : ''}`} style={{ width: 1600, height: H }}>
        <div className="cornice" style={{ ...wide, padding: 0 }} aria-hidden="true" />
        <div className="k-wall" style={{ ...wide, height: G.wallH }} />

        {/* on the wall, left: the studio pass on its lanyard, resources */}
        <span className="nail" style={{ left: 150, top: 92 }} />
        <span className="k-lanyard" style={{ left: 150, top: 96, height: 46, transform: 'rotate(-22deg)', transformOrigin: '50% 0' }} />
        <span className="k-lanyard" style={{ left: 152, top: 96, height: 46, transform: 'rotate(18deg)', transformOrigin: '50% 0' }} />
        <div className="k-pass k-pass-wide" style={{ left: 40, top: 132, transform: 'rotate(-2.5deg)' }}><Pass m={m} /></div>

        {/* on the wall, right: the studio rules and the damage report */}
        <div className="k-sheet2 k-rules" style={{ left: 1296, top: 96, width: 280, transform: 'rotate(0.8deg)' }}>
          <span className="tack" style={{ left: 132, top: 6 }} />
          <Rules />
        </div>
        <div className="clipb" style={{ left: 1300, top: 398, width: 272 }}>
          <span className="nail" style={{ left: '50%', top: -14, marginLeft: -4 }} />
          <span className="clipm clipm2" />
          <div className="sheet k-dmg"><Damage m={m} /></div>
        </div>

        {/* the monitor */}
        <div className="k-neck" style={{ left: 755, top: G.neckY, height: G.neckH }} />
        <div className="k-foot" style={{ left: 690, top: G.footY, width: 220 }} />
        <div className="k-mon" style={{ left: M.x, top: M.y, width: M.w, height: M.h }}>
          <div className="k-scr"><Screen m={m} /></div>
          <span className="k-logo">Babson Sound</span><span className="k-led" />
        </div>

        {/* the desk */}
        <div className="k-dtop" style={{ ...wide, top: DESK_Y, height: 44 }} />
        <div className="k-dedge" style={{ ...wide, top: G.edgeY, height: 30 }} />
        <div className="k-modesty" style={{ left: 330, right: 330, top: G.pedY, height: G.pedH }} />
        <div className="k-ped" style={{ left: 30, width: 300, top: G.pedY, height: G.pedH }}><div className="k-drw" /></div>
        <div className="k-ped" style={{ right: 30, width: 300, top: G.pedY, height: G.pedH }}><div className="k-drw" /></div>
        <div className="k-floor" style={{ ...wide, height: 60 }} />
        <FooterPlate x={800} y={G.plateY} />

        {/* on the desk: keyboard, mouse, the beaver frame, the lamp (the light switch), a plant */}
        <div style={{ position: 'absolute', left: 610, top: G.kbY, width: 380, height: 26, borderRadius: 6, background: 'linear-gradient(#d9dbde,#9a9da1)', boxShadow: '0 4px 6px rgba(0,0,0,.4)', clipPath: 'polygon(14px 0, calc(100% - 14px) 0, 100% 100%, 0 100%)' }} />
        <div style={{ position: 'absolute', left: 1030, top: G.mouseY, width: 60, height: 22, borderRadius: '50%', background: 'linear-gradient(#e9ebee,#9a9da1)', boxShadow: '0 4px 6px rgba(0,0,0,.4)' }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="frame wh" style={{ left: 1150, top: G.frameY, width: 96, height: 124, transform: 'rotate(-3deg)' }}><div className="mat"><img src={BEAVER} alt="The Babson Radio beaver" /></div></div>
        <button type="button" className="k-lamp4" aria-label={label} title={label} onClick={() => { click('switch'); flipTheme() }} style={{ left: 262, top: G.lampY }}>
          <span className="k-base" /><span className="k-arm1" /><span className="k-arm2" /><span className="k-joint" style={{ left: 35, top: 85 }} /><span className="k-joint" style={{ left: 105, top: 25 }} /><span className="k-beam" /><span className="k-head"><i /></span>
        </button>
        <div className="pot pot-blue" style={{ left: 92, top: G.potY, width: 80, height: 60, borderRadius: '4px 4px 36% 36% / 4px 4px 26% 26%' }}><span className="rim" /></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/room/pothos-small.webp" alt="" style={{ position: 'absolute', left: 50, top: G.plantY, width: 165, pointerEvents: 'none' }} />

        {/* light: day comes in from the window at the upper left; in the evening it is the desk lamp and the screen */}
        <div className="k-light k-day" style={wide} />
        <div className="k-light k-eve" style={wide} />
        <div className="k-glow" style={{ left: M.x - 120, top: M.y - 60, width: M.w + 240, height: M.h + 160, background: 'radial-gradient(ellipse, rgba(120,240,170,.18), rgba(120,240,170,0) 70%)' }} />

        <RoomHeader />
        <div className="k-rail" style={{ ...wide, top: 72 }} />
      </div>
    </Stage>
  )
}

/** Phones and tablets: the screen first, then what is pinned to the wall. */
function DeskColumn({ m }: { m: Member }) {
  const dark = useEvening()
  const n = dark ? ' k-night' : ''
  return (
    <ColumnShell>
      <Bay>
        <div className={`room dk dkcol${n}`}>
          <div className="k-mon"><div className="k-scr"><Screen m={m} compact /></div><span className="k-logo">Babson Sound</span><span className="k-led" /></div>
        </div>
      </Bay>
      <Bay>
        {/* The pass is decoration: tablets pin it above the rules (no row of its own), phones leave it out */}
        <div className={`room dk dkcol dkwall${n}`}>
          <div className="clipb"><span className="clipm clipm2" /><div className="sheet k-dmg"><Damage m={m} /></div></div>
          <div className="k-side">
            <div className="k-pass k-pass-tab"><Pass m={m} /></div>
            <div className="k-sheet2"><Rules /></div>
          </div>
        </div>
      </Bay>
    </ColumnShell>
  )
}

/** The studio pass: a printed card on the lanyard (photo square with your initials, name, role, year, a stamp and a barcode). */
function Pass({ m }: { m: Member }) {
  const year = (() => { const d = new Date(m.now || 0), y = d.getFullYear(); return d.getMonth() >= 6 ? `${y}–${String(y + 1).slice(2)}` : `${y - 1}–${String(y).slice(2)}` })()
  const band = (
    <div className="k-band">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={BEAVER} alt="" /><span>Babson Radio<br /><b>Studio pass</b></span>
    </div>
  )
  if (!m.student) return (
    <>
      <span className="k-clip" />{band}
      <div style={{ padding: '12px 12px 14px', fontSize: 14, fontWeight: 600, lineHeight: 1.35, color: '#2b2720' }}>
        {m.loading ? 'Checking…' : signInPrompt(m.viewer)}
        {m.viewer === 'signed-out' && <div style={{ marginTop: 10 }}><Link href="/auth" className="holder alu" style={{ display: 'inline-grid' }}><span>Sign in</span></Link></div>}
      </div>
    </>
  )
  const ok = m.isDirector || !m.untrained
  const stamp = m.isDirector ? 'Staff' : m.badges[0]?.expired ? 'Training ended' : m.untrained ? 'Not trained' : 'Trained'
  return (
    <>
      <span className="k-clip" />{band}
      <div className="k-id">
        <span className="k-photo" style={{ background: m.color }}>{m.initials}</span>
        <span className="k-who"><b>{m.name}</b><span>{m.role}</span><span>{m.now ? year : ''}</span>{m.sv && m.sv.tone !== 'good' && <span style={{ color: '#a3241a' }}>{m.sv.headline}</span>}</span>
      </div>
      <div className="k-foot2"><span className={`k-stamp${ok ? '' : ' no'}`}>{stamp}</span><span className="k-bars" aria-hidden="true" /></div>
      {m.untrained && <div style={{ padding: '0 12px 12px' }}><Link href="/training" className="holder alu" style={{ display: 'inline-grid' }}><span>{m.badges.some(b => b.expired) ? 'Retake the training' : 'Take the training'}</span></Link></div>}
    </>
  )
}

function Resources({ m }: { m: Member }) {
  const trained = m.studioTrained || m.radioTrained
  return (
    <>
      <h3>Resources</h3>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontWeight: 600 }}>
        {TOOLS.map(t => (
          <li key={t.href}>{t.trained && !trained
            ? <span title="Opens once you finish the training" style={{ color: '#5c574e' }}>{t.title} (after the training)</span>
            : <Link href={t.href}>{t.title}</Link>}</li>
        ))}
        {GUIDES.map(g => <li key={g.slug}><Link href={`/studio/guides/${g.slug}`}>{g.title}</Link></li>)}
        <li><Link href="/events">Events</Link></li>
      </ul>
    </>
  )
}

/** The short version for the note on the wall (the full rules are in the training and the guides). */
const DESK_RULES = [
  'Everyone in the studio must be trained.',
  'No food or drink, except water.',
  'Report damage right away.',
  'Leave it clean: desk clear, mics off.',
  'Clean hours 6 AM to 8 PM: nothing explicit.',
  'Quiet hours: weekdays 10 AM to 4:30 PM and 11 PM to 7 AM, weekends 2 AM to 8 AM.',
  'Cancel at least 12 hours ahead.',
  'Missed shows and bookings are strikes.',
]

function Rules() {
  return (
    <>
      <h3>Studio rules</h3>
      <ul style={{ fontSize: 14, fontWeight: 600, listStyle: 'disc', paddingLeft: 20, margin: 0 }}>
        {DESK_RULES.map(r => <li key={r}>{r}</li>)}
      </ul>
    </>
  )
}

/** Report damage: goes to the E-board as a report (Admin > Feedback, and a push to staff). */
function Damage({ m }: { m: Member }) {
  const [item, setItem] = useState(DAMAGE_ITEMS[0])
  const [what, setWhat] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  async function send(e: FormEvent) {
    e.preventDefault(); setMsg(null)
    if (what.trim().length < 5) { setMsg({ ok: false, text: 'Say what happened in a few words.' }); return }
    setBusy(true)
    try {
      await api('/api/feedback', { type: 'report', message: what.trim(), page: '/profile', platform: 'web', target: { kind: 'other', label: `Studio damage: ${item}` } })
      click('clunk'); setWhat(''); setMsg({ ok: true, text: 'Sent. Thank you, the E-board has it.' })
    } catch (error) { setMsg({ ok: false, text: error instanceof Error ? error.message : 'Could not send the report.' }) }
    setBusy(false)
  }
  return (
    <form onSubmit={send}>
      <h3 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 700 }}>Report damage</h3>
      {!m.user ? <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}><Link href="/auth" className="k-ink">Sign in</Link> to send a report.</p> : (
        <>
          <label>What<select value={item} onChange={e => setItem(e.target.value)}>{DAMAGE_ITEMS.map(i => <option key={i}>{i}</option>)}</select></label>
          <label>What happened<textarea rows={2} value={what} maxLength={1500} onChange={e => setWhat(e.target.value)} placeholder="Mic 2 headphones cut out." /></label>
          {msg && <p className={msg.ok ? 'k-ok2' : 'k-err'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
          <button type="submit" className="holder alu" disabled={busy} style={{ border: 0, cursor: 'pointer', marginTop: 4 }}><span>{busy ? 'Sending…' : 'Send report'}</span></button>
        </>
      )}
    </form>
  )
}

/** The screen: the booth computer's look. Title rail like the studio PC, then the week of half-hour pads and the booking form. */
function Screen({ m, compact = false }: { m: Member; compact?: boolean }) {
  const np = useNowPlaying()
  const onAir = !!(np?.isLive || np?.isShow || np?.onAirManual)
  const clock = m.now ? new Date(m.now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) : ''
  const [week, setWeek] = useState(0)
  const [tab, setTab] = useState<DeskTab>('book')
  const [mode, setMode] = useState<'' | 'host' | 'studio' | 'event'>('')
  // Old Host a show and Members addresses land here: /profile?host=1 (plus the start time it was given) opens the host flow, ?tab=recordings or ?tab=account the others.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    queueMicrotask(() => {
      if (q.get('host')) { setTab('book'); setMode('host') }
      else if (q.get('tab') === 'recordings') setTab('recorded')
      else if (q.get('tab') === 'account') setTab('account')
    })
    const go = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (t === 'account') setTab('account') }
    window.addEventListener(DESK_TAB_EVENT, go)
    return () => window.removeEventListener(DESK_TAB_EVENT, go)
  }, [])
  const base = m.now
  const weekDays = useMemo(() => (base ? buildDays(base, 7 * (week + 1)).slice(week * 7) : []), [base, week])
  const [lookAhead, setLookAhead] = useState(30)
  const lastWeek = Math.max(0, Math.ceil(lookAhead / 7) - 1)
  const picking = tab === 'book' && mode === 'studio' && m.student && m.studioTrained && !m.banned && weekDays.length > 0
  const title = tab === 'book' ? (mode === 'host' ? 'Host a show' : mode === 'studio' ? 'Book the studio' : mode === 'event' ? 'Schedule an event' : 'Bookings') : tab === 'recorded' ? 'Recordings' : 'Account settings'
  const go = (t: DeskTab) => { click('tick'); setTab(t); if (t === 'book') setMode('') }

  return (
    <div className="k-app">
      <div className="k-bar">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="k-icon" src={BEAVER} alt="" />
        <span className="k-ttl">{title}</span>
        <span className="k-seg" role="radiogroup" aria-label="Screen">
          {([['book', 'Bookings'], ['recorded', 'Recordings'], ['account', 'Account settings']] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={tab === k} aria-label={l} className={tab === k ? 'k-on' : ''} style={{ height: 36 }} onClick={() => go(k)}>{k === 'account' ? <>Account<span className="k-more"> settings</span></> : l}</button>)}
        </span>
        {!compact && <span className={`k-onair${onAir ? ' on' : ''}`}>On air</span>}
        {!compact && <span className="lcd2" style={{ padding: '2px 10px', fontSize: 20 }}>{clock}</span>}
        {picking && (
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
            <button type="button" className="ekey" style={{ height: 30, padding: '0 12px' }} aria-label="Last week" disabled={week === 0} onClick={() => { click('tick'); setWeek(w => w - 1) }}>‹</button>
            <span className="lcd2" style={{ padding: '2px 10px', fontSize: compact ? 18 : 20, whiteSpace: 'nowrap' }}>{weekDays[0].short} – {weekDays[6].short}</span>
            <button type="button" className="ekey" style={{ height: 30, padding: '0 12px' }} aria-label="Next week" disabled={week >= lastWeek} onClick={() => { click('tick'); setWeek(w => w + 1) }}>›</button>
          </span>
        )}
      </div>
      {tab === 'account' ? (
        <Themed><ProfileSettings /><div style={{ marginTop: 18 }}><Resources m={m} /></div></Themed>
      ) : m.loading ? <div className="k-body" /> : !m.student ? (
        <Message title={tab === 'recorded' ? 'Recordings' : 'Bookings'}>{signInPrompt(m.viewer)}{m.viewer === 'signed-out' && <div style={{ marginTop: 12 }}><Link href="/auth" className="ekey go" style={{ display: 'inline-grid', placeItems: 'center', textDecoration: 'none' }}>Sign in</Link></div>}</Message>
      ) : tab === 'recorded' ? <RecordedShows /> : m.banned ? (
        <Message title="Studio paused">{m.banned}</Message>
      ) : mode === '' ? (
        <Choice onPick={setMode} staff={m.isDirector} />
      ) : mode === 'host' ? (
        <Themed back={() => setMode('')}><HostShow /></Themed>
      ) : mode === 'event' ? (
        m.isDirector ? <EventFlow onBack={() => setMode('')} /> : <Message title="E-board only">Only the E-board and Admins can schedule events.</Message>
      ) : !m.studioTrained ? (
        <Message title="Get trained first">Booking needs the training: a short video, a quiz and the agreement.
          <div style={{ marginTop: 12 }}><Link href="/training" className="ekey go" style={{ display: 'inline-grid', placeItems: 'center', textDecoration: 'none' }}>Get trained</Link></div></Message>
      ) : (
        <Scheduler m={m} week={week} weekDays={weekDays} compact={compact} onLookAhead={setLookAhead} onBack={() => setMode('')} />
      )}
    </div>
  )
}

type DeskTab = 'book' | 'recorded' | 'account'

/** A scrolling page on the screen that follows the site's colors (the screen itself is light metal, so the web pages put on it get their own surface). */
function Themed({ children, back }: { children: ReactNode; back?: () => void }) {
  return (
    <div className="k-body" style={{ display: 'block', overflowY: 'auto' }}>
      {back && <button type="button" className="ekey" style={{ marginBottom: 10, height: 32, padding: '0 14px' }} onClick={() => { click('tick'); back() }}>Back</button>}
      <div style={{ background: 'var(--br-surface)', color: 'var(--br-text)', borderRadius: 10, padding: 12 }}>{children}</div>
    </div>
  )
}

/** The first thing on Bookings: host a show, or just book the studio. */
function Choice({ onPick, staff }: { onPick: (m: 'host' | 'studio' | 'event') => void; staff: boolean }) {
  return (
    <div className="k-body" style={{ gridTemplateColumns: '1fr', alignContent: 'start' }}>
      <div>
        <h3 style={{ margin: '4px 0 2px', fontSize: 26 }}>What would you like to do?</h3>
        <p className="k-sub" style={{ margin: '0 0 14px', fontSize: 16, fontWeight: 600 }}>Pick one. You choose a time next.</p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18 }}>
        <button type="button" className="k-big k-live" onClick={() => { click('clunk'); onPick('host') }}><b>Host a show</b><span>Put your show on the air. Pick a time, then tell us about it.</span></button>
        <button type="button" className="k-big" onClick={() => { click('clunk'); onPick('studio') }}><b>Book the studio</b><span>Reserve the room to practice, record or hang out.</span></button>
        {staff && <button type="button" className="k-big" onClick={() => { click('clunk'); onPick('event') }}><b>Schedule an event</b><span>E-board and Admins: add an event to the Events page.</span></button>}
      </div>
    </div>
  )
}

/** E-board and Admins: the event form, then the thank you. */
function EventFlow({ onBack }: { onBack: () => void }) {
  const [done, setDone] = useState<{ title: string; startAt: number } | null>(null)
  if (done) return <ThankYou line="The event is on the calendar." detail={`${done.title}, ${fmtWhen(done.startAt)}. It shows on the Events page and in the poster maker.`} onDone={() => { setDone(null); onBack() }} />
  return <Themed back={onBack}><ScheduleEvent onDone={(title, startAt) => setDone({ title, startAt })} /></Themed>
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="k-body" style={{ gridTemplateColumns: '1fr' }}>
      <div className="k-well" style={{ alignSelf: 'start', maxWidth: 560 }}>
        <h4>{title}</h4>
        <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.4 }}>{children}</div>
      </div>
    </div>
  )
}

function Scheduler({ m, week, weekDays, compact, onLookAhead, onBack }: { m: Member; week: number; weekDays: ReturnType<typeof buildDays>; compact: boolean; onLookAhead: (d: number) => void; onBack: () => void }) {
  const base = m.now
  const [grids, setGrids] = useState<Record<number, Grid>>({})
  const kind: BookingKind = 'studio' // hosting a show has its own flow (Bookings > Host a show)
  const [reason, setReason] = useState('')
  const [a, setA] = useState<number | null>(null)
  const [b, setB] = useState<number | null>(null) // the last half hour picked (the booking ends half an hour after it)
  const [chips, setChips] = useState<GuestChip[]>([])
  const [justMe, setJustMe] = useState(false)
  const [ack, setAck] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<Booked | null>(null)
  const [askCancel, setAskCancel] = useState('')

  const loadGrid = useCallback(async (wk: number, force = false) => {
    if (!base || !weekDays.length) return
    if (!force && grids[wk]) return
    try {
      const g = await apiGet<Grid>(`/api/studio/open?from=${Math.max(base, weekDays[0].startMs)}&to=${weekDays[6].startMs + 86_400_000}`)
      setGrids(prev => ({ ...prev, [wk]: g }))
      onLookAhead(g.rules.lookAheadDays)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not load the studio times.') }
  }, [base, weekDays, grids, onLookAhead])
  useEffect(() => { queueMicrotask(() => { void loadGrid(week) }) }, [week, loadGrid])
  useEffect(() => { queueMicrotask(() => { setA(null); setB(null) }) }, [week])

  const grid = grids[week], rules = grid?.rules
  const hold = holdState(m.mine?.held ?? 0, rules?.maxHolds ?? m.mine?.maxHolds ?? 2)
  const mineRanges: Range[] = (m.mine?.upcoming ?? []).map(x => ({ startAt: x.startAt, endAt: x.endAt }))
  const rows = rules ? (rules.closeHour - rules.openHour) * 2 : 0
  const dayOf = (ms: number) => weekDays.find(d => ms >= d.startMs && ms < d.startMs + 86_400_000)
  const closeOf = (ms: number) => {
    const d = dayOf(ms)
    if (!d || !rules) return 0
    const p = nyParts(d.startMs + 3_600_000)
    return nyToMs(p.y, p.m, p.d, rules.closeHour, 0)
  }
  const end = a !== null ? (b ?? a) + STEP : null
  const length = a !== null && end !== null ? Math.round((end - a) / 60_000) : 0
  const tooShort = !!rules && length > 0 && length < rules.minMinutes
  const warn = grid && a !== null && end !== null ? quietWarning(grid.quietRanges, a, end) : ''
  const others = untrainedGuests(chips)

  function pickPad(ms: number) {
    if (!grid || !rules) return
    click('tick'); setErr(''); setDone(null)
    // A second click later the same day sets the end, if every half hour between is free and it is not too long.
    if (a !== null && b === null && ms >= a && dayOf(ms)?.key === dayOf(a)?.key) {
      const want = Math.round((ms + STEP - a) / 60_000)
      const longest = longestFrom(a, { ranges: grid.ranges, closeMs: closeOf(a), maxMinutes: rules.maxMinutes })
      if (want <= longest) { setB(ms); return }
      if (want > rules.maxMinutes) setErr(`Bookings are up to ${rules.maxMinutes} minutes.`)
    }
    setA(ms); setB(null)
  }
  function clear() { setA(null); setB(null); setErr('') }

  async function book(e: FormEvent) {
    e.preventDefault(); setErr('')
    if (a === null || !rules) return
    if (tooShort) { setErr(`Pick at least ${rules.minMinutes} minutes: click a start, then an end.`); return }
    const p = guestsProblem(chips, justMe)
    if (p) { setErr(p); return }
    if (others.length) return // the note under the guests already says who is not trained
    if (!ack) { setErr('Tick the box to say you entered everyone coming with you.'); return }
    if (!reason.trim()) { setErr('Say what the booking is for.'); return }
    setBusy(true)
    try {
      const r = await api<Booked>('/api/studio/book', { startAt: a, durationMin: length, guests: toPayload(chips), justMe, policyAck: true, kind, reason: reason.trim() })
      click('clunk')
      setDone(r); setA(null); setB(null); setChips([]); setJustMe(false); setAck(false); setReason('')
      await Promise.all([loadGrid(week, true), m.loadMine()])
    } catch (error) { setErr(error instanceof Error ? error.message : 'Could not book the studio.') }
    setBusy(false)
  }
  async function cancel(id: string) {
    setErr(''); setBusy(true)
    try { await api('/api/studio/cancel', { id }); setAskCancel(''); await Promise.all([loadGrid(week, true), m.loadMine()]) }
    catch (error) { setErr(error instanceof Error ? error.message : 'Could not cancel.') }
    setBusy(false)
  }

  const label = (ms: number) => timeLabel(ms).replace(':00', '')
  const firstDay = weekDays[0]
  const rowStarts = firstDay && rules ? blocksOfDay(firstDay.startMs, rules.openHour, rules.closeHour) : []

  if (done) return <ThankYou line="You're approved." detail={`Studio booking, ${fmtWhen(done.startAt)} to ${timeLabel(done.endAt)}.${done.warning ? ` ${done.warning}` : ''}`} songs={done.id} onDone={() => { setDone(null); onBack() }} />
  return (
    <div className="k-body">
      <div className="k-well" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, position: 'relative', flexWrap: compact ? 'wrap' : 'nowrap' }}>
          <button type="button" className="ekey" style={{ height: 30, padding: '0 14px' }} onClick={() => { click('tick'); onBack() }}>Back</button>
          <span style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 700 }}>{a === null ? 'Click a start, then an end' : b === null ? 'Now click the end' : 'Click again to start over'}</span>
        </div>
        {!grid ? <p style={{ fontSize: 14, fontWeight: 600 }}>{err || 'Loading the studio times…'}</p> : (
          <div className="k-grid30" role="grid" aria-label="Studio times this week">
            <span />
            {weekDays.map(d => <span key={d.key} className="k-d">{d.short}</span>)}
            {Array.from({ length: rows }, (_, r) => (
              <Row key={r} label={r % 2 || !rowStarts[r] ? '' : label(rowStarts[r])}>
                {weekDays.map(d => {
                  const s = blocksOfDay(d.startMs, rules!.openHour, rules!.closeHour)[r]
                  if (s === undefined) return <span key={d.key} />
                  const st = blockState(s, { ranges: grid.ranges, now: base, lookAheadDays: rules!.lookAheadDays })
                  const mine = touchesQuiet(mineRanges, s, s + STEP)
                  const quiet = touchesQuiet(grid.quietRanges, s, s + STEP)
                  const sel = a !== null && end !== null && s >= a && s < end
                  const free = st === 'free'
                  const cls = 'k-p30' + (r % 2 ? ' k-half' : '') + (sel ? ' k-sel' : mine ? ' k-mine' : st === 'taken' ? ' k-booked' : st === 'past' || st === 'far' ? ' k-past' : quiet ? ' k-quiet' : '')
                  const what = sel ? 'picked' : mine ? 'yours' : st === 'taken' ? 'booked' : st === 'past' ? 'past' : st === 'far' ? 'not open yet' : quiet ? 'free, quiet hours' : 'free'
                  return <button key={d.key} type="button" className={cls} aria-label={`${d.label} ${timeLabel(s)}: ${what}`} disabled={!free || (hold.full && !sel)} onClick={() => pickPad(s)} />
                })}
              </Row>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 12, fontWeight: 700, alignItems: 'center', flexWrap: 'wrap' }}>
          <span><Key cls="k-mine" /> Yours</span><span><Key cls="k-sel" /> Picking</span><span><Key cls="k-booked" /> Booked</span><span><Key cls="k-quiet" /> Quiet hours</span><span>Dark: free</span>
        </div>
      </div>

      <div className="k-side" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <form className="k-well" onSubmit={book}>
          <h4>{BOOKING_KIND_LABEL[kind]}</h4>
          {err && <p className="k-err" role="alert">{err}</p>}
          {a === null || end === null ? (
            <div className="k-lcd">Pick a time<br /><span className="dim">{hold.full ? hold.line : 'click a start, then an end'}</span></div>
          ) : (
            <>
              <div className="k-lcd">{fmtWhen(a)} – {timeLabel(end)}<br /><span className="dim">{length} min</span></div>
              {tooShort && <p className="k-err" style={{ marginTop: 6 }}>At least {rules!.minMinutes} minutes. Click an end.</p>}
              {warn && <p style={{ margin: '6px 0 0', fontSize: 12, fontWeight: 600 }}>{warn}</p>}
              <div className="k-guests" style={{ marginTop: 10 }}>
                <GuestPicker chips={chips} onChips={setChips} justMe={justMe} onJustMe={setJustMe} capacity={rules?.capacity ?? 12} />
              </div>
              {others.length > 0 && (
                <p className="k-err" style={{ marginTop: 6 }}>{others.map(c => c.name).join(' and ')} {others.length === 1 ? 'has' : 'have'} not done the training. Everyone in the studio must be trained.</p>
              )}
              <label className="k-lbl" style={{ display: 'block', marginTop: 10, fontSize: 14, fontWeight: 700 }}>Reason for booking
                <input value={reason} onChange={e => setReason(e.target.value)} maxLength={200} placeholder="Practice for my show" style={{ display: 'block', width: '100%', height: 34, marginTop: 4, borderRadius: 6, border: 0, padding: '0 10px', font: '600 15px Barlow Semi Condensed, sans-serif', background: '#f4f5f6', boxShadow: 'inset 0 1px 3px rgba(0,0,0,.35)' }} />
              </label>
              <Tick checked={ack} onChange={setAck} text={GUESTS_ACK_TEXT} />
              <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <button type="submit" className="ekey go" disabled={busy}>{busy ? 'Booking…' : 'Book the studio'}</button>
                <button type="button" className="ekey" onClick={clear}>Clear</button>
              </div>
            </>
          )}
        </form>
        <AddSongs />
        <div className="k-well" style={{ flex: 1 }}>
          <h4>My bookings</h4>
          <p style={{ margin: '0 0 6px', fontSize: 12, fontWeight: 600 }}>{hold.line} Next show: {m.next ? `${m.next.title}, ${fmtWhen(m.next.startAt)}${m.next.status === 'pending' ? ' (pending)' : ''}` : 'none'}. <Link href="/profile?host=1" className="k-ink">My shows</Link></p>
          {m.mine && m.mine.upcoming.length === 0 && <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Nothing booked.</p>}
          {m.mine?.upcoming.map(x => {
            const c = cancelInfo(x.startAt, base, rules?.cancelHours ?? 12)
            return (
              <div key={x.id} style={{ padding: '6px 0', borderTop: '1px solid rgba(0,0,0,.12)' }}>
                <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>{fmtWhen(x.startAt)} – {timeLabel(x.endAt)}<br />
                  <span style={{ fontWeight: 500 }}>{BOOKING_KIND_LABEL[bookingKind(x.kind)]} · {x.justMe ? 'just you' : `${x.guests.length} ${x.guests.length === 1 ? 'guest' : 'guests'}`}{x.quiet ? ' · quiet hours' : ''}</span></div>
                {c.canCancel && (askCancel === x.id
                  ? <div style={{ marginTop: 6 }}><p style={{ margin: '0 0 6px', fontSize: 12, fontWeight: 600 }}>{c.line}</p>
                      <div style={{ display: 'flex', gap: 8 }}><button type="button" className="ekey go" style={{ height: 30, fontSize: 14 }} disabled={busy} onClick={() => cancel(x.id)}>Cancel booking</button><button type="button" className="ekey" style={{ height: 30, fontSize: 14 }} onClick={() => setAskCancel('')}>Keep it</button></div></div>
                  : <div style={{ display: 'flex', gap: 8, marginTop: 6 }}><button type="button" className="ekey" style={{ height: 30, fontSize: 14 }} onClick={() => setAskCancel(x.id)}>Cancel</button><span style={{ fontSize: 12, fontWeight: 600, alignSelf: 'center' }}>{c.line}</span></div>)}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/** The end of a booking: thanks, and whether it is approved or will be. */
function ThankYou({ line, detail, onDone, songs }: { line: string; detail: string; onDone: () => void; songs?: string }) {
  return (
    <div className="k-body" style={{ gridTemplateColumns: '1fr', alignContent: 'center', textAlign: 'center' }} role="status">
      <div>
        <div className="k-tick" aria-hidden>✓</div>
        <h3 style={{ margin: '0 0 6px', fontSize: 38 }}>Thank you</h3>
        <p style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 700 }}>{line}</p>
        <p className="k-sub" style={{ margin: '0 0 16px', fontSize: 17, fontWeight: 600 }}>{detail}</p>
        {songs !== undefined && <AddSongs bookingId={songs} big />}
        <div style={{ marginTop: 16 }}><button type="button" className="ekey go" onClick={() => { click('clunk'); onDone() }}>Done</button></div>
      </div>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <><span className="k-h">{label}</span>{children}</>
}

function Key({ cls }: { cls: string }) {
  return <span className={`k-p30 ${cls}`} style={{ display: 'inline-block', width: 22, verticalAlign: 'middle', cursor: 'default' } as CSSProperties} />
}

function Tick({ checked, onChange, text }: { checked: boolean; onChange: (v: boolean) => void; text: string }) {
  return (
    <label className="k-chk" style={{ marginTop: 8, position: 'relative' }}>
      <input type="checkbox" checked={checked} onChange={e => { click('tick'); onChange(e.target.checked) }} />
      <i aria-hidden="true">{checked ? '✓' : ''}</i>{text}
    </label>
  )
}
