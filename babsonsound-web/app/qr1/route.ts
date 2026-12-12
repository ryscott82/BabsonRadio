import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { qrDoc } from '@/lib/server/qrRedirect'
import { cleanEventCode, qrDestination, QR_DEFAULT_TARGET } from '@/lib/qrRedirect'

export const runtime = 'nodejs'

// babsonradio.com/qr1: where every print poster's QR code points. Staff repoint it from the poster maker (/api/admin/qr).
// /qr1?e=<event code> goes to that event's own address when it has one, and counts the scan in qrScans/{code}. Never cached, so a repoint is instant.
export async function GET(req: Request) {
  const code = cleanEventCode(new URL(req.url).searchParams.get('e'))
  let dest = QR_DEFAULT_TARGET
  try {
    const db = adminDb()
    dest = qrDestination(await qrDoc(db), code)
    if (code) void db.collection('qrScans').doc(code).set({ count: FieldValue.increment(1), lastAt: Timestamp.now() }, { merge: true }).catch(() => {})
  } catch (e) { console.error('[qr1]', e) } // a broken lookup still lands people on the events page
  return new Response(null, { status: 302, headers: { Location: dest, 'Cache-Control': 'no-store' } })
}
