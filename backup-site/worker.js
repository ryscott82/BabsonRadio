// Cloudflare Worker for babsonradio.com. Passes every request to the real site (Vercel). If the real site is down or paused
// (error, 402 "paused", 429, 5xx, timeout):
//   1. if ORIGIN_BACKUP_URL is set, the same request is tried on Ryan's Mac (Cloudflare Tunnel, tools/mac-server/), pages and API calls alike;
//   2. if that is unset or the Mac does not answer well either, people opening a page get the small static backup page.
// Settings (Cloudflare > Workers > Settings > Variables):
//   BACKUP_URL = https://<your-pages-project>.pages.dev   TIMEOUT_MS = 6000 (optional)
//   ORIGIN_BACKUP_URL = https://origin-backup.babsonradio.com (optional; leave unset to turn the Mac off)   MAC_TIMEOUT_MS = 8000 (optional)
const isBad = r => !r || r.status === 402 || r.status === 429 || r.status >= 500

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const mac = env.ORIGIN_BACKUP_URL ? new URL(env.ORIGIN_BACKUP_URL) : null
    // The Mac's own hostname is in the same zone and matches the route: pass it straight through so the worker never loops.
    if (mac && url.hostname === mac.hostname) return fetch(request)
    // The backup page's own pictures and fonts live on the Pages project under /br-backup/ (the main site has nothing there, and when it is paused it answers 402 for every file).
    if (request.method === 'GET' && url.pathname.startsWith('/br-backup/')) return fetch(env.BACKUP_URL + url.pathname, { cf: { cacheTtl: 3600, cacheEverything: true } })
    const wantsPage = request.method === 'GET' && (request.headers.get('accept') || '').includes('text/html')
    if (!wantsPage && !mac) return fetch(request) // APIs, images, scripts: straight through
    // A request body can be read only once, so keep a copy for the Mac.
    const spare = mac && request.body ? request.clone() : null
    const ms = Number(env.TIMEOUT_MS) || 6000
    let res = null
    try { res = await fetch(request, wantsPage ? { signal: AbortSignal.timeout(ms) } : undefined) } catch { res = null }
    if (!isBad(res)) return res

    if (mac) {
      try {
        const src = spare || request
        const headers = new Headers(src.headers)
        headers.set('x-forwarded-host', url.host)
        headers.set('x-forwarded-proto', 'https')
        const target = new URL(url.pathname + url.search, mac)
        const m = await fetch(target, {
          method: src.method, headers, body: src.method === 'GET' || src.method === 'HEAD' ? undefined : src.body,
          redirect: 'manual', signal: AbortSignal.timeout(Number(env.MAC_TIMEOUT_MS) || 8000),
        })
        if (!isBad(m)) {
          const h = new Headers(m.headers)
          h.set('x-served-by', 'mac')
          // A redirect that names the Mac's hostname is turned back into the public one.
          const loc = h.get('location')
          if (loc) { try { const l = new URL(loc, target); if (l.hostname === mac.hostname) { l.protocol = url.protocol; l.host = url.host; h.set('location', l.toString()) } } catch { /* leave it */ } }
          return new Response(m.body, { status: m.status, statusText: m.statusText, headers: h })
        }
      } catch { /* the Mac is asleep, offline or slow: fall through */ }
    }

    if (!wantsPage) return res || new Response(JSON.stringify({ error: 'Babson Radio is taking a short break.' }), { status: 503, headers: { 'content-type': 'application/json' } })
    try {
      const b = await fetch(env.BACKUP_URL + '/', { cf: { cacheTtl: 300, cacheEverything: true } })
      return new Response(b.body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-backup-site': '1' } })
    } catch { return res || new Response('Babson Radio is taking a short break.', { status: 503 }) }
  },
}
