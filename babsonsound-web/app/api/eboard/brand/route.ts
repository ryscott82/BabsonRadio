import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { HttpError, requireDirector } from '@/lib/server/http'

export const runtime = 'nodejs'

// The brand guidelines deck (content/brand), for E-board and Admins only. The page is /eboard/brand.
// ?f=index.html is the deck; ?f=img/<name> is one of its pictures. Only files that are really in the folder can be asked for.
const ROOT = join(process.cwd(), 'content', 'brand')
const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }

export async function GET(req: Request) {
  try {
    await requireDirector(req)
    const f = new URL(req.url).searchParams.get('f') ?? 'index.html'
    const allowed = new Set(['index.html', ...readdirSync(join(ROOT, 'img')).map(n => `img/${n}`)])
    if (!allowed.has(f)) throw new HttpError(404, 'Not found.')
    return new Response(readFileSync(join(ROOT, f)), { headers: { 'Content-Type': TYPES[f.split('.').pop() ?? ''] ?? 'application/octet-stream', 'Cache-Control': 'private, max-age=300' } })
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500
    return Response.json({ error: e instanceof HttpError ? e.message : 'Something went wrong.' }, { status, headers: { 'Cache-Control': 'no-store' } })
  }
}
