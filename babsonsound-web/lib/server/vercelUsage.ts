import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { parseCharges } from '../vercelBilling'
import { etDate } from '../serverUsage'
import { addUsage, editUsage } from './serverUsage'

// Pulls this month's usage straight from Vercel so nobody has to type it. Setup (Vercel env vars):
//   VERCEL_API_TOKEN  a token from Vercel > Account Settings > Tokens, scoped to this team
//   VERCEL_TEAM_ID    the team id (Settings > General), optional for a personal account
// Uses GET /v1/billing/charges. Not yet confirmed that Hobby teams can read it; if Vercel refuses, the page keeps working with typed numbers.
export const vercelConfigured = () => !!process.env.VERCEL_API_TOKEN

export async function pullFromVercel(db: Firestore, by = 'vercel', now = Date.now()): Promise<{ ok: true; date: string; activeCpuHours: number | null } | { ok: false; error: string }> {
  if (!vercelConfigured()) return { ok: false, error: 'Vercel is not connected (VERCEL_API_TOKEN).' }
  const from = new Date(now - 45 * 86_400_000).toISOString(), to = new Date(now + 86_400_000).toISOString()
  const team = process.env.VERCEL_TEAM_ID ? `&teamId=${encodeURIComponent(process.env.VERCEL_TEAM_ID)}` : ''
  const res = await fetch(`https://api.vercel.com/v1/billing/charges?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${team}`, {
    headers: { Authorization: `Bearer ${process.env.VERCEL_API_TOKEN}` }, signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) return { ok: false, error: `Vercel said ${res.status}. ${res.status === 403 || res.status === 401 ? 'Check the token and that its team can read billing.' : 'Try again later.'}` }
  const r = parseCharges(await res.text())
  if (!r) return { ok: false, error: 'Vercel returned no usage yet.' }
  const date = etDate(now)
  const body = { date, activeCpuHours: r.activeCpuHours, edgeRequests: r.edgeRequests, functionInvocations: r.functionInvocations, fastDataTransferGB: r.fastDataTransferGB, note: 'Pulled from Vercel' }
  // One automatic reading per day: update today's if it is there.
  const today = await db.collection('serverUsage').where('date', '==', date).where('enteredBy', '==', by).limit(1).get()
  const w = today.docs[0] ? await editUsage(db, today.docs[0].id, body, by, now) : await addUsage(db, body, by, now)
  return w.ok ? { ok: true, date, activeCpuHours: r.activeCpuHours } : { ok: false, error: w.error }
}
