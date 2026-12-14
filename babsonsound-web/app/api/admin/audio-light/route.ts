import { adminDb } from '@/lib/server/admin'
import { handle, readJson, requireAdmin } from '@/lib/server/http'
import { readAudioLight, saveAudioLight } from '@/lib/server/audioLight'

export const runtime = 'nodejs'

// Admin > Audio and lighting: read and save the tuning (every value is clamped to its range before it is stored).
export async function GET(req: Request) {
  return handle(async () => { await requireAdmin(req); return readAudioLight(adminDb()) })
}
export async function POST(req: Request) {
  return handle(async () => {
    const a = await requireAdmin(req)
    return saveAudioLight(adminDb(), await readJson(req), a.email ?? a.uid)
  })
}
