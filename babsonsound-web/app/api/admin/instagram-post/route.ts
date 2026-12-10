import { HttpError, handle, readJson, requirePeopleStaff, str } from '@/lib/server/http'
import { checkImageRef } from '@/lib/server/images'
import { INSTAGRAM_READY, postToInstagram } from '@/lib/instagramPost'

export const runtime = 'nodejs'

// Publish to Instagram from the poster maker. E-board, BabsonARTS and Admins, the same rule as the poster maker itself.
// Until the Business or Creator account and the Meta app are connected (INSTAGRAM_READY in lib/instagramPost.ts) nothing is sent anywhere:
// GET says whether it is connected, and POST answers "not connected yet" without calling Instagram.
export async function GET(req: Request) {
  return handle(async () => { await requirePeopleStaff(req); return { ready: INSTAGRAM_READY } })
}

export async function POST(req: Request) {
  return handle(async () => {
    const t = await requirePeopleStaff(req)
    const b = await readJson(req)
    const kind = b.kind === 'story' ? 'story' : b.kind === 'post' ? 'post' : null
    if (!kind) throw new HttpError(400, 'Choose a post or a story. Print posters cannot go to Instagram.')
    if (!INSTAGRAM_READY) return { ok: false, reason: 'not-configured' }
    const img = checkImageRef(t.uid, b.imageUrl, b.imagePath)
    if (!img) throw new HttpError(400, 'The picture did not upload. Try again.')
    return postToInstagram({ kind, imageUrl: img.imageUrl, caption: str(b.caption, 2200) })
  })
}
