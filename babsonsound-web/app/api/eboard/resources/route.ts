import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { HttpError, requireDirector } from '@/lib/server/http'

export const runtime = 'nodejs'

// The E-board training deck (as slide pictures) and the cheat sheet, for E-board and Admins only. The page is /eboard/resources.
// No ?f lists the files; ?f=<name> serves one. Only files that are really in the folder can be asked for.
const ROOT = join(process.cwd(), 'content', 'eboard-training')
const TYPES: Record<string, string> = { jpg: 'image/jpeg', pdf: 'application/pdf' }

export async function GET(req: Request) {
  try {
    await requireDirector(req)
    const names = readdirSync(ROOT).filter(n => /\.(jpg|pdf)$/.test(n))
    const f = new URL(req.url).searchParams.get('f')
    if (!f) return Response.json({ slides: names.filter(n => n.startsWith('slide-')).sort(), sheet: names.find(n => n.endsWith('.pdf')) ?? null }, { headers: { 'Cache-Control': 'no-store' } })
    if (!names.includes(f)) throw new HttpError(404, 'Not found.')
    return new Response(readFileSync(join(ROOT, f)), { headers: { 'Content-Type': TYPES[f.split('.').pop() ?? ''] ?? 'application/octet-stream', 'Cache-Control': 'private, max-age=300' } })
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500
    return Response.json({ error: e instanceof HttpError ? e.message : 'Something went wrong.' }, { status, headers: { 'Cache-Control': 'no-store' } })
  }
}
