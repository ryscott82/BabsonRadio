// The real helper.mjs over HTTP, with a pretend BUTT, ffmpeg, AzuraCast and website. Covers the routes and the whole save -> upload -> website flow.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { createHmac } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fakeAzura } from './fakes.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const SECRET = 'test-secret-test-secret-test-secret-1234'
const ORIGIN = 'http://localhost:3000'
const mac = m => createHmac('sha256', SECRET).update(m).digest()
const token = (c) => { const body = Buffer.from(JSON.stringify({ s: 'sess', l: false, exp: Date.now() + 900_000, ...c })).toString('base64url'); return `${body}.${mac(`ctl:${body}`).toString('base64url')}` }
const listen = h => new Promise(r => { const s = createServer(h).listen(0, '127.0.0.1', () => r(s)) })
const sleep = ms => new Promise(r => setTimeout(r, ms))

const az = fakeAzura()
const azPaths = [] // every path the helper asked AzuraCast for
const site = { recs: new Map(), badSig: 0, down: false }
const procs = [], servers = []
after(() => { procs.forEach(p => p.kill()); servers.forEach(s => s.close()) })

async function start() {
  const azSrv = await listen(async (req, res) => {
    if (/\/api\/station\/[^/]+\/files$/.test(req.url)) {
      azPaths.push(req.url)
      const f = (id, title, playlists, path = `music/${title}.mp3`) => ({ unique_id: id, title, artist: 'A', length: 200, path, playlists: playlists.map(name => ({ name })) })
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify([f('s1', 'Song One', ['Rotation']), f('b1', 'Bed One', ['Beds']), f('i1', 'ID One', ['Station IDs']),
        f('r1', 'My Show', [], 'Student recordings/my-show.mp3'), f('r2', 'Old Show', ['Show archive']), f('s2', 'Song Two', [])]))
    }
    // A song that starts streaming and then breaks off halfway, like a long track over a flaky connection.
    if (/\/file\/broken-song\/play$/.test(req.url)) { res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': '100000' }); res.write(Buffer.alloc(1000)); return setTimeout(() => res.destroy(), 50) }
    if (/\/file\/slow-song\/play$/.test(req.url)) { res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': '3000' }); res.write(Buffer.alloc(1000)); setTimeout(() => res.write(Buffer.alloc(1000)), 300); return setTimeout(() => res.end(Buffer.alloc(1000)), 600) }
    const chunks = []; for await (const c of req) chunks.push(c)
    const url = `http://x${req.url}`
    const init = { method: req.method }
    if (req.method === 'POST') init.body = req.headers['content-type']?.startsWith('multipart') ? await new Request(url, { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }).formData() : Buffer.concat(chunks).toString()
    azPaths.push(req.url)
    const r = await az.fetch(url, init)
    res.writeHead(r.status, { 'content-type': 'application/json' }); res.end(r.status === 204 ? undefined : await r.text())
  })
  const siteSrv = await listen(async (req, res) => {
    let s = ''; for await (const c of req) s += c
    const nonce = req.headers['x-booth-nonce'], sig = req.headers['x-booth-sig']
    const ok = nonce && sig === mac(`attest:${nonce}`).toString('hex') && Math.abs(Date.now() - Number(nonce.split('.')[0])) < 120_000
    if (site.down) { res.writeHead(503); return res.end('{}') }
    if (!ok) { site.badSig++; res.writeHead(403); return res.end('{"error":"bad sig"}') }
    const b = JSON.parse(s)
    if (req.url === '/api/booth/recordings/start') site.recs.set(b.id, { ...b, status: 'recording' })
    if (req.url === '/api/booth/recordings/complete') Object.assign(site.recs.get(b.id), { status: 'uploaded', path: b.azuracastPath, dur: b.durationSec })
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ id: b.id, ok: true }))
  })
  servers.push(azSrv, siteSrv)
  const dir = mkdtempSync(join(tmpdir(), 'helper-http-'))
  const port = 17000 + Math.floor(Math.random() * 2000)
  const p = spawn(process.execPath, [join(here, '..', 'helper.mjs')], {
    env: {
      ...process.env, STUDIO_PC_SECRET: SECRET, HELPER_PORT: String(port), ALLOW_LOCALHOST: '1', BUTT_PATH: join(here, 'fake-butt.mjs'),
      FAKE_BUTT_STATE: join(dir, 'butt.json'), FAKE_BUTT_DIR: dir, FAKE_BUTT_RATELIMIT: '1', RECORDINGS_DIR: join(dir, 'recordings'), BOOTH_BROWSER_FILE: join(dir, 'browser.json'), BOOTH_EXIT_FLAG: join(dir, 'booth-exit.flag'), BUTT_KEEPER: '0', MAINTENANCE_FLAG: join(dir, 'maintenance.flag'),
      FFMPEG_PATH: join(here, 'fake-ffmpeg.mjs'), FFPROBE_PATH: join(here, 'fake-ffmpeg.mjs'),
      AZURACAST_URL: `http://127.0.0.1:${azSrv.address().port}`, AZURACAST_API_KEY: 'k', AZURACAST_STATION_ID: '1', AZURACAST_STATION: 'babson_radio', // the short name must win over the number
      SITE_URL: `http://127.0.0.1:${siteSrv.address().port}`, ARCHIVE_MIN_SECONDS: '5',
      UPDATE_CHECK: '0', RESTART_BUTT: '0', MIC_VOLUME_CMD: join(here, 'fake-micvol.mjs'), MIC_HOME_FILE: join(dir, 'mic-level.json'), REPO_DIR: dir, UPDATE_SCRIPT: join(dir, 'no-update.cmd'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  procs.push(p)
  let out = ''; p.stdout.on('data', d => { out += d }); p.stderr.on('data', d => { out += d })
  for (let i = 0; i < 50 && !out.includes('Studio helper on'); i++) await sleep(100)
  assert.match(out, /Studio helper on/, out)
  const base = `http://127.0.0.1:${port}`
  const call = async (path, body) => {
    const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    return { status: r.status, body: await r.json().catch(() => null), r }
  }
  return { call, base, log: () => out }
}

const skip = process.platform === 'win32' ? 'the pretend BUTT is a script, which Windows cannot run directly' : false
test('AzuraCast is asked for the station by its short name (AZURACAST_STATION), not the number', { skip }, async () => {
  const h = await start()
  await h.call('/library', { token: token({ u: 'u1', n: 'Sam', l: true, r: true }), kind: 'all' })
  const station = azPaths.filter(p => p.startsWith('/api/station/'))
  assert.ok(station.length > 0, 'the library was asked for')
  assert.ok(station.every(p => p.startsWith('/api/station/babson_radio/')), station.join(' '))
})

test('record, pause, resume, stop, listen back, save, upload to AzuraCast, tell the website', { skip }, async () => {
  const h = await start()
  const me = token({ u: 'u1', n: 'Sam Lee', r: true }), noBadge = token({ u: 'u2', n: 'Al', r: false })

  assert.equal((await h.call('/record/start', { token: noBadge })).status, 403)
  let r = await h.call('/record/start', { token: me })
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.state, 'recording')
  assert.equal((await h.call('/live/start', { token: token({ u: 'u1', n: 'Sam', l: true, r: true }) })).status, 409, 'no go-live while recording')
  assert.equal((await h.call('/record/pause', { token: me })).body.state, 'paused')
  assert.equal((await h.call('/record/resume', { token: noBadge })).status, 403, 'only the recorder resumes')
  assert.equal((await h.call('/record/resume', { token: me })).body.state, 'recording')
  r = await h.call('/record/stop', { token: me })
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.durationSec, 13) // ffprobe said 12.5
  const id = r.body.id

  r = await h.call(`/record/state?token=${encodeURIComponent(me)}`)
  assert.equal(r.body.recorder.state, 'idle'); assert.deepEqual(r.body.takes.map(t => t.id), [id]); assert.equal(r.body.canRecord, true)
  assert.deepEqual((await h.call(`/record/state?token=${encodeURIComponent(noBadge)}`)).body.takes, [], 'nobody else sees it')

  const lb = await fetch(`${h.base}/record/file/${id}?token=${encodeURIComponent(me)}`, { headers: { origin: ORIGIN, range: 'bytes=0-99' } })
  assert.equal(lb.status, 206); assert.equal((await lb.arrayBuffer()).byteLength, 100); assert.equal(lb.headers.get('content-range'), 'bytes 0-99/6000000')
  assert.equal((await fetch(`${h.base}/record/file/${id}?token=${encodeURIComponent(noBadge)}`, { headers: { origin: ORIGIN } })).status, 404)

  assert.equal((await h.call('/record/save', { token: me, id, title: '' })).status, 400)
  r = await h.call('/record/save', { token: me, id, title: 'Late Night Talk' })
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.uploads[0].phase !== 'failed', true)

  let up
  for (let i = 0; i < 60; i++) { up = (await h.call(`/record/state?token=${encodeURIComponent(me)}`)).body.uploads[0]; if (up.phase === 'uploaded') break; await sleep(250) }
  assert.equal(up.phase, 'uploaded', JSON.stringify(up) + h.log())
  const path = [...az.files.keys()][0]
  assert.match(path, /^Student recordings\/\d{4}-\d\d-\d\d_\d{4}_late_night_talk_[a-z0-9]{6}\.mp3$/)
  assert.equal(az.files.get(path).length, 6_000_000, 'both pieces joined')
  assert.equal(site.badSig, 0)
  assert.deepEqual({ status: site.recs.get(id).status, path: site.recs.get(id).path, dur: site.recs.get(id).dur, title: site.recs.get(id).title, token: site.recs.get(id).token === me },
    { status: 'uploaded', path, dur: 13, title: 'Late Night Talk', token: true })
})

