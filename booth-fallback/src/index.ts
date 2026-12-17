// Booth fallback Worker for babsonradio.com. Routes: babsonradio.com/api/booth/* and babsonradio.com/api/words/check (and www.).
// Every request goes to the real site first, unchanged. Only if that fails (402, 429 platform page, 5xx, no answer, or slower than ORIGIN_TIMEOUT_MS)
// is it answered here, from Firestore, with the same shapes. Normal traffic costs one fetch and a path check.
import { findAll } from '../../babsonsound-web/lib/wordFilterCore.ts'
import { fallbackReason, mayReplay, routeKey, type OriginResult } from './decide.ts'
import { Fs } from './firestore.ts'
import { HttpError, errorResponse } from './http.ts'
import { ROUTES, type Ctx, type Env } from './routes.ts'

// Built while the Worker starts (not billed to a request's 10 ms): the blocked-word lists take about 9 ms to set up the first time they are used.
findAll('warm up')

const log = (o: Record<string, unknown>) => console.log(JSON.stringify(o))

export async function handle(req: Request, env: Env, fetcher: typeof fetch = (...a) => fetch(...a), now = Date.now(), fsFor?: (env: Env) => Fs): Promise<Response> {
  const key = routeKey(req.method, req.url)
  const handler = key ? ROUTES[key] : undefined
  if (!key || !handler) return fetcher(req) // not a booth route: straight to the site
  const route = key.split(' ')[1]
  const forced = env.FORCE_FALLBACK === '1'
  // The body is read once so it can be sent to the origin and, if that fails, answered here.
  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer()
  const copy = () => new Request(req.url, { method: req.method, headers: req.headers, body: body ? body.slice(0) : undefined })

  let origin: Response | null = null
  const result: OriginResult = { status: 0 }
  if (!forced) {
    const ms = Number(env.ORIGIN_TIMEOUT_MS) || 6000
    try {
      origin = await fetcher(copy(), { signal: AbortSignal.timeout(ms) })
      result.status = origin.status; result.contentType = origin.headers.get('content-type') ?? ''
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
      result.timedOut = timedOut; result.networkError = !timedOut
    }
  }
  const reason = fallbackReason(result, forced)
  if (!reason) return origin!
  if (!mayReplay(key, reason)) {
    log({ fallback: false, route, reason, note: 'not replayed' })
    return origin ?? errorResponse(503, 'The site is slow right now. Try again in a moment.', 'BR-SRV-008')
  }
  log({ fallback: true, route, reason })
  try {
    const fs = fsFor ? fsFor(env) : new Fs(env)
    const ctx: Ctx = { env, fs, req: copy(), now, project: env.FIREBASE_PROJECT_ID || fs.project, fetcher }
    return await handler(ctx)
  } catch (e) {
    if (e instanceof HttpError) return errorResponse(e.status, e.message, e.code)
    log({ fallbackError: true, route, message: e instanceof Error ? e.message.slice(0, 120) : 'error' })
    return origin ?? errorResponse(500, 'Something went wrong on our end.', 'BR-SRV-000')
  }
}

export default { fetch: (req: Request, env: Env) => handle(req, env) }
