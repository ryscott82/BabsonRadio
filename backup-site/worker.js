// Cloudflare Worker for babsonradio.com. Passes every request to the real site (Vercel). If the real site is down or paused
// (error, 402 "paused", timeout), people opening a page get the small backup page instead. API calls and files are never replaced.
// Settings (Cloudflare > Workers > Settings > Variables): BACKUP_URL = https://<your-pages-project>.pages.dev   TIMEOUT_MS = 6000 (optional)
export default {
  async fetch(request, env) {
    // The backup page's own pictures and fonts live on the Pages project under /br-backup/ (the main site has nothing there, and when it is paused it answers 402 for every file).
    if (request.method === 'GET' && new URL(request.url).pathname.startsWith('/br-backup/')) return fetch(env.BACKUP_URL + new URL(request.url).pathname, { cf: { cacheTtl: 3600, cacheEverything: true } })
    const wantsPage = request.method === 'GET' && (request.headers.get('accept') || '').includes('text/html')
    if (!wantsPage) return fetch(request) // APIs, images, scripts: straight through
    const ms = Number(env.TIMEOUT_MS) || 6000
    let res = null
    try { res = await fetch(request, { signal: AbortSignal.timeout(ms) }) } catch { res = null }
    const bad = !res || res.status === 402 || res.status === 429 || res.status >= 500
    if (!bad) return res
    try {
      const b = await fetch(env.BACKUP_URL + '/', { cf: { cacheTtl: 300, cacheEverything: true } })
      return new Response(b.body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-backup-site': '1' } })
    } catch { return res || new Response('Babson Radio is taking a short break.', { status: 503 }) }
  },
}