test('BUTT answers one status request a second: callers in the same second share it, a refused one is retried', { skip }, async () => {
  const h = await start()
  const all = await Promise.all(Array.from({ length: 5 }, () => h.call('/status')))
  assert.deepEqual(all.map(r => r.status), [200, 200, 200, 200, 200], JSON.stringify(all.map(r => r.body)))
  await sleep(300)
  const later = await h.call('/status') // inside BUTT's one second, past the shared answer? still fine
  assert.equal(later.status, 200, JSON.stringify(later.body))
  for (let i = 0; i < 4; i++) { assert.equal((await h.call('/status')).status, 200); await sleep(600) }
})

test('a track title only reaches BUTT with the website\'s word-filter signature', { skip }, async () => {
  const h = await start()
  const host = token({ u: 'u1', n: 'Sam', l: true, r: true })
  const text = 'Artist - Clean Song'
  assert.equal((await h.call('/song', { token: host, text })).status, 400, 'unsigned')
  assert.equal((await h.call('/song', { token: host, text, cleanSig: 'f'.repeat(64) })).status, 400, 'wrong signature')
  const sig = mac(`clean:${text}`).toString('hex')
  assert.equal((await h.call('/song', { token: host, text: text + ' extra', cleanSig: sig })).status, 400, 'signature for other text')
  const ok = await h.call('/song', { token: host, text, cleanSig: sig })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
})

