'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet, signOut } from '@/lib/auth'
import { LIVE_REQUEST_POLL_MS, requestKey, type LiveRequestStatus } from '@/lib/liveRequest'
import { BYPASS_UID, siteHref, countdownText, heroMode, idleStep, bookingLines, quietBanner, type AdPlan, type HelperUpdate, type StudioStatus } from '@/lib/booth'
import { boothFetch, errText, helper, loadPref, mmss, savePref, type Butt, type Track } from '@/components/booth/helper'
import DoorClaim from '@/components/booth/DoorClaim'
import CrewPanel from '@/components/booth/CrewPanel'
import type { CrewPerson } from '@/lib/crew'
import { openSignIn } from '@/lib/signInPrompt'
import IdleScreen, { exitPanel } from '@/components/booth/IdleScreen'
import UpdateButton from '@/components/booth/UpdateButton'
import { useInputMeter } from '@/components/booth/useInputMeter'
import LevelMeter from '@/components/booth/LevelMeter'
import DeviceSettings, { type Devices } from '@/components/booth/DeviceSettings'
import MusicPlayer from '@/components/booth/MusicPlayer'
import type { LiveMode } from '@/lib/trackLog'
import Soundboard from '@/components/booth/Soundboard'
import { useClockNotices } from '@/components/booth/ClockScreen'
import { resetGain, useAutoGain } from '@/components/booth/useAutoGain'
import { useMicCheck } from '@/components/booth/CheckButton'
import { CLEAN_HOURS, touchesCleanHours } from '@/lib/conduct'
import { useShowInfo } from '@/components/booth/useShowInfo'
import { BROWSER_ACTIVE_MS, QUICK_LINKS, closeBrowser, openBrowser, setBrowserLayout, type BrowserState } from '@/components/booth/StudioBrowser'
import NoteBox from '@/components/booth/NoteBox'
import DamageBox from '@/components/booth/DamageBox'
import PhraseModal from '@/components/booth/PhraseModal'
import ShowInfo from '@/components/booth/ShowInfo'
import RecordShow, { uploadNow, useRecState } from '@/components/booth/RecordShow'
import { useBoothTheme } from '@/components/booth/useBoothTheme'
import { useStudioStatus } from '@/components/booth/useStudioStatus'
import { Btn, Ck, DoorCode, Field, Header, HelpPop, Ic, Key, Note, Pop, Stage, T } from '@/components/booth/es2/Stage'
import { adCue as adBreakCue, stationIdCue, type Cue } from '@/lib/onAirCues'
import { SHOW_CATEGORIES, type ShowRating } from '@/lib/recordingsCore'
import { installBoothTutorial, setTutorial, tutorialOn } from '@/lib/boothTutorial'

// Tutorial mode (Settings, admins and E-board): the booth answers its own calls with made-up data. Does nothing when it is off.
installBoothTutorial()

// Studio PC kiosk (Chrome --kiosk on babsonradio.com/booth): one hardware panel, 960 x 540 and doubled on the studio screen
// (components/booth/es2). Left: the loudness meter (with auto level). Centre: the time, the show, who is here and the big
// Go live / End show key (or Record a show). Right: tracks and the sound board. Quiet hours and who has the studio booked are
// information only: walk-ins always work, nothing is ever blocked.
// Talks to the studio helper on 127.0.0.1 (tools/studio-helper), which drives BUTT. Only works on the studio PC.

interface Show { title: string; occId: string; startAt: number; endAt: number }
interface Session {
  sessionId: string; name: string; firstName: string; level: string; canGoLive: boolean; canRecord?: boolean; reason: string
  show: Show | null; nextShow: Show | null; token: string; tokenExp: number; crew?: CrewPerson[]
  ads: AdPlan; note: { text: string; by: string; at: number } | null
  next: { title: string; hosts: string[]; startAt: number } | null
  signInToLive?: boolean
  /** Not trained yet (no radio or studio badge): the booth offers the training instead of the panel. */
  untrained?: boolean; trainingEnded?: boolean
  /** The signed-in person's role (member, host, eboard, admin). Only admin and eboard (director) see Exit panel. */
  role?: string
  /** No show booked: they may ask the E-board and admins to go live, and where that request stands. */
  canRequest?: boolean
  liveRequest?: LiveRequestStatus
}

/** When this person signed in, kept in the tab so the console can remount (helper blip, auth refresh) without restarting the welcome. */
function signedInAt(key: string): number {
  try {
    const k = `booth-since:${key}`, v = Number(sessionStorage.getItem(k))
    if (v > 0) return v
    const t = Date.now(); sessionStorage.setItem(k, String(t)); return t
  } catch { return Date.now() }
}
function forgetSignIns() { try { Object.keys(sessionStorage).filter(k => k.startsWith('booth-since:')).forEach(k => sessionStorage.removeItem(k)) } catch { /* ignore */ } }

const HELPER_DOWN_AFTER = 3 // missed pings in a row (about 6 seconds) before the booth says the helper is down
const REFRESH_MS = 4 * 60_000
const DEAD_AIR_S = 10

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export default function BoothPage() {
  const { user, loading } = useAuth()
  const [helperUp, setHelperUp] = useState<boolean | null>(null)
  const [butt, setButt] = useState<Butt | null>(null)
  const [buttErr, setButtErr] = useState('')
  const [browserSt, setBrowserSt] = useState<BrowserState | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [exited, setExited] = useState(false)
  const [bypass, setBypass] = useState<{ pin: string; session: Session } | null>(null)
  const [wantLive, setWantLive] = useState(false)   // someone pressed Go live with nobody signed in: go live by itself once they have signed in
  const theme = useBoothTheme(now)

  const [helperUpdate, setHelperUpdate] = useState<HelperUpdate | null>(null)
  const buttRef = useRef<Butt | null>(null)
  const errSince = useRef(0)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])
  useEffect(() => { buttRef.current = butt }, [butt])
  useEffect(() => { if (user) queueMicrotask(() => setBypass(null)) }, [user])

  // Helper and BUTT status, every 2 seconds, signed in or not. BUTT is slow to answer (it takes a few seconds after it starts or after a
  // command), so "BUTT isn’t answering" only shows after it has been silent for 10 seconds in a row.
  const pingFails = useRef(0)
  useEffect(() => {
    let stop = false
    const tick = async () => {
      // One missed ping is not "down": the helper restarts itself in a few seconds, and a song may still be playing.
      try { const p = await helper<{ browser?: BrowserState; update?: HelperUpdate }>('/ping'); if (!stop) { pingFails.current = 0; setHelperUp(true); setBrowserSt(p.browser ?? null); setHelperUpdate(p.update ?? null) } }
      catch { if (!stop && ++pingFails.current >= HELPER_DOWN_AFTER) { setHelperUp(false); setButt(null) } return }
      try { const b = await helper<Butt>('/status'); if (!stop) { setButt(b); setButtErr(''); errSince.current = 0; savePref('studioPc', '1') } }
      catch (e) {
        if (stop) return
        errSince.current ||= Date.now()
        if (Date.now() - errSince.current >= 10_000) { setButt(null); setButtErr(errText(e)) }
      }
    }
    tick()
    const t = setInterval(tick, 2_000)
    return () => { stop = true; clearInterval(t) }
  }, [])

  // Back on the idle screen (nobody signed in): a studio browser left open is closed. Its sign-ins stay in its own profile.
  const signedOut = helperUp === true && !loading && !user && !bypass
  useEffect(() => { if (signedOut && browserSt?.open) closeBrowser().catch(() => {}) }, [signedOut, browserSt?.open])
  useEffect(() => { if (signedOut) { forgetSignIns(); resetGain().catch(() => {}) } }, [signedOut])

  const [exitErr, setExitErr] = useState('')
  const leavePanel = async (token?: string) => {
    setExitErr(''); setExited(true)
    try { await exitPanel(token) } catch (e) { setExited(false); setExitErr(errText(e)) }
  }

  return (
    <>
      {/* Pure black from 7 pm to 7 am, over the oak desk. */}
      {theme.night && <div className="fixed inset-0 z-[1] bg-black" aria-hidden />}
      {/* Nobody signed in: offer the update (the button stays while the helper restarts, so it can reload the page after). */}
      {!loading && !user && !bypass && !exited && <UpdateButton helperUpdate={helperUpdate} />}
      {/* Signed in: the console (and any music playing) stays put while the helper comes back. */}
      {helperUp === false && (user || bypass) && !exited && <p role="alert" className="fixed top-3 left-1/2 -translate-x-1/2 z-[95] hw-screen px-6 py-3 text-2xl warn">The studio helper is restarting. Music keeps playing; the buttons come back in a few seconds.</p>}
      {exitErr && <p role="alert" className="fixed top-3 left-1/2 -translate-x-1/2 z-[95] hw-screen px-6 py-3 text-2xl warn">Couldn’t close the panel: {exitErr}</p>}
      <div className={`relative z-[2] -mt-16 -mb-12 min-h-dvh px-8 py-6 text-lg ${theme.night ? 'booth-night' : ''}`}>
        {exited ? (
          <Center night={theme.night} title="Booth panel closed" text="The panel comes back by itself in about 30 minutes." />
        ) : helperUp === false && !user && !bypass ? (
          <Center night={theme.night} title="The studio helper isn’t running" text="Open “start-helper” on this computer and wait a few seconds." />
        ) : loading ? null : !user && !bypass ? (
          <IdleScreen onBypass={(pin, session) => setBypass({ pin, session: session as Session })} />
        ) : (
          <Console butt={butt} buttRef={buttRef} buttErr={buttErr} browserSt={browserSt} key={user?.uid ?? 'bypass'} onExitPanel={leavePanel} night={theme.night}
                   bypass={user ? null : bypass} onBypassEnd={() => { setBypass(null); setWantLive(false) }}
                   autoLive={wantLive} onWantLive={setWantLive} onUnlock={pin => setBypass(b => (b ? { ...b, pin } : b))} />
        )}
      </div>
    </>
  )
}

