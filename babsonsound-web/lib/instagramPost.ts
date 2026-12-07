// The hook for posting to Instagram and Stories from the site. Parked until marketing sets up a Business or Creator account.
// Plan when it is revived: Stories on the main Babson Sound account, kept in a highlight called "Radio". Nothing here calls Instagram yet.

export const INSTAGRAM_READY = false

export interface InstagramPost { kind: 'story' | 'post'; imageUrl: string; caption?: string }
export type InstagramResult = { ok: true } | { ok: false; reason: 'not-configured' }

/** Sends a poster or an upcoming show to Instagram. Until the account is connected it does nothing and says so. */
export async function postToInstagram(_post: InstagramPost): Promise<InstagramResult> {
  void _post
  return INSTAGRAM_READY ? { ok: true } : { ok: false, reason: 'not-configured' }
}
