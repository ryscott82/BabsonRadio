// Tutorial mode in the booth (for recording how-to videos): an admin or E-board member turns it on in Settings, and from then on the booth
// answers its own calls inside the page with made-up data. Nothing goes to the website's booth routes, and BUTT, the recorder and going
// live are never touched (only the PC's music library is read). Signing in stays real (Firebase); the shows, going live, recording,
// uploads, ads and the station ID act as they do for real with made-up shows. The music library (decks, beds, pads, ads, IDs) is the PC's real
// one, and Now playing is what the station is really playing (AzuraCast).
// Stays on (on this PC) until someone turns it off: in Settings, or with the key on the welcome screen.
import { BOOTH_HELPER_ORIGIN, BYPASS_UID } from './booth'

const KEY = 'booth.tutorial'
/** Tutorial mode is on in this browser. */
export function tutorialOn(): boolean {
  if (typeof window === 'undefined') return false
  try { return window.localStorage.getItem(KEY) === '1' } catch { return false }
}
/** Turn it on or off: the page reloads, so every part of the booth starts over on the made-up (or the real) studio. */
export function setTutorial(on: boolean, name = '') {
  try {
    if (on) { window.localStorage.setItem(KEY, '1'); window.localStorage.setItem(KEY + '.name', name) }
    else { window.localStorage.removeItem(KEY); window.localStorage.removeItem(KEY + '.name') }
  } catch { /* storage blocked: nothing changes */ }
  window.location.reload()
}
const tutorialName = () => { try { return window.localStorage.getItem(KEY + '.name') || 'Ryan' } catch { return 'Ryan' } }  // Ryan hosts the made-up show on now

type J = Record<string, unknown>


// ---------- the pretend studio ----------
const st = {
  live: false, liveAt: 0,
  rec: 'idle' as 'idle' | 'recording' | 'paused', recAt: 0, recPaused: 0, recPausedAt: 0,
  uploads: [] as { id: string; title: string; at: number }[],
  show: { title: '', hosts: [] as string[], description: '', category: '', rating: '' },
  browser: null as null | { open: boolean; layout: string; railPx: number },
  /** Who is signed in (read from the Firebase token the page sends, never checked: nothing here is real). */
  uid: 'tutorial', name: '',
}
const now = () => Date.now()
const UPLOAD_MS = 15_000

// The made-up week: [show, host, type]. The first one is on now (whoever is signed in hosts it in the panel).
const SHOWS: [string, string, string][] = [
  ['Pop Hits', 'Ryan', 'Music'], ['Improv Guitar', 'Harry', 'Music'], ['House', 'Josh', 'Music'],
  ['Alt Pop', 'Mya', 'Music'], ['The Babson Blast', 'Almir', 'Talk'], ['Hot Takes', 'Aditi', 'Talk'],
]
const hourStart = () => { const h = new Date(now()); h.setMinutes(0, 0, 0); return h.getTime() }

function session(level: string, bypass = false): J {
  const t = now(), name = st.name || tutorialName(), start = hourStart()
  return {
    sessionId: bypass ? 'bypass' : 'tutorial', name: bypass ? 'Studio PC (emergency)' : name, firstName: bypass ? 'Studio' : name.split(' ')[0],
    level: bypass ? 'bypass' : level, role: level === 'admin' ? 'admin' : 'student', canGoLive: true, canRecord: true, reason: '',
    show: { title: SHOWS[0][0], occId: 'tut0', startAt: start, endAt: start + 3600e3 },
    nextShow: { title: SHOWS[1][0], occId: 'tut1', startAt: start + 3600e3, endAt: start + 2 * 3600e3 },
    token: 'tutorial', tokenExp: t + 12 * 3600e3, crew: [],
    ads: { enabled: true, minutes: [20, 50], lengthSec: 30 }, note: null, untrained: false,
  }
}
// What the station is really playing (AzuraCast's public now-playing, the same one the website shows). null when it can't be reached.
const AZURA_NP = 'https://a12.asurahosting.com/api/nowplaying/babson_radio'
let azura: J | null = null, azuraAt = 0
async function refreshAzura() {
  if (Date.now() - azuraAt < 20_000) return
  azuraAt = Date.now()
  try {
    const d = await (await realFetch(AZURA_NP)).json()
    const n = d?.now_playing, song = n?.song
    azura = song?.title ? { title: song.title, artist: song.artist || '', playedAt: n.played_at, duration: n.duration, live: !!d.live?.is_live, streamer: d.live?.streamer_name || '', art: song.art || undefined, listeners: d.listeners?.current ?? 0 } : null
  } catch { azura = null }
}
let realFetch: typeof fetch = (...a) => fetch(...a)

