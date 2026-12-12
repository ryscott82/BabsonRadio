import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireAdmin } from '@/lib/server/http'
import { mailStats } from '@/lib/server/mailGuard'
import { loadOverrides, resetMailConfig } from '@/lib/server/mailConfig'
import { TEMPLATE_BY_KEY } from '@/lib/mailTemplateDefs'
import { cleanOverride } from '@/lib/mailTemplates'

export const runtime = 'nodejs'

// The email Settings page (Admin > Advanced > Email). The template list itself is in code (lib/mailTemplateDefs.ts), so this only returns
// the staff edits and the send counts. Shape of the data: EMAIL_TEMPLATES_FIRESTORE.md.
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin(req)
    const db = adminDb()
    resetMailConfig() // the page should always show what is stored now, not a 60 second old copy
    const [stats, overrides] = await Promise.all([mailStats(db), loadOverrides(db)])
    return { stats, overrides: Object.fromEntries(overrides) }
  }, { 'Cache-Control': 'no-store' })
}

// { key, enabled?, subject?, headline?, body?, buttonLabel? }  an empty text goes back to the default
// { key, reset: true }                                          drops every edit for that email
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireAdmin(req)
    const b = await readJson(req)
    const def = TEMPLATE_BY_KEY.get(String(b.key ?? ''))
    if (!def) throw new HttpError(404, 'No such email.')
    const ref = adminDb().collection('mailTemplates').doc(def.key)
    if (b.reset === true) { await ref.delete() } else {
      const { key: _k, ...fields } = b
      void _k
      const c = cleanOverride(def, fields)
      if (!c.ok) throw new HttpError(400, c.error)
      const data: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(c.value)) data[k] = v === '' ? FieldValue.delete() : v
      if (!Object.keys(data).length) throw new HttpError(400, 'Nothing to save.')
      await ref.set({ ...data, updatedAt: Timestamp.now(), updatedBy: t.uid }, { merge: true })
    }
    resetMailConfig()
    return { ok: true }
  }, { 'Cache-Control': 'no-store' })
}
