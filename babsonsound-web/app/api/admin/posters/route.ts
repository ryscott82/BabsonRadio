import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requirePeopleStaff, str } from '@/lib/server/http'
import { checkImageRef, deleteImage } from '@/lib/server/images'
import { cleanPosterInput, MAX_STATION_POSTERS, visibleStationPosters, type StationPoster } from '@/lib/stationPosters'

export const runtime = 'nodejs'

// Station posters (collection `stationPosters`). E-board and Admins: the same rule as the schedule and events.
// The picture is uploaded first through /api/images (scope "slot"), then published here with its {imageUrl, imagePath}.
const list = async () => {
  const snap = await adminDb().collection('stationPosters').orderBy('createdAt', 'desc').limit(60).get()
  const all: StationPoster[] = snap.docs.map(d => ({
    id: d.id, title: String(d.get('title') ?? ''), imageUrl: String(d.get('imageUrl') ?? ''), ar: Number(d.get('ar')) || 1.25,
    createdAt: Number(d.get('createdAt')) || 0, expiresAt: Number(d.get('expiresAt')) || 0, active: d.get('active') === true,
  }))
  const showing = new Set(visibleStationPosters(all).map(p => p.id))
  return { posters: all.map(p => ({ ...p, showing: showing.has(p.id), by: undefined })), max: MAX_STATION_POSTERS }
}

export async function GET(req: Request) {
  return handle(async () => { await requirePeopleStaff(req); return list() })
}

export async function POST(req: Request) {
  return handle(async () => {
    const t = await requirePeopleStaff(req)
    const b = await readJson(req)
    const db = adminDb()
    if (b.action === 'remove') {
      const ref = db.collection('stationPosters').doc(str(b.id, 100))
      const old = await ref.get()
      if (old.exists) { await deleteImage(old.get('imagePath')); await ref.delete() }
      return list()
    }
    if (b.action === 'hide' || b.action === 'show') {
      await db.collection('stationPosters').doc(str(b.id, 100)).update({ active: b.action === 'show' })
      return list()
    }
    // publish
    const clean = cleanPosterInput(b)
    if ('error' in clean) throw new HttpError(400, clean.error)
    const img = checkImageRef(t.uid, b.imageUrl, b.imagePath)
    if (!img) throw new HttpError(400, 'The poster picture did not upload. Try publishing again.')
    await db.collection('stationPosters').add({ ...clean, ...img, active: true, createdAt: Date.now(), createdBy: t.uid })
    return list()
  })
}
