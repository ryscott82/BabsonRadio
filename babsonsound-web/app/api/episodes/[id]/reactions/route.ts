import { FieldValue } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireMember, str } from '@/lib/server/http'
import { EMOJIS } from '@/lib/server/live'
import { EMOJI_CHOICES } from '@/lib/profile'
import { EARNED_EMOJIS, emojisFor } from '@/lib/server/earnedEmojis'
import { themedEmojis } from '@/lib/server/easterEggs'
import { reactionsLocked } from '@/lib/server/cpuBudget'
import { stepOf } from '@/lib/episodeReactions'

export const runtime = 'nodejs'

// Reactions on a recorded show (lib/episodeReactions.ts).
//  GET: { marks } so the page can rain them at the right moments. Cached briefly: it is the same for everybody.
//  POST { emoji, at }: saves one at second `at` of the show and adds it to every host's total.
const ID = /^[A-Za-z0-9_-]{1,100}$/
const sent = new Map<string, number[]>()

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = (await ctx.params).id
    if (!ID.test(id)) throw new HttpError(400, 'Bad episode.')
    const d = await adminDb().collection('episodeRx').doc(id).get()
    return { marks: d.get('marks') ?? {}, counts: d.get('counts') ?? {} }
  }, { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' })
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    if (await reactionsLocked()) return { ok: true, paused: true }
    const t = await requireMember(req)
    const id = (await ctx.params).id
    if (!ID.test(id)) throw new HttpError(400, 'Bad episode.')
    const b = await readJson(req)
    const emoji = str(b.emoji, 24)
    const at = Number(b.at)
    if (!Number.isFinite(at) || at < 0 || at > 24 * 3600) throw new HttpError(400, 'Bad time.')
    const db = adminDb()
    const earned = (EARNED_EMOJIS as readonly string[]).includes(emoji)
    if (!(EMOJIS as readonly string[]).includes(emoji) && !(EMOJI_CHOICES as readonly string[]).includes(emoji) && !earned && !(await themedEmojis(db)).has(emoji)) throw new HttpError(400, 'Pick one of the reactions.')
    if (earned && !(await emojisFor(db, t.uid)).includes(emoji)) throw new HttpError(400, 'Pick one of the reactions.')
    const now = Date.now()
    const recent = (sent.get(t.uid) ?? []).filter(x => now - x < 60_000)
    if (recent.length >= 20 || (recent.length && now - recent[recent.length - 1] < 800)) throw new HttpError(429, 'Easy there, try again in a second.')
    sent.set(t.uid, [...recent, now])
    if (sent.size > 5000) sent.clear()

    const ep = await db.collection('episodes').doc(id).get()
    if (!ep.exists) throw new HttpError(404, 'Episode not found.', 'BR-EPI-001')
    const hosts = ((ep.get('hostUids') as string[] | undefined) ?? []).map(String).filter(u => u !== t.uid) // your own reactions don't count for you
    const batch = db.batch()
    batch.set(db.collection('episodeRx').doc(id), {
      counts: { [emoji]: FieldValue.increment(1) }, marks: { [String(stepOf(at))]: { [emoji]: FieldValue.increment(1) } }, updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true })
    for (const h of hosts.slice(0, 8)) batch.set(db.collection('users').doc(h), { showReactions: FieldValue.increment(1) }, { merge: true })
    await batch.commit()
    return { ok: true }
  }, undefined, 'reactions')
}