function idle(): J {
  const start = hourStart()
  return {
    trainingVideoId: '', nowPlaying: azura,
    // The made-up week: the show on now (this hour), then one show an hour.
    items: SHOWS.map(([title, host, category], i) => ({
      id: `tut${i}`, title, hosts: [host], startAt: start + i * 3600e3, endAt: start + (i + 1) * 3600e3, category, source: 'slot',
    })),
  }
}

function recState(): J {
  const t = now()
  const elapsed = st.rec === 'idle' ? 0 : Math.round((t - st.recAt - st.recPaused - (st.rec === 'paused' ? t - st.recPausedAt : 0)) / 1000)
  return {
    canRecord: true, takes: [],
    recorder: { state: st.rec, id: st.rec === 'idle' ? '' : 'take1', uid: st.uid, name: st.name || tutorialName(), elapsedSec: elapsed },
    uploads: st.uploads.map(u => {
      const p = Math.min(1, (t - u.at) / UPLOAD_MS)
      return { id: u.id, title: u.title, phase: p >= 1 ? 'uploaded' : 'uploading', percent: Math.round(p * 100), error: '', waitingForLive: false, retryInSec: 0, attached: false, warning: '', createdAt: u.at }
    }).filter(u => u.phase !== 'uploaded' || t - u.createdAt < UPLOAD_MS + 20_000),
  }
}

function helperAnswer(path: string, b: J): J | null {
  const p = path.split('?')[0]
  switch (p) {
    case '/ping': return { ok: true, browser: st.browser, update: null }
    case '/status': return { connected: st.live, connecting: false, recording: st.live || st.rec !== 'idle', signal: true, silence: false, streamSeconds: st.live ? Math.round((now() - st.liveAt) / 1000) : 0, volumeLeft: 0, volumeRight: 0, song: '' }
    case '/live/start': st.live = true; st.liveAt = now(); return { ok: true }
    case '/live/stop': st.live = false; return { ok: true }
    case '/record/start': st.rec = 'recording'; st.recAt = now(); st.recPaused = 0; return { ok: true }
    case '/record/pause': st.rec = 'paused'; st.recPausedAt = now(); return { ok: true }
    case '/record/resume': st.recPaused += now() - st.recPausedAt; st.rec = 'recording'; return { ok: true }
    case '/record/stop': { const sec = Math.round((now() - st.recAt) / 1000); st.rec = 'idle'; return { id: `take${now()}`, mine: true, durationSec: sec } }
    case '/record/save': st.uploads.push({ id: String(b.id || `take${now()}`), title: String(b.title || 'Recording'), at: now() }); return { ok: true }
    case '/record/state': return recState()
    case '/uploads/retry': return { ok: true }
    case '/show/get': return st.show
    case '/show/set': st.show = { title: String(b.title ?? ''), hosts: (b.hosts as string[]) ?? [], description: String(b.description ?? ''), category: String(b.category ?? ''), rating: String(b.rating ?? '') }; return st.show
    case '/gain': return { available: true, db: 0, error: '', post: true }
    case '/gain/reset': return { available: true, db: 0, error: '', post: true }
    case '/attest': return { sig: 'tutorial' }
    case '/song': return { ok: true }
    case '/browser/open': case '/browser/layout': st.browser = { open: true, layout: String(b.layout || 'split'), railPx: 260 }; return st.browser
    case '/browser/close': st.browser = null; return { open: false, layout: '', railPx: 260 }
    case '/exit-booth': return { ok: true }
    case '/update': return { ok: false, error: 'This is the tutorial copy of the booth.' }
    default: return { ok: true }
  }
}

