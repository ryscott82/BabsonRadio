import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireMember } from '@/lib/server/http'
import { answer, myAnswer } from '@/lib/server/trivia'

export const runtime = 'nodejs'

// POST { slot, choice }: lock in an answer. Members only. Says nothing about right or wrong until the reveal.
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireMember(req)
    const b = await readJson(req)
    try { return await answer(adminDb(), t.uid, Number(b.slot), Number(b.choice)) }
    catch (e) { throw new HttpError(400, e instanceof Error ? e.message : 'Could not save your answer.') }
  })
}

// GET ?slot=: what you picked in that round (so a reloaded phone remembers).
export async function GET(req: Request) {
  return handle(async () => {
    const t = await requireMember(req)
    const slot = Number(new URL(req.url).searchParams.get('slot'))
    return { choice: Number.isInteger(slot) ? await myAnswer(adminDb(), t.uid, slot) : null }
  })
}
