// Tutorial mode in the booth (for recording how-to videos): an admin or E-board member turns it on in Settings, and from then on the booth
// answers its own calls inside the page with made-up data. Nothing goes to the website's booth routes and nothing reaches the real
// studio helper: BUTT, the recorder and AzuraCast are never touched. Signing in stays real (Firebase); the shows, going live, recording,
// uploads, music, the decks, ads and the station ID all act as they do for real, with made-up shows and short generated tracks.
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

// ---------- made-up library ----------
const MUSIC: [string, string, number][] = [['Midnight City', 'M83', 124], ['Dreams', 'Fleetwood Mac', 120], ['Electric Feel', 'MGMT', 103], ['Dancing Queen', 'ABBA', 100], ['Heat Waves', 'Glass Animals', 81], ['Levitating', 'Dua Lipa', 103]]
const BEDS: [string, string, number][] = [['Late Night Bed', 'Babson Sound', 90], ['Morning Bed', 'Babson Sound', 110]]
const PADS: [string, number][] = [['Air horn', 0], ['Applause', 0], ['Rimshot', 0], ['Laugh', 0], ['Drum roll', 0], ['Whoosh', 0], ['Jingle: Babson Radio', 120]]
const ADS: [string, number][] = [['Ad: Campus Dining', 0], ['Ad: Babson Bookstore', 0]]
const ID = 'Station ID: Babson Radio'

interface T { id: string; title: string; artist: string; length: number; playlists: string[]; bed: boolean; stationId: boolean; pad: boolean; ad: boolean; art?: string }
const tracks: T[] = [
  ...MUSIC.map(([title, artist], i) => ({ id: `m${i}`, title, artist, length: 70, playlists: ['Music'], bed: false, stationId: false, pad: false, ad: false, art: `/booth-es2/common/art-${(i % 3) + 1}.png` })),
  ...BEDS.map(([title, artist], i) => ({ id: `b${i}`, title, artist, length: 90, playlists: ['Beds'], bed: true, stationId: false, pad: false, ad: false })),
  ...PADS.map(([title], i) => ({ id: `p${i}`, title, artist: '', length: 3, playlists: ['Soundboard'], bed: false, stationId: false, pad: true, ad: false })),
  ...ADS.map(([title], i) => ({ id: `a${i}`, title, artist: '', length: 15, playlists: ['Ads'], bed: false, stationId: false, pad: false, ad: true })),
  { id: 'i0', title: ID, artist: '', length: 6, playlists: ['Station IDs'], bed: false, stationId: true, pad: false, ad: false },
]
const bpmOf = (id: string) => (id[0] === 'm' ? MUSIC[+id.slice(1)][2] : id[0] === 'b' ? BEDS[+id.slice(1)][2] : id[0] === 'p' ? PADS[+id.slice(1)][1] : 0)

/** A short generated clip (a beat at the track's tempo, or a tone for pads, ads and the ID), as a WAV blob address. */
const clips = new Map<string, string>()
export function tutorialTrackUrl(id: string): string {
  const have = clips.get(id)
  if (have) return have
  const t = tracks.find(x => x.id === id), sr = 22050, secs = t?.length ?? 5, n = secs * sr
  const d = new DataView(new ArrayBuffer(44 + n * 2))
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true)
  d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); str(36, 'data'); d.setUint32(40, n * 2, true)
  const bpm = bpmOf(id), beat = bpm ? (60 / bpm) * sr : 0
  let seed = 7
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5 }
  const base = 180 + (id.charCodeAt(1) || 0) % 7 * 40
  for (let i = 0; i < n; i++) {
    const s = i / sr
    let v: number
    if (beat) {
      const ph = (i % beat) / sr, half = ((i + beat / 2) % beat) / sr
      v = 0.22 * Math.sin(2 * Math.PI * (base / 4) * s) * (0.6 + 0.4 * Math.sin(s * 0.7))
      v += Math.sin(2 * Math.PI * 60 * ph) * Math.exp(-ph * 30) * 0.7 + rnd() * Math.exp(-half * 60) * 0.4
    } else {
      v = 0.35 * Math.sin(2 * Math.PI * base * s) * Math.min(1, (secs - s) * 4, s * 20)
    }
    d.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, Math.round(v * 20000))), true)
  }
  const url = URL.createObjectURL(new Blob([d.buffer], { type: 'audio/wav' }))
  clips.set(id, url)
  return url
}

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
function idle(): J {
  const t = now(), start = hourStart()
  return {
    trainingVideoId: '', nowPlaying: { title: 'Midnight City', artist: 'M83', playedAt: t - 60e3, duration: 243, live: st.live, streamer: st.live ? (st.name || tutorialName()) : '', listeners: 4 },
    // Up next: the rest of the made-up week, one show an hour from the next hour.
    items: SHOWS.slice(1).map(([title, host, category], i) => ({
      id: `tut${i + 1}`, title, hosts: [host], startAt: start + (i + 1) * 3600e3, endAt: start + (i + 2) * 3600e3, category, source: 'slot',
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
    case '/library': {
      const kind = String(b.kind || 'all'), q = String(b.q || '').toLowerCase()
      const pick = tracks.filter(x => kind === 'beds' ? x.bed : kind === 'ids' ? x.stationId : kind === 'pads' ? x.pad : kind === 'ads' ? x.ad : !x.pad && !x.ad && !x.stationId)
      return { tracks: q ? pick.filter(x => (x.title + ' ' + x.artist).toLowerCase().includes(q)) : pick }
    }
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
      const out = helperAnswer(url.slice(BOOTH_HELPER_ORIGIN.length), b)
      return json(out ?? {})
    }
    const u = new URL(url, location.href)
    if (u.pathname.startsWith('/api/booth/') || u.pathname === '/api/words/check') return json(apiAnswer(u.pathname + u.search, b))
    return real(input, init)
  }
}
