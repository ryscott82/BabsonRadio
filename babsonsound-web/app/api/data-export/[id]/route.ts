import { adminDb } from '@/lib/server/admin'
import { readExportFile } from '@/lib/server/dataExport'

export const runtime = 'nodejs'

// The link in the "your data is ready" email. The long secret in ?t= is the only key, so there is no sign-in. Works for 30 days.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const token = new URL(req.url).searchParams.get('t') ?? ''
  const file = await readExportFile(adminDb(), id, token).catch(() => null)
  if (!file) return new Response('This link has expired or is not valid. You can ask for a new one in Profile > Privacy.', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return new Response(new Uint8Array(file), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="babson-radio-my-data.json"', 'Cache-Control': 'no-store' } })
}