function apiAnswer(path: string, b: J): J {
  const p = path.split('?')[0]
  if (p === '/api/booth/session') return session('student')
  // The green key on the welcome screen in Tutorial mode: no sign-in, the made-up host of the show on now.
  if (p === '/api/booth/bypass' && b.pin === 'tutorial') { st.uid = BYPASS_UID; return session('student') }
  if (p === '/api/booth/bypass') { st.uid = BYPASS_UID; return session('admin', true) }
  if (p === '/api/booth/idle') return idle()
  if (p === '/api/booth/studio-status') return { quiet: false, quietUntil: null, quietStartsAt: null }
  if (p === '/api/booth/live-request') return { status: 'none' }
  if (p === '/api/booth/guest') return { trainingVideoId: '' }
  if (p === '/api/words/check') return { tier: /\b(damn|hell|crap)\b/i.test(new URLSearchParams(path.split('?')[1] || '').get('q') || '') ? 'explicit' : 'clean' }
  void b
  return { ok: true }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** In Tutorial mode, put the stand-in in front of fetch. Safe to call more than once. */
export function installBoothTutorial() {
  // The studio PC can also open the booth at /booth?tutorial=1 (or =0) to turn Tutorial mode on or off without signing in: the
  // BR-tutorial-on / BR-tutorial-off shortcuts on the PC's Desktop do that. Only on the PC's own copy of the booth.
  try {
    const q = new URLSearchParams(window.location.search).get('tutorial')
    if ((q === '1' || q === '0') && window.location.origin === BOOTH_HELPER_ORIGIN) {
      if (q === '1') { window.localStorage.setItem(KEY, '1'); window.localStorage.setItem(KEY + '.name', window.localStorage.getItem(KEY + '.name') || '') }
      else { window.localStorage.removeItem(KEY); window.localStorage.removeItem(KEY + '.name') }
      window.history.replaceState(null, '', window.location.pathname)
    }
  } catch { /* storage blocked: nothing changes */ }
  if (!tutorialOn()) return
  const w = window as unknown as { __brTutorial?: boolean }
  if (w.__brTutorial) return
  w.__brTutorial = true
  const real = window.fetch.bind(window)
  realFetch = real
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    let b: J = {}
    try { if (init?.body && typeof init.body === 'string') b = JSON.parse(init.body) } catch { /* not JSON */ }
    const auth = new Headers(init?.headers).get('authorization') || ''
    if (auth.startsWith('Bearer ')) {
      try {
        const c = JSON.parse(atob(auth.slice(7).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
        if (typeof c.user_id === 'string') { st.uid = c.user_id; if (typeof c.name === 'string' && c.name) st.name = c.name }
      } catch { /* not a Firebase token */ }
    }
    await new Promise(r => setTimeout(r, 60))
    if (url.startsWith(BOOTH_HELPER_ORIGIN)) {
      // The PC's real music library (songs, beds, pads, ads, IDs): the decks play real tracks. Going live and recording stay made up.
      if (url.slice(BOOTH_HELPER_ORIGIN.length).split('?')[0] === '/library') return real(input, init)
      const out = helperAnswer(url.slice(BOOTH_HELPER_ORIGIN.length), b)
      return json(out ?? {})
    }
    const u = new URL(url, location.href)
    if (u.pathname === '/api/booth/idle') await refreshAzura()
    if (u.pathname.startsWith('/api/booth/') || u.pathname === '/api/words/check') return json(apiAnswer(u.pathname + u.search, b))
    return real(input, init)
  }
}
