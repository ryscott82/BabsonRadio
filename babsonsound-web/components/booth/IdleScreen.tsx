'use client'

import { useEffect, useRef, useState } from 'react'
import { signIn } from '@/lib/auth'
import DoorClaim from './DoorClaim'
import { boothFetch, errText, helper } from './helper'
import { siteHref, themeNow } from '@/lib/booth'
import { tutorialOn } from '@/lib/boothTutorial'
import { Btn, DoorCode, Field, Header, HelpPop, Ic, Key, Led, LowImg, LowQr, Pop, Stage, T, Tick } from './es2/Stage'

// What the studio PC shows when nobody is signed in (the Welcome face of the panel): a big clock, a greeting, what is on now and next. Useful even when nobody is
// doing radio. Sign in, or (no account needed) type an email and watch the quick equipment training.

interface Item { id: string; title: string; hosts: string[]; startAt: number; endAt: number; category: string; source: string }
interface Idle { items: Item[]; trainingVideoId: string; nowPlaying?: { title: string; artist: string; playedAt: number; duration: number; live: boolean; streamer: string; art?: string; listeners?: number } | null }

const STREAM_URL = process.env.NEXT_PUBLIC_STREAM_URL ?? ''
const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dayWord = (ms: number, now: number) => {
  const a = new Date(ms), b = new Date(now)
  if (a.toDateString() === b.toDateString()) return ''
  return a.toLocaleDateString([], { weekday: 'short' }) + ' '
}
const firstNames = (hosts: string[]) => hosts.map(h => h.split(/\s+/)[0]).filter(Boolean)
const join = (n: string[]) => (n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`)

export default function IdleScreen({ onBypass }: { onBypass: (pin: string, session: object) => void }) {
  const [now, setNow] = useState(() => Date.now())
  const [data, setData] = useState<Idle | null>(null)
  const [view, setView] = useState<'home' | 'signin' | 'guest' | 'video' | 'pin'>('home')
  const [bypassErr, setBypassErr] = useState('')
  const [help, setHelp] = useState(false)
  const [videoId, setVideoId] = useState('')
  const [drift, setDrift] = useState({ x: 0, y: 0 })
  // Listen to the station from this screen. Starts only on a tap (browsers require it), and stops when someone signs in.
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [listening, setListening] = useState(false)
  const toggleRadio = () => {
    if (listening) { const a = audioRef.current; if (a) { a.pause(); a.removeAttribute('src'); a.load() } setListening(false); return }
    if (!STREAM_URL) { setBypassErr('The radio stream is not set up on this computer.'); return }
    const a = audioRef.current ?? (audioRef.current = new Audio())
    a.src = STREAM_URL
    a.play().then(() => setListening(true)).catch(() => setBypassErr('Could not start the radio. Try again.'))
  }
  useEffect(() => () => { const a = audioRef.current; if (a) { a.pause(); a.removeAttribute('src') } }, [])

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => {
    let stop = false
    const load = () => boothFetch<Idle>('/api/booth/idle').then(d => { if (!stop) { setData(d); setVideoId(d.trainingVideoId) } }).catch(() => {})
    load()
    const t = setInterval(load, 5 * 60_000)
    return () => { stop = true; clearInterval(t) }
  }, [])
  // Burn-in protection: shift everything a few pixels every few minutes.
  useEffect(() => {
    const t = setInterval(() => setDrift({ x: Math.round(Math.random() * 24 - 12), y: Math.round(Math.random() * 24 - 12) }), 4 * 60_000)
    return () => clearInterval(t)
  }, [])

  const night = themeNow(now, null)
  const home = () => setView('home')

  const upcoming = (data?.items ?? []).filter(i => i.endAt > now)
  const onNow = upcoming.find(i => i.startAt <= now)
  const later = upcoming.filter(i => i.startAt > now).slice(0, onNow ? 8 : 9)
  const d = new Date(now)
  const h = d.getHours() % 12 || 12, m = String(d.getMinutes()).padStart(2, '0'), ap = d.getHours() < 12 ? 'AM' : 'PM'
  // What is playing: only while that song is still within its length (the page asks every 5 minutes, so an old song is never shown as current).
  const np = data?.nowPlaying
  const playing = np && np.playedAt && np.duration && now < (np.playedAt + np.duration) * 1000 + 15_000 && (np.live || onNow) ? np : null
  const hostLine = (i: Item) => (firstNames(i.hosts).length ? `with ${join(firstNames(i.hosts))}` : '')
  // Tutorial mode: the green key skips signing in and opens the booth as the made-up host of the show on now.
  const toSignIn = () => {
    if (!tutorialOn()) { setView('signin'); return }
    boothFetch<object>('/api/booth/bypass', { pin: 'tutorial' }).then(s => onBypass('tutorial', s)).catch(e => setBypassErr(errText(e)))
  }
  // Only when more than two people are tuned in.
  const listeners = playing && (playing.listeners ?? 0) > 2 ? `${playing.listeners} listening. ` : ''

  return (
    <>
      <DoorClaim />
      <Stage view="welcome" night={night} drift={drift}>
        {/* The internet needs a sign-in: a tap on any of the links goes to the sign-in page. */}
        <Header now={now} onLink={toSignIn} onHelp={() => setHelp(true)} />

        {/* The time is the first thing a studio screen should say. */}
        <div id="hero" className="lw">
          <div id="greet" className="px x2">Welcome to the Radio Room</div>
          <div id="bigtime" className="big"><span>{h}:{m}</span><span id="bigampm" className="px x2">{ap}</span></div>
          <div id="bigdate">
            <div className="px x2">{d.toLocaleDateString([], { weekday: 'long' })}</div>
            <div className="px x2 dim">{d.toLocaleDateString([], { month: 'long', day: 'numeric' })}</div>
          </div>
          <div id="status" className="row">
            <span className="px dim">Status</span>
            <span className={`px n ${bypassErr ? 'org' : ''}`} role={bypassErr ? 'alert' : undefined}>{bypassErr || `${listeners}Keep it clean. Respect quiet hours.${listeners ? '' : ' Leave the studio as you found it.'}`}</span>
          </div>
        </div>

        <div className="g">
          {/* Now playing: the cover in its case, the disc sliding out while a song is on. */}
          <div className="eng h" style={{ left: 26, top: 268 }}>Now playing</div>
          <Led id="radioled" c={listening ? 'green' : ''} />
          <Btn id="radio" on={listening} aria-pressed={listening} onClick={toggleRadio}>{listening ? 'Stop radio' : 'Play radio'}</Btn>
          <div id="case" className={playing ? 'out' : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img id="cd" src="/booth-es2/common/cd.png" width={165} height={165} alt="" />
            <LowImg id="art" src={playing?.art || '/booth/logo.png'} w={142} h={142} alt={playing?.art ? `Cover for ${playing.title}` : 'Babson Radio'} contain={!playing?.art} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/booth-es2/common/jewelcase.png" width={186} height={167} alt="" style={{ left: 0, top: 0 }} />
          </div>
          {/* A big play key on the case, as well as Play radio. */}
          <Btn id="caseplay" on={listening} aria-pressed={listening} onClick={toggleRadio} aria-label={listening ? 'Stop the radio' : 'Play the radio'}><Ic n={listening ? 'pause' : 'play'} /></Btn>
          <div id="nowlcd" className="lw">
            <span className="px blk clip">{playing ? playing.title : onNow ? onNow.title : data ? 'Music from Babson Sound' : 'Loading…'}</span>
            <span className="px dim blk clip">{playing ? playing.artist || (onNow ? `${onNow.title} until ${time(onNow.endAt)}` : 'Music from Babson Sound') : onNow ? `${hostLine(onNow)}${hostLine(onNow) ? ', ' : ''}until ${time(onNow.endAt)}` : ''}</span>
          </div>

          {/* On now, then what is coming up. */}
          <div className="eng h" style={{ left: 318, top: 267 }}>Up next</div>
          <div id="nextlcd" className="lw">
            {onNow && (
              <div className="nrow row now"><i className="k" /><span className="px org" style={{ width: 74 }}>On now</span><span className="px n">{onNow.title}</span><span className="px dim r">to {time(onNow.endAt)}</span></div>
            )}
            {later.map(i => (
              <div key={i.id} className="nrow row"><i className="k" /><span className="px" style={{ width: 74 }}>{dayWord(i.startAt, now)}{time(i.startAt)}</span><span className="px n">{i.title}</span><span className="px dim r">{firstNames(i.hosts)[0] ?? ''}{i.hosts.length > 1 ? ` +${i.hosts.length - 1}` : ''}</span></div>
            ))}
            {!onNow && !later.length && <div className="nrow row"><i className="k" /><span className="px n">{data ? 'Studio is free' : 'Loading…'}</span></div>}
          </div>

          {/* How to go on air: scan the code (your phone is already signed in, nothing to type), or sign in on this computer. */}
          <div id="scanhead" className="eng">Scan to sign in to the Radio room</div>
          <div id="qr" className="lw" data-mx="soft"><LowQr src="/booth/door-qr.svg" size={196} alt="QR code to sign in at the studio" /></div>
          <Btn id="signhere" kind="gr" onClick={toSignIn}>No phone? Click to sign in manually</Btn>
          <Btn id="wb0" onClick={() => window.location.assign(siteHref('/slots'))}>Book a show</Btn>
          <Btn id="wb1" onClick={() => setView('guest')}>Training video</Btn>
          <Btn id="wb2" onClick={() => { setBypassErr(''); setView('pin') }} title="For admins: opens the booth without a sign-in">Admin PIN</Btn>

          <div className="eng h" style={{ left: 614, top: 407 }}>Internet</div>
          <Btn id="netbig" onClick={toSignIn}><Ic n="globe" /><span>Web browser</span></Btn>
          {NET.map(([ic, label], i) => <Btn key={label} id={`nl${i}`} onClick={toSignIn}><Ic n={ic} /><span>{label}</span></Btn>)}
        </div>

        {help && <HelpPop onClose={() => setHelp(false)} />}
        {view === 'signin' && <SignIn onBack={home} />}
        {view === 'guest' && <Guest onBack={home} onDone={id => { if (id) setVideoId(id); setView('video') }} />}
        {view === 'video' && <Video id={videoId} onDone={home} />}
        {view === 'pin' && <AdminPin onBack={home} onOpen={onBypass} />}
      </Stage>
    </>
  )
}

const NET: readonly [string, string][] = [['video', 'YouTube'], ['doc', 'Docs'], ['note', 'Notion'], ['wave', 'BandLab']]

/** The screens behind the idle screen's keys: pop-ups over the welcome panel, with the door code beside them (nobody is signed in). */
function Frame({ id, title, text, children, onBack }: { id: string; title: string; text?: string; children: React.ReactNode; onBack: () => void }) {
  return (
    <Pop id={id} title={title} onClose={onBack} plain>
      <div className="row" style={{ alignItems: 'flex-start', gap: 16, flex: 1 }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10, alignSelf: 'stretch' }}>
          {text && <T>{text}</T>}
          {children}
        </div>
        <DoorCode size={150} caption="Or scan with your phone" />
      </div>
    </Pop>
  )
}

function SignIn({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useBackAfterIdle(onBack)
  async function submit() {
    if (!email || !password) return
    setError(''); setBusy(true)
    try { await signIn(email.trim().toLowerCase(), password) } catch (err) { setError(errText(err)); setPassword('') } finally { setBusy(false) }
  }
  return (
    <Frame id="pop-signin" title="Sign in" text="Sign in with your Babson Sound account. Each show is recorded." onBack={onBack}>
      <form style={{ display: 'contents' }} onSubmit={e => { e.preventDefault(); void submit() }}>
        <Field aria-label="Email" placeholder="Email" type="email" autoCapitalize="none" autoFocus value={email} onChange={e => setEmail(e.target.value)} />
        <Field aria-label="Password" placeholder="Password" type="password" value={password} onChange={e => setPassword(e.target.value)} />
        <input type="submit" hidden />
      </form>
      {error && <T warn role="alert">{error}</T>}
      <div className="keys">
        <Key onClick={onBack}>Back</Key>
        <Key size="green-150x28" disabled={busy || !email || !password} onClick={() => void submit()}>{busy ? 'Signing in…' : 'Sign in'}</Key>
      </div>
    </Frame>
  )
}

/** Admin PIN: opens the whole booth with nobody signed in (for admins, or when sign-in or the internet is down). Logged as an emergency session. */
function AdminPin({ onBack, onOpen }: { onBack: () => void; onOpen: (pin: string, session: object) => void }) {
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useBackAfterIdle(onBack)
  async function submit() {
    if (!pin.trim()) return
    setError(''); setBusy(true)
    try { const p = pin.trim(); onOpen(p, await boothFetch<object>('/api/booth/bypass', { pin: p })) }
    catch (err) { setError(errText(err)); setPin('') } finally { setBusy(false) }
  }
  return (
    <Frame id="pop-pin" title="Admin PIN" text="Opens the whole booth without a sign-in: go live, record, music and the sound board. The session is logged." onBack={onBack}>
      <form style={{ display: 'contents' }} onSubmit={e => { e.preventDefault(); void submit() }}>
        <Field aria-label="Admin PIN" placeholder="PIN" type="password" inputMode="numeric" autoFocus value={pin} onChange={e => setPin(e.target.value)} />
        <input type="submit" hidden />
      </form>
      {error && <T warn role="alert">{error}</T>}
      <div className="keys">
        <Key onClick={onBack}>Back</Key>
        <Key size="green-150x28" disabled={busy || !pin.trim()} onClick={() => void submit()}>{busy ? 'Checking…' : 'Open the booth'}</Key>
      </div>
    </Frame>
  )
}

function Guest({ onBack, onDone }: { onBack: () => void; onDone: (videoId: string) => void }) {
  const [email, setEmail] = useState('')
  const [updates, setUpdates] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useBackAfterIdle(onBack)
  async function submit() {
    if (!email) return
    setError(''); setBusy(true)
    try { const r = await boothFetch<{ trainingVideoId: string }>('/api/booth/guest', { email: email.trim(), updates }); onDone(r.trainingVideoId) }
    catch (err) { setError(errText(err)) } finally { setBusy(false) }
  }
  return (
    <Frame id="pop-guest" title="Quick equipment training" text="No account needed. Enter your email, then watch a short video on the mixer and booth." onBack={onBack}>
      <form style={{ display: 'contents' }} onSubmit={e => { e.preventDefault(); void submit() }}>
        <Field aria-label="Email" placeholder="you@example.com" type="email" autoCapitalize="none" autoFocus value={email} onChange={e => setEmail(e.target.value)} />
        <input type="submit" hidden />
      </form>
      <Tick id="gupd" on={updates} onChange={setUpdates}>Email me about Babson Radio news (optional)</Tick>
      {error && <T warn role="alert">{error}</T>}
      <div className="keys">
        <Key onClick={onBack}>Back</Key>
        <Key size="green-150x28" disabled={busy || !email} onClick={() => void submit()}>{busy ? 'One moment…' : 'Watch the training'}</Key>
      </div>
    </Frame>
  )
}

function Video({ id, onDone }: { id: string; onDone: () => void }) {
  useBackAfterIdle(onDone, 15 * 60_000)
  return (
    <Pop id="pop-video" title="Studio equipment training" onClose={onDone} lg>
      {id ? (
        <div style={{ width: 600, height: 338, alignSelf: 'center', flex: 'none' }}>
          <iframe style={{ width: '100%', height: '100%', border: 0, borderRadius: 4 }} src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1`}
                  title="Studio equipment training" allow="autoplay; encrypted-media; fullscreen" allowFullScreen />
        </div>
      ) : <T>The training video isn’t set up yet. Ask the E-board, or message the support group on the sheet by the door.</T>}
      <div className="keys"><Key size="green-150x28" onClick={onDone}>Done</Key></div>
    </Pop>
  )
}

/** Back to the idle home after a few minutes of nothing, so a half-filled form never stays on the big screen. */
function useBackAfterIdle(back: () => void, ms = 3 * 60_000) {
  useEffect(() => {
    let t = setTimeout(back, ms)
    const reset = () => { clearTimeout(t); t = setTimeout(back, ms) }
    window.addEventListener('pointerdown', reset); window.addEventListener('keydown', reset)
    return () => { clearTimeout(t); window.removeEventListener('pointerdown', reset); window.removeEventListener('keydown', reset) }
  }, [back, ms])
}

/** Used by the page: closes the booth window and tells the studio PC to leave the booth alone for 30 minutes. */
/** Close the booth panel for 30 minutes. The signed-in person's token goes along so the helper can check they are E-board or Admin. */
export const exitPanel = (token?: string) => helper('/exit-booth', token ? { token } : {})