test('studio browser: closing needs no sign-in, opening does, and /ping reports it', { skip }, async () => {
  const h = await start()
  assert.deepEqual((await h.call('/ping')).body.browser, { open: false, layout: '', railPx: 260 })
  assert.equal((await h.call('/browser/close', {})).status, 200)
  assert.equal((await h.call('/browser/open', { url: 'https://www.youtube.com/' })).status, 401)
  assert.equal((await h.call('/browser/open', { token: token({ u: 'u1', n: 'Sam' }), url: 'javascript:alert(1)' })).status, 502)
})

test('exit panel needs an admin or E-board token (x: true); cancel works for anyone', { skip }, async () => {
  const h = await start()
  assert.equal((await h.call('/exit-booth', {})).status, 403, 'no token')
  assert.equal((await h.call('/exit-booth', { token: token({ u: 'stu', n: 'Student' }) })).status, 403, 'student')
  assert.equal((await h.call('/exit-booth', { token: token({ u: 'eb', n: 'E-board', x: true }) })).status, 200)
  assert.equal((await h.call('/exit-booth/cancel', {})).status, 200)
})

test('update: /ping reports it, /update does nothing when GitHub has nothing new (or cannot be reached)', { skip }, async () => {
  const h = await start()
  assert.equal((await h.call('/ping')).body.update.behind, 0)
  const r = await h.call('/update', {})
  assert.equal(r.status, 200)
  assert.equal(r.body.nothing, true)
  assert.notEqual((await h.call('/ping')).body.update.error, '', 'not a git repo here, so the check says why')
})

test('refuses other origins and bad tokens', { skip }, async () => {
  const h = await start()
  const r = await fetch(`${h.base}/ping`, { headers: { origin: 'https://evil.example' } })
  assert.equal(r.status, 403)
  assert.equal((await h.call('/record/start', { token: 'x.y' })).status, 401)
  assert.equal((await h.call('/record/state?token=nope')).status, 401)
})

