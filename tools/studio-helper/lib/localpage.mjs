// The studio PC's own copy of the booth page. The helper serves the page, its code and every picture and font from www/ (made by
// babsonsound-web/scripts/booth-local.sh and updated with the helper), so the panel keeps all its buttons when the website is down.
//  - GET /booth: the page. Its code was built with a stand-in for the public Firebase web key (KEY_STANDIN); the helper puts in the real
//    one from its .env as it sends that file, so signing in is Firebase, the same as on the website.
//  - GET any other file under www/ (/_next/..., /booth-es2/..., /booth/door-qr.svg).
//  - /api/...: passed on, server to server, to the website (SITE_URL). When the website's server is down, babsonradio.com's Cloudflare
//    Worker answers the booth's routes instead (see claude/booth_fallback_worker_prompt.md), so the page never needs to know.
// Only the page itself may use these (same origin): another website open in the kiosk can't read through them.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
}

/** The file under www/ for a page address, or null. /booth is the page; anything that tries to climb out of www/ is refused. */
export function fileFor(www, pathname) {
  let p
  try { p = decodeURIComponent(pathname) } catch { return null }
  if (p === '/booth' || p === '/booth/') p = '/booth.html'
  if (p.includes('\0')) return null
  const full = normalize(join(www, p))
  if (!full.startsWith(normalize(www + sep))) return null
  return full
}

/** Is this request from the page the helper served (same origin)? Chrome sends Origin on POST and Sec-Fetch-Site on every fetch. */
export function fromLocalPage(headers, port) {
  const origin = headers.origin || ''
  if (origin) return origin === `http://127.0.0.1:${port}` || origin === `http://localhost:${port}`
  return headers['sec-fetch-site'] === 'same-origin' || headers['sec-fetch-site'] === 'none'
}

/** The public Firebase web config from the helper's .env (FIREBASE_API_KEY is the website's public web key). */
export function firebaseConfig(env) {
  const projectId = env.FIREBASE_PROJECT_ID || 'babson-radio'
  return { apiKey: env.FIREBASE_API_KEY || '', authDomain: env.FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`, projectId }
}

/** What scripts/booth-local.sh builds the page with in place of the Firebase web key. */
export const KEY_STANDIN = 'from-the-helper'

/** A code file with the real Firebase web key in place of the stand-in. */
export function withKey(text, cfg) {
  return text.includes(KEY_STANDIN) ? text.split(KEY_STANDIN).join(cfg.apiKey) : text
}

/** Sends a file from www/ (the page with the config in it). False when there is no such file. */
export function serveFile(www, pathname, res, cfg) {
  const file = fileFor(www, pathname)
  if (!file || !existsSync(file) || !statSync(file).isFile()) return false
  const ext = extname(file).toLowerCase()
  const immutable = pathname.startsWith('/_next/static/')
  const h = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache', 'x-content-type-options': 'nosniff' }
  if (file.endsWith('booth.html')) {
    // The microphone (level meter) is allowed on this page only.
    res.writeHead(200, { ...h, 'permissions-policy': 'camera=(), microphone=(self), geolocation=()' })
    res.end(readFileSync(file))
    return true
  }
  if (ext === '.js') {
    let text = cache.get(file)
    if (text === undefined) { text = withKey(readFileSync(file, 'utf8'), cfg); cache.set(file, text) }
    res.writeHead(200, h)
    res.end(text)
    return true
  }
  res.writeHead(200, { ...h, 'content-length': statSync(file).size })
  createReadStream(file).pipe(res)
  return true
}

const cache = new Map()

const PASS = ['authorization', 'content-type', 'accept', 'x-booth-nonce', 'x-booth-sig']

/** Passes an /api call on to the website and the answer back. Errors come back in the shape the page already shows. */
export async function proxy(req, res, siteUrl, fetchFn = fetch) {
  const chunks = []
  let size = 0
  for await (const c of req) { size += c.length; if (size > 2_000_000) { res.writeHead(413, { 'content-type': 'application/json' }); return res.end('{"error":"Too big."}') }; chunks.push(c) }
  const headers = {}
  for (const k of PASS) if (req.headers[k]) headers[k] = req.headers[k]
  let up
  try {
    up = await fetchFn(siteUrl + req.url, {
      method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks), redirect: 'manual', signal: AbortSignal.timeout(25_000),
    })
  } catch {
    res.writeHead(502, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    return res.end(JSON.stringify({ error: "Can't reach babsonradio.com. Check the studio PC's internet.", code: 'BR-BTH-005' }))
  }
  const body = Buffer.from(await up.arrayBuffer())
  res.writeHead(up.status, { 'content-type': up.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' })
  res.end(body)
}
