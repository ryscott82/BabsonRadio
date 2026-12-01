import { adminDb } from '@/lib/server/admin'
import { HttpError, handle, readJson, requireRadioTrained, str } from '@/lib/server/http'
import { addHostQuestion, deleteHostQuestion, myHostQuestions } from '@/lib/server/trivia'

export const runtime = 'nodejs'

// Hosts (radio-trained members) write trivia questions for their own show. While that show is on air, every second round is one of them.
export async function GET(req: Request) {
  return handle(async () => ({ questions: await myHostQuestions(adminDb(), (await requireRadioTrained(req)).uid) }))
}

// POST { showTitle, q, a: [right, wrong, wrong, wrong] }
export async function POST(req: Request) {
  return handle(async () => {
    const t = await requireRadioTrained(req)
    const b = await readJson(req)
    try { return await addHostQuestion(adminDb(), t.uid, { q: b.q, a: b.a, showTitle: b.showTitle }) }
    catch (e) { throw new HttpError(400, e instanceof Error ? e.message : 'Could not save the question.') }
  })
}

// DELETE { id }
export async function DELETE(req: Request) {
  return handle(async () => {
    const t = await requireRadioTrained(req)
    const b = await readJson(req)
    try { await deleteHostQuestion(adminDb(), t.uid, str(b.id, 40)); return { ok: true } }
    catch (e) { throw new HttpError(404, e instanceof Error ? e.message : 'That question was not found.') }
  })
}