test('a live show is archived on its own: show info (editable live) goes with the recording to the website', { skip }, async () => {
  const h = await start()
  const host = token({ u: 'u9', n: 'Pat Doe', l: true, r: true }), other = token({ u: 'u8', n: 'Kim Roe', l: false, r: true }), nobody = token({ u: 'u7', n: 'No', l: false, r: false })
  assert.equal((await h.call('/show/set', { token: nobody, title: 'x' })).status, 403)
  assert.equal((await h.call('/show/set', { token: other, title: 'Before', hosts: 'Pat, Kim' })).status, 200, 'set before going live')
  assert.equal((await h.call('/live/start', { token: host })).status, 200)
  let r = await h.call('/show/get', { token: host })
  assert.equal(r.body.onAir, true); assert.equal(r.body.title, 'Before')
  // changed during the show, by someone else
  r = await h.call('/show/set', { token: other, title: 'Friday Night Mix', hosts: ['Pat Doe', 'Kim Roe', 'pat doe'], description: 'Two hours of  songs', category: 'music', rating: 'explicit' })
  assert.deepEqual({ title: r.body.title, hosts: r.body.hosts, category: r.body.category }, { title: 'Friday Night Mix', hosts: ['Pat Doe', 'Kim Roe'], category: 'Music' })
  assert.equal((await h.call('/live/stop', { token: other })).status, 200)
  let rec
  for (let i = 0; i < 60; i++) { rec = [...site.recs.values()].find(x => x.live); if (rec?.status === 'uploaded') break; await sleep(250) }
  assert.equal(rec?.status, 'uploaded', h.log())
  assert.equal(rec.title, 'Friday Night Mix'); assert.equal(rec.token, host, "filed under the host who went live, not whoever pressed stop")
  assert.deepEqual({ hosts: rec.live.hosts, description: rec.live.description, category: rec.live.category, rating: rec.live.rating }, { hosts: ['Pat Doe', 'Kim Roe'], description: 'Two hours of songs', category: 'Music', rating: 'explicit' })
  assert.equal((await h.call('/show/get', { token: host })).body.title, '', 'the next show starts blank')
})

test('a song that breaks off mid-stream does not take the helper down (the booth used to say the helper was not running)', { skip }, async () => {
  const h = await start()
  const tok = encodeURIComponent(token({ u: 'u1', n: 'Sam', l: true, r: true }))
  const r = await fetch(`${h.base}/library/play/broken-song?token=${tok}`, { headers: { origin: ORIGIN } })
  assert.equal(r.status, 200)
  await r.arrayBuffer().catch(() => {}) // the connection is cut, which is expected
  await sleep(200)
  assert.equal((await h.call('/ping')).status, 200, h.log())
  assert.doesNotMatch(h.log(), /ERR_HTTP_HEADERS_SENT/)
  const slow = await fetch(`${h.base}/library/play/slow-song?token=${tok}`, { headers: { origin: ORIGIN } })
  assert.equal((await slow.arrayBuffer()).byteLength, 3000, 'a song keeps streaming as long as it needs')
})

test('auto level works without loopMIDI: it moves the mic level, and the page is told the meter already hears it', { skip }, async () => {
  const h = await start()
  let r = await h.call('/gain')
  assert.deepEqual(r.body, { available: true, db: 0, error: '', post: true })
  assert.equal((await h.call('/gain', { db: 3 })).status, 401, 'needs a sign-in')
  const tok = token({ u: 'u1', n: 'Sam', l: true, r: true })
  r = await h.call('/gain', { token: tok, db: 3 })
  assert.deepEqual(r.body, { db: 3, post: true })
  r = await h.call('/gain', { token: tok, db: 40 })
  assert.equal(r.body.db, 12, 'never more than 12 dB either way')
  r = await h.call('/gain', { token: tok, db: 0 })
  assert.equal(r.body.db, 0)
  await h.call('/gain', { token: tok, db: 5 })
  r = await h.call('/gain/reset', {})
  assert.deepEqual(r.body, { db: 0 }, 'back to normal on sign-out, no sign-in needed')
  assert.equal((await h.call('/gain')).body.db, 0)
})

test('All tracks is music only: no beds, station IDs or recorded shows', { skip }, async () => {
  const h = await start()
  const tok = token({ u: 'u1', n: 'Sam', l: true, r: true })
  let r = await h.call('/library', { token: tok, kind: 'all' })
  assert.deepEqual(r.body.tracks.map(t => t.title), ['Song One', 'Song Two'])
  r = await h.call('/library', { token: tok, kind: 'all', q: 'show' })
  assert.deepEqual(r.body.tracks, [], 'searching does not bring shows back either')
  r = await h.call('/library', { token: tok, kind: 'beds' })
  assert.deepEqual(r.body.tracks.map(t => t.title), ['Bed One'])
})