/** A message on its own (the helper is down, the panel is closed): a plate over the empty panel. */
function Center({ title, text, night, children }: { title: string; text?: string; night: boolean; children?: React.ReactNode }) {
  return (
    <Stage view="welcome" night={night}>
      <Pop id="pop-msg" title={title} plain>{text && <T>{text}</T>}{children && <div className="keys">{children}</div>}</Pop>
    </Stage>
  )
}

/** Never name the streaming app on screen: people don't know what BUTT is. Its errors (passed on by the helper) are reworded. */
const plain = (t: string) => t.replace(/\bBUTT(?:’s|'s)?\b/g, 'the station app')

function Console({ butt, buttRef, buttErr, browserSt, onExitPanel, night, bypass, onBypassEnd, autoLive, onWantLive, onUnlock }: { butt: Butt | null; buttRef: React.MutableRefObject<Butt | null>; buttErr: string; browserSt: BrowserState | null; onExitPanel: (token?: string) => void | Promise<void>; night: boolean; bypass: { pin: string; session: Session } | null; onBypassEnd: () => void; autoLive: boolean; onWantLive: (v: boolean) => void; onUnlock: (pin: string) => void }) {
  const { isGuest, user } = useAuth()
  const [s, setS] = useState<Session | null>(bypass?.session ?? null)
  // The made-up host in Tutorial mode comes in through the bypass path (no Firebase sign-in) but shows as a signed-in host, not the admin PIN.
  const nb = bypass && bypass.pin === 'tutorial' && tutorialOn() ? null : bypass
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [confirmOut, setConfirmOut] = useState(false)
  const [devices, setDevices] = useState<Devices>(() => ({ input: loadPref('input'), music: loadPref('music') }))
  const [modal, setModal] = useState<'' | 'sound' | 'note' | 'show' | 'damage'>('')
  const [signInOpen, setSignInOpen] = useState(false)
  const [phrases, setPhrases] = useState(false) // the Explicit phrase reference pop-up
  const [pop, setPop] = useState<'' | 'help' | 'set'>('') // the panel's own pop-ups
  const [toast, setToast] = useState('')                  // someone joined the studio (from the crew)
  const [recNote, setRecNote] = useState('')              // what the recorder has to say (an upload, an error)
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 5000); return () => clearTimeout(t) }, [toast])
  const [nowTrack, setNowTrack] = useState<Track | null>(null)
  const nowTrackRef = useRef<Track | null>(null)
  useEffect(() => { nowTrackRef.current = nowTrack }, [nowTrack])
  const [since] = useState(() => signedInAt(user?.uid ?? 'bypass'))
  const [trackText, setTrackText] = useState<string | null>(null) // typed track title; null follows what is playing
  const [artistText, setArtistText] = useState<string | null>(null) // typed artist; null follows what is playing
  const [hostsText, setHostsText] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [pinBusy, setPinBusy] = useState(false)
  const [pinError, setPinError] = useState('')
  const [idCue, setIdCue] = useState(0)
  const [adCue, setAdCue] = useState(0)
  const [lastMusicAt, setLastMusicAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const sessionRef = useRef<Session | null>(bypass?.session ?? null)
  const lastActive = useRef(0)
  const live = !!butt?.connected
  const connecting = !!butt?.connecting
  const gainRef = useRef(0)
  useEffect(() => {
    const html = document.documentElement, prev = html.style.overflow
    html.style.overflow = 'hidden'
    return () => { html.style.overflow = prev }
  }, [])
  const meter = useInputMeter(devices.input, !isGuest, `${live ? 1 : 0}:${lastMusicAt}`, gainRef)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5_000); return () => clearInterval(t) }, [])

  const changeDevices = (d: Devices) => { setDevices(d); savePref('input', d.input); savePref('music', d.music) }

  const refresh = useCallback(async () => {
    const nonce = `${Date.now()}.${crypto.getRandomValues(new Uint32Array(3)).join('').slice(0, 24)}`
    const { sig } = await helper<{ sig: string }>(`/attest?nonce=${encodeURIComponent(nonce)}`)
    const sid = sessionRef.current?.sessionId ?? ''
    const r = bypass ? await boothFetch<Session>('/api/booth/bypass', { pin: bypass.pin, sessionId: sid })
                     : await api<Session>('/api/booth/session', { nonce, sig, sessionId: sid })
    sessionRef.current = r
    setS(r)
    return r
  }, [bypass])

  useEffect(() => {
    if (isGuest) return
    const run = () => refresh().then(() => setError('')).catch(e => setError(errText(e)))
    run()
    const t = setInterval(run, REFRESH_MS)
    return () => clearInterval(t)
  }, [refresh, isGuest])

  /** A control token good for at least another minute (stable, so the players don't reload when it refreshes). */
  const token = useCallback(async () => {
    const cur = sessionRef.current
    return (cur && cur.tokenExp - Date.now() > 60_000 ? cur : await refresh()).token
  }, [refresh])
  /** Emergency PIN, from the Go live sign-in card: the same no-sign-in session, now allowed to go live. */
  const unlock = async () => {
    setPinBusy(true); setPinError('')
    try {
      const r = await boothFetch<Session>('/api/booth/bypass', { pin: pin.trim(), sessionId: sessionRef.current?.sessionId ?? '' })
      sessionRef.current = r; setS(r); onUnlock(pin.trim()); setSignInOpen(false); setPin('')
    } catch (e) { setPinError(errText(e)) } finally { setPinBusy(false) }
  }
  const info = useShowInfo(token, !!s)
  const auto = useAutoGain(meter.frame, token)
  useEffect(() => { gainRef.current = auto.on && !auto.post ? auto.db : 0 }, [auto.on, auto.post, auto.db])
  const studio = useStudioStatus(!isGuest, !!bypass)
  const rec = useRecState(token)
  const recording = !!rec.st && rec.st.recorder.state !== 'idle'
  const [mode, setMode] = useState<'live' | 'record'>('live')
  // A recording that is going (say the page reloaded mid-take) or uploading keeps the panel in Record mode, so the keys show it.
  // Nobody goes live while a recording uploads: the Go live key fills up orange as the upload goes.
  const up = uploadNow(rec.st)
  const uploading = !!up && !up.failed
  useEffect(() => { if (recording || uploading) queueMicrotask(() => setMode('record')) }, [recording, uploading])
  // The checks before Go live or Record: Mic check (ticks itself when it hears the mic), Clean show or Explicit show (one or the other), and
  // the Show type from the list. The last two are kept in the show info on the studio PC, so they go with the recording and the archive.
  // An Explicit show can record for later at any time, and go live only outside clean hours. Show type no longer decides whether the decks show.
  const [micOk, toggleMic] = useMicCheck(meter.stats.state)
  const rating: ShowRating = info.show?.rating ?? ''
  const category = info.show?.category ?? ''
  const [showDecks, setShowDecks] = useState(false)
  // No show booked (and not allowed to go live yet): Record is the big key and the small one asks the E-board and admins to go live.
  const needsAsk = !nb && !!s && !s.canGoLive && !s.show
  const shownMode = live || connecting ? 'live' : recording || uploading ? 'record' : nb && !s?.canRecord ? 'live' : needsAsk ? 'record' : mode
  const [askSt, setAskSt] = useState<LiveRequestStatus | 'sending'>('none')
  const serverAsk = s?.liveRequest ?? 'none'
  useEffect(() => { queueMicrotask(() => setAskSt(cur => (cur === 'sending' ? cur : serverAsk))) }, [serverAsk])
  const askToGoLive = () => {
    const sessionId = sessionRef.current?.sessionId
    if (!sessionId) return
    setAskSt('sending')
    api('/api/booth/live-request', { sessionId }).then(() => setAskSt('pending')).catch(e => { setAskSt('none'); setError(errText(e)) })
  }
  // While waiting for an answer, check every 5 seconds. A yes: fetch the session again, which now allows going live (the keys swap back).
  useEffect(() => {
    if (askSt !== 'pending') return
    const t = setInterval(() => {
      const sessionId = sessionRef.current?.sessionId ?? ''
      apiGet<{ status: LiveRequestStatus }>(`/api/booth/live-request?sessionId=${encodeURIComponent(sessionId)}`).then(r => {
        if (r.status === 'pending') return
        setAskSt(r.status)
        if (r.status === 'allowed') { refresh().catch(() => {}); setToast(YES_TOAST) }
      }).catch(() => {})
    }, LIVE_REQUEST_POLL_MS)
    return () => clearInterval(t)
  }, [askSt, refresh])

  // Tutorial mode (made-up data) is on in this browser.
  const [tutorial, setTut] = useState(false)
  useEffect(() => { queueMicrotask(() => setTut(tutorialOn())) }, [])
  // On air: the station ID (due at the top of the hour, plays by itself at 7 past) and the ads (15 minutes to play them, then they play by
  // themselves). Both count down for 30 seconds on the panel first, and play straight away over whatever is on.
  const [tick, setTick] = useState(() => Date.now())
  useEffect(() => { if (!live) return; const t = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(t) }, [live])
  const [idDoneHour, setIdDoneHour] = useState(-1)
  const [adDoneStart, setAdDoneStart] = useState(-1)
  const idC = stationIdCue(live ? tick : now, idDoneHour), adC = adBreakCue(s?.ads ?? null, live ? tick : now, adDoneStart)
  const idOn = live && idC.due, adOn = live && !!adC?.due
  const playId = useCallback(() => { setIdCue(n => n + 1); setIdDoneHour(stationIdCue(Date.now(), -1).key) }, [])
  const playAds = useCallback(() => { setAdCue(n => n + 1); const c = adBreakCue(sessionRef.current?.ads ?? null, Date.now(), -1); if (c) setAdDoneStart(c.key) }, [])
  useEffect(() => { if (live && idC.fire) queueMicrotask(playId) }, [live, idC.fire, playId])
  useEffect(() => { if (live && adC?.fire) queueMicrotask(playAds) }, [live, adC?.fire, playAds])
  // "Ads are playing" over the whole panel while they play (it waits a moment before going, so the gap between two ads doesn't flash it).
  const [adsPlaying, setAdsPlaying] = useState(false)
  const [adsShown, setAdsShown] = useState(false)
  const onAds = useCallback((on: boolean) => setAdsPlaying(on), [])
  useEffect(() => {
    if (adsPlaying) { queueMicrotask(() => setAdsShown(true)); return }
    const t = setTimeout(() => setAdsShown(false), 2500)
    return () => clearTimeout(t)
  }, [adsPlaying])

  const report = useCallback((kind: string, extra: Record<string, unknown> = {}) => {
    const id = sessionRef.current?.sessionId
    if (!id) return Promise.resolve()
    return bypass ? boothFetch('/api/booth/event', { sessionId: id, kind, ...extra }) : api('/api/booth/event', { sessionId: id, kind, ...extra })
  }, [bypass])

  // Quiet hours: when someone is signed in during quiet hours they must tap OK, and the tap is logged on their session (once per quiet stretch).
  const quietNow = quietBanner(studio.status, now)
  const quietKey = quietNow?.kind === 'on' ? String(quietNow.until ?? 'on') : ''
  const [quietAck, setQuietAck] = useState('')
  const ackQuiet = () => { setQuietAck(quietKey); report('quiet_ack').catch(() => {}) }

  // Tell the site the show name and hosts typed in Show info while live, so listeners see them instead of the schedule's or the playlist's name.
  const showSent = info.show ? `${info.show.title}|${info.show.hosts.join(',')}` : ''
  useEffect(() => {
    if (!live || !info.show?.title) return
    const t = setTimeout(() => { report('show', { title: info.show!.title, hosts: info.show!.hosts }).catch(() => {}) }, 1200)
    return () => clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, showSent, report, s?.sessionId])

  const act = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label); setError('')
    try { await fn() } catch (e) { setError(errText(e)) } finally { setBusy('') }
  }

  // Going live also starts BUTT's recording; ending stops it (the helper does both).
  /** BUTT takes a moment to answer: wait up to 6 seconds (checking every half second) for its status to match, before the page decides anything. */
  const waitButt = async (want: (b: Butt) => boolean) => {
    for (let i = 0; i < 12; i++) { const b = buttRef.current; if (b && want(b)) return; await new Promise(r => setTimeout(r, 500)) }
  }
  const goLive = () => act('live', async () => {
    await helper('/live/start', { token: await token() })
    await waitButt(b => b.connected || b.connecting)
    setLastMusicAt(Date.now())
    await report('live_start').catch(() => {})
    // Nobody has named the show yet: open Show info so the archive gets a proper title and contributors (it can be changed during the show).
    helper<{ title: string }>('/show/get', { token: await token() }).then(sh => { if (!sh.title) setModal('show') }).catch(() => {})
  })
  const endShow = () => act('stop', async () => {
    await helper('/live/stop', { token: await token() })
    await waitButt(b => !b.connected && !b.connecting)
    await report('live_stop').catch(() => {})
    // The studio PC starts the next show's info blank (no type, not marked): read it again once it has filed this one.
    setTimeout(() => { void info.reload() }, 2500)
  })

  // How listeners see the song (a small now-playing line for a talk show, the song large for a music show) follows the Show type: Music is a
  // music show, every other type a talk show. The live log keeps it, so a recording shows the same thing when it is played back.
  const showMode: LiveMode | null = category ? (category === 'Music' ? 'music' : 'talk') : null
  const liveRef = useRef(live)
  useEffect(() => { liveRef.current = live }, [live])
  useEffect(() => { if (live && showMode) report('mode', { mode: showMode }).catch(() => {}) }, [live, showMode, report])
  // The session log keeps the Clean or Explicit mark too (the recording carries it from the show info).
  useEffect(() => { if ((live || recording) && rating) report('rating', { rating }).catch(() => {}) }, [live, recording, rating, report])

  const trackOn = useRef(false), idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onAired = useCallback((t: Track) => {
    if (!t.bed) setLastMusicAt(Date.now())
    if (idleTimer.current) { clearTimeout(idleTimer.current); idleTimer.current = null }
    trackOn.current = true
    report('music', { title: t.title, artist: t.artist, art: t.art ?? '', bed: t.bed }).catch(() => {})
  }, [report])
  // The music stopped (or an ad or station ID is on): tell listeners after a moment, so the changeover between two songs is not a gap.
  const onIdle = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current)
    idleTimer.current = setTimeout(() => {
      idleTimer.current = null
      if (!trackOn.current) return
      trackOn.current = false
      if (liveRef.current) report('gap').catch(() => {})
    }, 1500)
  }, [report])
  useEffect(() => () => { if (idleTimer.current) clearTimeout(idleTimer.current) }, [])

  const leave = useCallback(async (kind: 'sign_out' | 'idle_out') => {
    await closeBrowser().catch(() => {}) // the window closes; its sign-ins stay in the studio browser's own profile
    await report(kind).catch(() => {})
    sessionRef.current = null
    if (bypass) onBypassEnd(); else await signOut()
  }, [report, bypass, onBypassEnd])
  const signOutNow = () => act('out', async () => {
    if (live || connecting) {
      await helper('/live/stop', { token: await token() })
      await report('live_stop').catch(() => {})
    }
    // A recording is stopped and kept on this PC; it shows as "Not saved yet" next time they sign in.
    if (recording) await helper('/record/stop', { token: await token() }).catch(() => {})
    await leave('sign_out')
  })

  // Sign out by itself after 30 minutes with no touch, no sound on the input and no music (with a 60 second "Are you still using the studio?" first),
  // but never while on air or recording.
  const [stillThere, setStillThere] = useState(0)
  const browserRef = useRef<BrowserState | null>(null)
  useEffect(() => { browserRef.current = browserSt }, [browserSt])
  useEffect(() => {
    const touch = () => { lastActive.current = Date.now(); setStillThere(0) }
    if (!lastActive.current) lastActive.current = Date.now()
    const evs = ['pointerdown', 'keydown'] as const
    evs.forEach(e => window.addEventListener(e, touch))
    const t = setInterval(() => {
      const quiet = Date.now() - lastActive.current
      if (live || connecting || recording) { setStillThere(0); return }
      if (nowTrackRef.current) { lastActive.current = Date.now(); setStillThere(0); return } // music is playing: someone is using it
      const br = browserRef.current
      if (br?.open && Date.now() - (br.since ?? Date.now()) < BROWSER_ACTIVE_MS) { lastActive.current = Date.now(); setStillThere(0); return } // using the studio browser
      const st = idleStep(quiet)
      if (st.out) leave('idle_out').catch(() => {})
      else setStillThere(st.warn ? st.secondsLeft : 0)
    }, 1_000)
    return () => { evs.forEach(e => window.removeEventListener(e, touch)); clearInterval(t) }
  }, [live, connecting, recording, leave])
  useEffect(() => { if (live || recording) lastActive.current = Date.now() }, [live, recording])
  // Sound on the input counts as someone being there.
  useEffect(() => { if (meter.stats.on && meter.stats.state !== 'silent') lastActive.current = Date.now() }, [meter.stats])
  useEffect(() => { queueMicrotask(() => { setTrackText(null); setArtistText(null) }) }, [nowTrack])
  // They pressed Go live before signing in: once signed in and the session is loaded, go live right away (or show why not).
  const autoDone = useRef(false)
  useEffect(() => {
    if (!autoLive || nb || autoDone.current || !s || !butt || buttErr) return
    autoDone.current = true
    if (s.canGoLive && !live && !connecting) queueMicrotask(() => { void goLive() })
    queueMicrotask(() => onWantLive(false))
  })

  if (s?.untrained && !nb) {
    return (
      <Stage view="booth" night={night}>
        <Header now={now} onLink={() => {}} onHelp={() => {}} />
        <Pop id="pop-train" title={s.trainingEnded ? 'Your training has ended' : 'Take the training first'} lg>
          <div className="row" style={{ alignItems: 'flex-start', gap: 24, flex: 1 }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, alignSelf: 'stretch' }}>
              <T b>Hi {s.firstName || s.name}.</T>
              <T>{s.trainingEnded ? 'Retake the training to use the studio again.' : 'Before you use the studio, take the radio training. It is about 20 minutes:'}</T>
              <T>• A short video on the studio and going live</T>
              <T>• The host agreement: read it and sign</T>
              <T>• A quiz on both (every answer right)</T>
              <T s>Do it right here, or later on your phone at babsonradio.com/training.</T>
              <div className="keys">
                <Key onClick={() => void leave('sign_out')}>Sign out</Key>
                <Key size="green-220x34" onClick={() => window.location.assign(siteHref('/training'))}>Start the training</Key>
              </div>
            </div>
          </div>
        </Pop>
      </Stage>
    )
  }

  if (isGuest) {
    return (
      <Center night={night} title="Students only" text="Going live is for Babson, Olin and Wellesley students.">
        <Key onClick={() => signOut()}>Sign out</Key>
      </Center>
    )
  }

  // Dead air: the meter hears nothing (or BUTT says so when the meter is off) for 10 seconds while on air.
  const silentFor = meter.stats.on ? meter.stats.silentFor : butt?.silence ? DEAD_AIR_S : 0
  const deadAir = live && silentFor >= DEAD_AIR_S ? Math.floor(silentFor) : 0
  const ready = !!butt && !buttErr
  const problem = plain(error) || (buttErr ? 'The station app isn’t answering. It reopens by itself; give it a minute.' : '')
  const staffRole = s?.role ?? s?.level ?? ''  // the session's role when the server sends one, else the access level (director is the E-board)
  const canExit = !nb && ['admin', 'eboard', 'director'].includes(staffRole)
  const isAdmin = !nb && staffRole === 'admin'

  const next = s?.next
  const hero = heroMode({ live, connecting, sinceMs: now - since, nextStartAt: next?.startAt ?? null, now, show: s?.show ?? null })
  const leftS = s?.show ? Math.round((s.show.endAt - now) / 1000) : 0 // seconds left in the booked show (negative: over time)
  const countdownBig = hero === 'countdown' && !!next
  const showBig = hero === 'show' || hero === 'ending' || hero === 'over'
  const showName = info.show ? info.show.title : s?.show?.title || ''
  const hostsValue = hostsText ?? ((info.show?.hosts.length ? info.show.hosts.join(', ') : '') || (nb ? '' : s?.name ?? ''))
  const canEditShow = !!s?.canGoLive || !!s?.canRecord || live
  /** A typed track title goes to the site and app while live ("Artist - Title" or just a title). */
  /** Sends the typed track (title and artist) once the cursor leaves both fields. */
  const sendTrack = (e: React.FocusEvent<HTMLInputElement>) => {
    const next = e.relatedTarget as HTMLElement | null
    if (next && (next.id === 'f-track' || next.id === 'f-artist')) return // moving between the two fields
    if (trackText === null && artistText === null) return // nothing typed
    const title = (trackText ?? nowTrack?.title ?? '').trim(), artist = (artistText ?? nowTrack?.artist ?? '').trim()
    if (!title || !live) return
    const text = artist ? `${artist} - ${title}` : title
    // The site checks the words (Admin > Blocked words) and signs the title; the helper only puts a signed title on the stream.
    void (async () => {
      try {
        const r = await report('song', { title, artist, text }) as { text?: string; sig?: string } | undefined
        if (r?.sig) await helper('/song', { token: await token(), text: r.text, cleanSig: r.sig })
      } catch (e) { setError(errText(e)) }
    })()
  }
  // Studio browser open: split keeps the centre of the panel (the right half is the browser); full leaves a slim rail.
  const bl = browserSt?.open ? browserSt.layout : ''
  const idle = !live && !connecting && !recording
  const openLink = (i: number) => {
    const l = i ? QUICK_LINKS[i - 1] : { url: 'https://www.google.com/', layout: undefined }
    void token().then(t => openBrowser(t, l.url, l.layout)).catch(e => setError(errText(e)))
  }
  const toSplit = () => void token().then(t => setBrowserLayout(t, 'split')).catch(e => setError(errText(e)))
  const shutBrowser = () => void closeBrowser().catch(e => setError(errText(e)))

  // The big read-out in the centre: the welcome, the countdown to the next show, or the time left in this one.
  const firstName = nb ? '' : s?.firstName || ''
  // lbl: the decks strip's words before the time; sub: the small word under the time in the big read-out.
  const big = hero === 'over' ? { lbl: 'Over time, wrap up', sub: 'over time, wrap up', main: `+${mmss(-leftS)}`, warn: true }
    : showBig && s?.show ? { lbl: leftS <= 300 ? 'Time left, wrap up' : 'Time left', sub: leftS <= 300 ? 'remaining, wrap up' : 'remaining', main: mmss(leftS), warn: leftS <= 300 }
    : countdownBig && next ? { lbl: 'Next show in', sub: 'until the next show', main: countdownText(next.startAt - now), warn: false }
    : live || connecting ? { lbl: 'On air for', sub: 'on air', main: mmss(butt?.streamSeconds ?? 0), warn: false }
    : { lbl: firstName ? 'Welcome' : 'Welcome to the studio', sub: firstName ? 'welcome to the studio' : '', main: firstName || clock(now), warn: false }
  const bigSmall = !!firstName && big.lbl === 'Welcome' ? true : big.main.length > 5
  const airWord = live ? 'On air' : connecting ? 'Connecting' : recording ? 'Recording' : 'Off air'
  const slotLine = showBig && s?.show ? `${clock(s.show.startAt)} to ${clock(s.show.endAt)}` : next ? `Next: ${next.title}` : 'Nothing booked'
  const stateLine = deadAir > 0 ? `Dead air ${deadAir} s`
    : live ? (butt?.recording ? 'Recording the show' : 'On air, not recording')
    : connecting ? 'Connecting…' : recording ? 'Recording, not on air'
    : next ? `${clock(next.startAt)}${next.hosts.length ? ` with ${next.hosts.join(', ')}` : ''}` : ready ? 'Ready' : 'Waiting for the station'
  const lastNote = s?.note ? `Note from ${s.note.by || 'the last host'}: ${s.note.text}` : ''
  const quietDue = !!quietKey && quietAck !== quietKey && !!s
  const cleanHoursNow = touchesCleanHours(now, now + 60_000)
  const missing = [!micOk && 'tick Mic check', !rating && 'tick Clean or Explicit', !category && 'pick a Show type'].filter(Boolean) as string[]
  const recOk = missing.length === 0
  const recWhy = missing.length ? (missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}` : missing[0]).replace(/^./, c => c.toUpperCase()) : ''
  // Explicit shows go live only outside clean hours (they can always record for later).
  const explicitBlocked = rating === 'explicit' && cleanHoursNow
  const checksOk = recOk && !explicitBlocked
  const checksWhy = recOk && explicitBlocked ? `Explicit shows go live from ${CLEAN_END}. Record it for later instead.` : recWhy
  const showChecks = idle && !(nb && s?.signInToLive)

  return (
    <>
      <Stage view="booth" night={night} split={bl} live={live} decks={showDecks}>
        <Header now={now} onLink={openLink} onHelp={() => setPop('help')} onSettings={() => setPop('set')}
                browser={bl === 'split' ? { full: false, onLayout: () => void token().then(t => setBrowserLayout(t, 'full')).catch(e => setError(errText(e))), onClose: shutBrowser } : undefined} />

        <LevelMeter frame={meter.frame} stats={meter.stats} error={meter.error} deadAir={deadAir} auto={auto} staff={['admin', 'eboard', 'director'].includes(staffRole)} night={night} />

        {/* The raised centre: the time, the show, who is here, the checks and the big key. It is all that stays in split view. */}
        <div id="mid" className={`nofull ${showDecks ? 'mm' : ''}`}>
          {showDecks ? (
            // Decks showing: a slim strip in place of the big read-out, with the show name in it.
            <div id="mmstrip" className="lw">
              <span id="mmbig" className={`px ${big.warn ? 'org' : ''}`}>{big.lbl} {big.main}</span>
              <span id="mmair" className={`px ${live ? 'org' : 'dim'}`} role="status">{airWord}</span>
              <div id="mmrow" className="row">
                <span className="px dim slot">{deadAir > 0 ? stateLine : slotLine}</span>
                <Ticker adAuto={adOn ? adC!.autoAt : 0} problem={problem || info.error} ads={s?.ads ?? null} live={live} lastMusicAt={lastMusicAt} status={studio.status} myBookingId={studio.myBookingId}
                        rest={recNote || lastNote} />
              </div>
            </div>
          ) : (
          <div id="timebox" className="lw">
            <span className={`px showtop ${showName ? '' : 'dim'}`}>{showName || 'No show name yet'}</span>
            <div id="remain" className={`big ${bigSmall ? 'sm' : ''} ${big.warn ? 'org' : ''}`}>{big.main}</div>
            <span id="remsub" className={`px ${big.warn ? 'org' : 'dim'}`}>{big.sub}</span>
            <div id="airstate" className={`px x2 ${live ? 'org' : 'dim'}`} role="status">{airWord}</div>
            <div id="slot" className="px">{slotLine}</div>
            <div id="elapsed" className={`px ${deadAir > 0 ? 'org' : 'dim'}`}>{stateLine}</div>
            <div id="tbrow" className="row">
              <Ticker adAuto={adOn ? adC!.autoAt : 0} problem={problem || info.error} ads={s?.ads ?? null} live={live} lastMusicAt={lastMusicAt} status={studio.status} myBookingId={studio.myBookingId}
                      rest={recNote || lastNote || (nowTrack ? `Playing: ${nowTrack.title}` : '')} />
            </div>
          </div>
          )}
          <div className="eng h xmm" style={{ left: 12, top: 158 }}>Show info</div>
          <div className="eng s xmm" style={{ right: 12, top: 160 }}>{live ? 'Shown on the site and app' : 'Change it any time'}</div>
          <label className="eng s xmm" htmlFor="f-show" style={{ left: 12, top: 178 }}>Show name</label>
          <div id="f_show" className="fld lw">
            <input id="f-show" value={showName} onChange={e => info.change({ title: e.target.value })} readOnly={!canEditShow} maxLength={80} placeholder="Name your show"
                   title={canEditShow ? '' : 'Sign in to name the show.'} autoComplete="off" spellCheck={false} />
          </div>
          <label className="eng s xmm" htmlFor="f-track" style={{ left: 12, top: 204 }}>Track title</label>
          <div id="f_track" className="fld lw xmm">
            <input id="f-track" value={trackText ?? nowTrack?.title ?? ''} placeholder="Nothing playing. Type a track." maxLength={120}
                   onChange={e => setTrackText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={sendTrack}
                   title={live ? 'Press Enter to show this on the site and app.' : ''} autoComplete="off" spellCheck={false} />
          </div>
          <div id="f_artist" className="fld lw xmm">
            <input id="f-artist" aria-label="Artist" value={artistText ?? nowTrack?.artist ?? ''} placeholder="Artist" maxLength={80}
                   onChange={e => setArtistText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={sendTrack}
                   title={live ? 'Press Enter to show this on the site and app.' : ''} autoComplete="off" spellCheck={false} />
          </div>
          <label className="eng s xmm" htmlFor="f-host" style={{ left: 12, top: 230 }}>Host name</label>
          <div id="f_host" className="fld lw xmm">
            <input id="f-host" value={hostsValue} onChange={e => { setHostsText(e.target.value); info.change({ hosts: e.target.value.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean) }) }}
                   readOnly={!canEditShow} placeholder={nb ? 'Not signed in' : 'Who is on the show'} title={canEditShow ? 'Separate names with commas.' : 'Sign in to edit.'} autoComplete="off" spellCheck={false} />
          </div>

          <div className="eng s" style={{ left: 12, top: showDecks ? 279 : 269 }}>In the studio</div>
          {nb ? <div id="hostlist" className="lw row px"><span className="dim">Nobody signed in</span></div>
            : <CrewPanel sessionId={s?.sessionId ?? ''} crew={s?.crew ?? []} driverName={s?.firstName || s?.name || ''} onAir={!idle} getToken={token} onToast={setToast} />}
          {confirmOut ? (
            <>
              <Btn id="signout" onClick={signOutNow} disabled={!!busy}>{live ? 'End and sign out' : 'Stop and sign out'}</Btn>
              <Btn id="stay" onClick={() => setConfirmOut(false)}>Stay</Btn>
            </>
          ) : (
            <Btn id="signout" onClick={() => (live || recording ? setConfirmOut(true) : signOutNow())} disabled={!!busy}>{nb ? 'Back to sign in' : 'Sign out'}</Btn>
          )}

          {!bypass && s && <Btn id="dmgbtn" onClick={() => setModal('damage')}>Report damage</Btn>}
          {showChecks && <Checks label={shownMode === 'live' ? 'Check to go live:' : 'Check to record:'} mic={micOk} onMic={toggleMic} rating={rating} onRating={r => info.change({ rating: r })}
                                 type={category} onType={c => info.change({ category: c })} pulse={!busy} />}
          {/* The big key is split: Go live, and beside it Record for later (or back to Go live from recording). While a recording uploads,
              the small Go live key is a gauge that fills up orange (nobody goes live until it is done). */}
          {idle && uploading ? (
            <Btn id="golive2" kind="lv" disabled aria-label={`Go live opens when the upload is done (${up!.pct}%)`} title="Go live opens when the recording has uploaded">
              <i className="fill" style={{ height: `calc((100% - 6px) * ${up!.pct / 100})` }} />
            </Btn>
          ) : !nb && idle && needsAsk ? (() => {
            const k = requestKey(askSt, !!s?.canRequest)
            return <Btn id="golive2" kind="lv" className="ask" onClick={askToGoLive} disabled={k.disabled} title="Asks the E-board and admins to let you go live without a booked show"><b>{k.main}</b><span className="keep">{k.sub}</span></Btn>
          })() : idle && s?.canRecord && (shownMode === 'live'
            ? <Btn id="golive2" kind="lv" onClick={() => setMode('record')} title="Record a show now to air later. Nothing goes on air."><b>Record</b><span>for later</span></Btn>
            : <Btn id="golive2" kind="lv" onClick={() => setMode('live')} title="Back to going live"><b>Go live</b><span>instead</span></Btn>)}
          {shownMode === 'live' ? (
            <GoLive wide={!s?.canRecord && !live && !connecting} live={live} connecting={connecting} recording={!!butt?.recording} onAirSeconds={butt?.streamSeconds ?? 0}
                    canGoLive={!!s?.canGoLive} signInToLive={!!nb && !!s?.signInToLive} onSignIn={() => { onWantLive(true); setSignInOpen(true) }} reason={s?.reason ?? ''} ready={ready} busy={busy}
                    checksOk={checksOk} checksWhy={checksWhy} keepWhy={recOk && explicitBlocked} adDue={adOn ? adC!.autoAt : 0} onPlayAds={playAds} idDue={idOn} onPlayId={playId}
                    onGoLive={goLive} onEnd={endShow} extra={!confirmOut} />
          ) : (
            <RecordShow st={rec.st} reload={rec.reload} getToken={token} live={live || connecting} ready={ready} checksOk={recOk} checksWhy={recWhy} myUid={bypass ? BYPASS_UID : user?.uid ?? ''} extra={!confirmOut}
                        host={(info.show?.hosts[0] || (nb ? '' : s?.name) || 'Studio recording')} onStatus={setRecNote} />
          )}
        </div>

        {/* Right: tracks and the sound board. Hidden, not removed, while the browser is open, so a track that is playing keeps playing.
            The admin PIN opens all of it too. */}
        <MusicPlayer getToken={token} live={live} output={devices.music} idCue={idCue} adCue={adCue} onAired={onAired} onIdle={onIdle} onTrack={setNowTrack} onAds={onAds} decks={showDecks} onDecks={setShowDecks} />
        <Soundboard getToken={token} output={devices.music} idDue={idOn} onId={playId} />

        {/* Browser on the whole screen: only this slim rail of the panel shows. */}
        {bl === 'full' && (
          <div id="rail" data-layer="">
            <div id="rail-onair" className="lw row px" role="status">On air</div>
            <div id="rail-clock" className="lw row px">{clock(now)}</div>
            <div id="rail-status" className="lw">
              <span className={`px blk ${deadAir > 0 ? 'org' : ''}`}>{stateLine}</span>
              {problem && <span className="px org blk">{problem}</span>}
            </div>
            {stillThere > 0 && <Btn id="rail-b0" onClick={() => setStillThere(0)}>Still here? {stillThere} s</Btn>}
            {quietDue && <Btn id="rail-b1" onClick={ackQuiet}>Quiet hours: OK</Btn>}
            <Btn id="rail-b2" onClick={toSplit}><Ic n="split" /><span>Split screen</span></Btn>
            <Btn id="rail-b3" onClick={shutBrowser}><Ic n="x" /><span>Close browser</span></Btn>
            {(live || connecting) && <Btn id="rail-b4" onClick={endShow} disabled={!!busy}>{busy === 'stop' ? 'Ending…' : 'End show'}</Btn>}
            <canvas className="txl" width={130} height={540} />
          </div>
        )}

        <Notices stillThere={stillThere} onStill={() => setStillThere(0)} quiet={quietDue} quietUntil={quietNow?.kind === 'on' ? quietNow.until ?? 0 : 0} onQuietOk={ackQuiet}
                 toast={toast} id={idOn ? idC : null} ad={adOn ? adC : null} onPlayId={playId} onPlayAds={playAds} />

        {/* The ads are on: the whole panel says so until they finish. */}
        {adsShown && <div id="veil" style={{ background: 'rgba(0,0,0,.78)', zIndex: 65 }} />}
        {adsShown && (
          <div id="adsfull" data-layer="" role="status" aria-live="polite">
            <div className="lcdc lw"><span className="huge">Ads are playing</span><span className="px dim">You are back on air when they finish.</span></div>
            <canvas className="txl" width={960} height={540} />
          </div>
        )}

        {pop === 'help' && <HelpPop onClose={() => setPop('')} />}
        {pop === 'set' && (
          <Pop id="pop-set" title="Settings" onClose={() => setPop('')}>
            <div id="setinfo" className="lw">
              <span className="px blk">{nb ? 'Opened with the admin PIN' : `Signed in: ${s?.name ?? '…'}${staffRole ? ` (${staffRole})` : ''}`}</span>
              <span className={`px blk ${ready ? 'dim' : 'org'}`}>{ready ? 'The studio computer is ready.' : 'The station app isn’t answering. It reopens by itself.'}</span>
            </div>
            <div className="cap eng" style={{ left: 24, top: 126 }}>Your show</div>
            <Btn id="sb0" disabled={!canEditShow} onClick={() => { setPop(''); setModal('show') }}>Show details</Btn>
            {/* Works on air too: check a word or a lyric without leaving the booth. Signed-in members only (the checker needs an account). */}
            <Btn id="sb1" disabled={!!bypass} onClick={() => { setPop(''); setPhrases(true) }}>Phrase reference</Btn>
            <Btn id="sb2" disabled={!!bypass || !s} onClick={() => { setPop(''); setModal('note') }}>Note for next host</Btn>
            <div className="cap eng" style={{ left: 24, top: 192 }}>This computer{isAdmin || canExit ? ' and staff' : ''}</div>
            <Btn id="sb3" onClick={() => { setPop(''); setModal('sound') }}>Audio setup</Btn>
            {/* Admins: the babsonradio.com admin settings in this window (already signed in). "Back to the booth" brings them back. */}
            <Btn id="sb4" disabled={!isAdmin || !idle} title="Admins: the station's admin settings on babsonradio.com" onClick={() => window.location.assign(siteHref('/eboard'))}>Station admin</Btn>
            <Btn id="sb5" disabled={!canExit || !idle} title="E-board and admins: close this panel for 30 minutes" onClick={async () => { setPop(''); let tk = ''; try { tk = await token() } catch { /* the helper decides */ } void onExitPanel(tk) }}>Close the booth</Btn>
            {/* Made-up shows and a pretend studio, for recording how-to videos. Admins and E-board turn it on; anyone can turn it off. */}
            <div className="cap eng" style={{ left: 24, top: 258 }}>Videos</div>
            <Key size="metal-150x28" id="sb6" style={{ left: 24, top: 272 }} on={tutorial} disabled={!tutorial && (!canExit || !idle)}
                 title="Made-up shows and data, for recording how-to videos. Nothing goes on air or to the website."
                 onClick={() => setTutorial(!tutorial, s?.name ?? '')}>{tutorial ? 'Tutorial mode: on' : 'Tutorial mode'}</Key>
          </Pop>
        )}

        {phrases && <PhraseModal onClose={() => setPhrases(false)} />}
        {signInOpen && bypass && (
          <Pop id="pop-golive" title="Sign in to go live" onClose={() => { setSignInOpen(false); onWantLive(false) }} lg>
            <div className="row" style={{ alignItems: 'flex-start', gap: 24, flex: 1 }}>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, alignSelf: 'stretch' }}>
                <T>Scan the code with your phone. You go live as soon as you are signed in.</T>
                <Key size="green-320x34" onClick={() => openSignIn()}>No phone? Sign in on this computer</Key>
                <T s>Sign-in down? Emergency access with the admin PIN. The show is logged as “Studio PC (emergency)”.</T>
                <form className="row" onSubmit={e => { e.preventDefault(); if (pin.trim()) void unlock() }}>
                  <div style={{ width: 150 }}><Field aria-label="Emergency PIN" type="password" inputMode="numeric" placeholder="PIN" value={pin} onChange={e => setPin(e.target.value)} /></div>
                  <Key size="metal-150x28" disabled={pinBusy || !pin.trim()} onClick={() => void unlock()}>{pinBusy ? 'Checking…' : 'Go live with PIN'}</Key>
                </form>
                {pinError && <T warn role="alert">{pinError}</T>}
                <div className="keys"><Key onClick={() => { setSignInOpen(false); onWantLive(false) }}>Cancel</Key></div>
              </div>
              <DoorCode size={196} caption="Scan to sign in" />
            </div>
          </Pop>
        )}
        {modal === 'sound' && <DeviceSettings value={devices} onChange={changeDevices} refresh={meter.devicesChanged} onClose={() => setModal('')} />}
        {modal === 'show' && <ShowInfo getToken={token} live={live || connecting} onClose={() => setModal('')} />}
        {modal === 'note' && s && <NoteBox sessionId={s.sessionId} onClose={() => setModal('')} />}
        {modal === 'damage' && <DamageBox onClose={() => setModal('')} />}
      </Stage>
      {bypass && <DoorClaim />}
    </>
  )
}

/** The notice when a request to go live is allowed (the other notices are someone joining the studio). */
const YES_TOAST = 'You can go live'
const fmtClock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** The plate that drops from the top, for the few things that need an answer: still there, quiet hours, the station ID and the ads
 *  (with a 30 second countdown before they play by themselves), someone joined. */
function Notices(p: { stillThere: number; onStill: () => void; quiet: boolean; quietUntil: number; onQuietOk: () => void; toast: string
  id: Cue | null; ad: Cue | null; onPlayId: () => void; onPlayAds: () => void }) {
  const [later, setLater] = useState(-1) // the hour whose station ID reminder was put away (the key keeps pulsing)
  if (p.stillThere > 0) return <Note show block head="Are you still using the studio?" body={`Signing out in ${p.stillThere} seconds.`} buttons={[{ label: 'Yes', onClick: p.onStill }]} />
  if (p.quiet) return <Note show block head="It’s quiet hours" body={`Keep it low.${p.quietUntil ? ` Ends at ${fmtClock(p.quietUntil)}.` : ''}`} buttons={[{ label: 'OK', onClick: p.onQuietOk }]} />
  if (p.ad?.countdown) return <Note show head={`Ads play in ${p.ad.countdown} s`} body="They play over whatever is on." buttons={[{ label: 'Play', onClick: p.onPlayAds }]} />
  if (p.id?.countdown) return <Note show head={`Station ID plays in ${p.id.countdown} s`} body="It plays over whatever is on." buttons={[{ label: 'Play', onClick: p.onPlayId }]} />
  if (p.toast) return <Note show led="green" head={p.toast} body={p.toast === YES_TOAST ? 'The E-board said yes. Tick the checks, then Go live.' : 'They are added to the show’s hosts.'} />
  if (p.id && later !== p.id.key) return <Note show led="green" head="Play the station ID" body={`Top of the hour. It plays by itself at ${fmtClock(p.id.autoAt)}.`} buttons={[{ label: 'Play', onClick: p.onPlayId }, { label: 'Later', onClick: () => setLater(p.id!.key) }]} />
  return <Note show={false} head="" body="" />
}

/** The right end of the read-out's bottom line: what needs saying now, most pressing first. Warnings only: nothing here blocks anything. */
function Ticker(p: { problem: string; ads: AdPlan | null; live: boolean; lastMusicAt: number; status: StudioStatus | null; myBookingId: string; rest: string
  /** The ads are due: when they play by themselves (0: not due). */
  adAuto: number }) {
  const c = useClockNotices(p.ads, p.live, p.lastMusicAt)
  const q = quietBanner(p.status, c.now)
  const lines = bookingLines(p.status, p.myBookingId, c.now, fmtClock)
  const [text, warn] = p.problem ? [p.problem, true]
    : p.adAuto ? [`Play the ads by ${fmtClock(p.adAuto)}`, true]
    : c.ad && !c.ad.now ? [`Ad break in ${mmss((c.ad.start - c.now) / 1000)}`, true]
    : c.talking ? [`Talking ${mmss(c.talking)}`, true]
    : q?.kind === 'soon' ? [`Quiet hours start in ${mmss(q.inMs / 1000)}`, true]
    : q?.kind === 'on' ? [`Quiet hours${q.until ? ` until ${fmtClock(q.until)}` : ''}`, true]
    : lines.length ? [lines.join(' · '), false]
    : [p.rest, false]
  const [ref, shown] = useScroller(text)
  return <span ref={ref} id="trackline" className={`px ${warn ? 'org' : 'dim'}`} role={warn ? 'status' : undefined} title={text}>{shown}</span>
}

/** A line too long for its LCD scrolls, a letter at a time like a real display (it rests for a moment at the start of each pass). */
function useScroller(text: string): [React.RefObject<HTMLSpanElement | null>, string] {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [step, setStep] = useState(0)
  useEffect(() => {
    queueMicrotask(() => setStep(0))
    const el = ref.current
    if (!el || !text) return
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx) return
    ctx.font = getComputedStyle(el).font
    if (ctx.measureText(text).width <= el.clientWidth) return
    const t = setInterval(() => setStep(n => n + 1), 300)
    return () => clearInterval(t)
  }, [text])
  const loop = text.length + 6, rest = 7 // steps to rest at the start
  const i = Math.max(0, (step % (loop + rest)) - rest)
  return [ref, i ? `${text}      ${text}`.slice(i) : text]
}

/** The big key. Off air: the checks (the mic check ticks itself when it hears the mic), then Go live.
 *  On air: End show, with the time on air and whether it is recording. When the ads are due, Play the ads takes the big key (End show
 *  moves to the small one); when the station ID is due, Play station ID shows above End show. Both pulse. */
function GoLive(p: {
  /** No Record for later beside it: the key takes the whole width. */
  wide: boolean
  live: boolean; connecting: boolean; recording: boolean; onAirSeconds: number
  canGoLive: boolean; signInToLive: boolean; onSignIn: () => void; reason: string; ready: boolean; busy: string
  /** All the checks are set (Mic check, clean or explicit, Show type), and if not, what is left. keepWhy: the reason stays bright on the key. */
  checksOk: boolean; checksWhy: string; keepWhy: boolean
  /** The ads are due (when they play by themselves; 0: not due), and the station ID is due. */
  adDue: number; onPlayAds: () => void; idDue: boolean; onPlayId: () => void
  onGoLive: () => void; onEnd: () => void
  /** The small key above the big one is free (Stay is not showing there). */
  extra: boolean
}) {
  if (p.live || p.connecting) {
    const status = p.connecting ? 'Connecting…' : `On air ${mmss(p.onAirSeconds)}${p.recording ? ' · recording' : ''}`
    return (
      <>
        {p.idDue && p.extra && <Btn id="adsbtn" className="pulse" onClick={p.onPlayId}>Play station ID</Btn>}
        {p.adDue ? (
          <>
            <Btn id="golive" kind="lv" className="pulse" onClick={p.onPlayAds}>
              <b>Play the ads</b>
              <span className="keep">Due now. They play by themselves at {fmtClock(p.adDue)}.</span>
            </Btn>
            <Btn id="golive2" kind="lv" on onClick={p.onEnd} disabled={!!p.busy}><b>{p.busy === 'stop' ? 'Ending…' : 'End show'}</b><span>{status}</span></Btn>
          </>
        ) : (
          <Btn id="golivew" kind="lv" on onClick={p.onEnd} disabled={!!p.busy}>
            <b>{p.busy === 'stop' ? 'Ending…' : 'End show'}</b>
            <span>{status}</span>
          </Btn>
        )}
      </>
    )
  }
  if (p.signInToLive) {
    return (
      <>
        <div className="eng s" style={{ left: 12, top: 329 }}>Mixing? Press Go live, then sign in.</div>
        <Btn id="golivew" kind="lv" onClick={p.onSignIn} disabled={!p.ready}>
          <b>Go live</b>
          <span>{p.ready ? 'You sign in next' : 'Waiting for the station to start…'}</span>
        </Btn>
      </>
    )
  }
  // Go live stays off until all the checks are set (the checks themselves are drawn by the console, shared with Record).
  return (
    <Btn id={p.wide ? 'golivew' : 'golive'} kind="lv" onClick={p.onGoLive} disabled={!!p.busy || !p.canGoLive || !p.ready || !p.checksOk}>
      <b>{p.busy === 'live' ? 'Going live…' : 'Go live'}</b>
      <span className={p.keepWhy ? 'keep' : undefined}>{!p.canGoLive ? (p.reason || 'Not available yet') : !p.ready ? 'Waiting for the station to start…' : p.checksOk ? 'Starts the stream and the recording' : p.checksWhy}</span>
    </Btn>
  )
}

const hourWord = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
const CLEAN_END = hourWord(CLEAN_HOURS.endHour)

/** The checks above the big key, as tick boxes. Mic check ticks itself when it hears the mic. Clean show and Explicit show are stacked and
 *  only one can be ticked (ticking one unticks the other). Show type is a list of the station's show types. Nothing goes live or records
 *  until all three are set. */
function Checks(p: { label: string; mic: boolean; onMic: () => void; rating: ShowRating; onRating: (r: ShowRating) => void; type: string; onType: (c: string) => void
  /** What is still to tick pulses. */
  pulse: boolean }) {
  const bold = (x: boolean): React.CSSProperties => (x ? { fontWeight: 700 } : {})
  const pick = (r: 'clean' | 'explicit', v: boolean) => p.onRating(v ? r : p.rating === r ? '' : p.rating)
  return (
    <>
      <div className="eng s" style={{ left: 12, top: 329 }}>{p.label}</div>
      <Ck id="micck" on={p.mic} onChange={p.onMic} label="Mic check" need={p.pulse && !p.mic} />
      <div className="eng s" style={{ left: 106, top: 329, ...bold(p.mic) }}>Mic check</div>
      <Ck id="cleanck" on={p.rating === 'clean'} onChange={v => pick('clean', v)} label="Clean show" need={p.pulse && !p.rating} />
      <div className="eng s" style={{ left: 188, top: 317, ...bold(p.rating === 'clean') }}>Clean show</div>
      <Ck id="explck" on={p.rating === 'explicit'} onChange={v => pick('explicit', v)} label={`Explicit show (goes live from ${CLEAN_END})`} need={p.pulse && !p.rating} />
      <div className="eng s" style={{ left: 188, top: 339, ...bold(p.rating === 'explicit') }}>Explicit show</div>
      <div id="typelbl" className="eng s" style={{ left: 296, top: 311 }}>Show type</div>
      <TypeList value={p.type} onPick={p.onType} need={p.pulse && !p.type} />
    </>
  )
}

/** The Show type list: a box that opens a list of the station's show types above it. */
function TypeList({ value, onPick, need }: { value: string; onPick: (c: string) => void; need: boolean }) {
  const [open, setOpen] = useState(false)
  // While it is open: what it covers is hidden (all text is painted on one layer above the panel, so it would show through), and a tap anywhere else closes it.
  useEffect(() => {
    const mid = document.getElementById('mid')
    mid?.classList.toggle('ddopen', open)
    if (!open) return
    const away = (e: PointerEvent) => { if (!(e.target instanceof Element) || !e.target.closest('#typelist, #typedd')) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => { document.removeEventListener('pointerdown', away); mid?.classList.remove('ddopen') }
  }, [open])
  return (
    <>
      <button type="button" id="typedd" className={`lw row px ${need && !open ? 'need' : ''}`} aria-haspopup="listbox" aria-expanded={open} aria-label={`Show type: ${value || 'not picked'}`} onClick={() => setOpen(o => !o)}>
        <span className={value ? '' : 'dim'}>{value || 'Pick one'}</span><i className="dd" />
      </button>
      {open && (
        <div id="typelist" className="lw" role="listbox" aria-label="Show type">
          {SHOW_CATEGORIES.map(c => (
            <button key={c} type="button" role="option" aria-selected={c === value} className={`trow row ${c === value ? 'sel' : ''}`} onClick={() => { onPick(c); setOpen(false) }}>
              <span className="px n">{c}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
