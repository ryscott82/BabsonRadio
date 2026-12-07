'use client'

import Link from 'next/link'
import { INSTAGRAM_READY } from '@/lib/instagramPost'

/**
 * Posting to Instagram and Stories from the site. A placeholder for now: it waits for the marketing team to set up an Instagram Business or Creator
 * account. When it is ready the plan is Stories on the main Babson Sound account with a "Radio" highlight. lib/instagramPost.ts is the hook.
 */
export default function InstagramPanel() {
  return (
    <div className="px-5 lg:px-8 py-6 space-y-5 max-w-3xl">
      <h1 className="text-4xl font-light leading-tight">Instagram</h1>
      <section className="ops-card p-5 space-y-3">
        <h2 className="text-2xl font-light">Posting from here is not on yet</h2>
        <p className="text-base">Soon you will be able to send a poster or an upcoming show straight to Instagram or to Stories, with one button. It needs an Instagram Business or Creator account for Babson Sound first, which the marketing team is setting up.</p>
        <p className="text-base">The plan: Stories on the main Babson Sound account, saved to a highlight called Radio.</p>
        <p className="text-base">Until then, make the poster and download it, then post it from the Instagram app.</p>
        <Link href="/admin/poster-maker" className="ops-btn inline-flex items-center px-5 min-h-11 no-underline">Open the poster maker</Link>
        <button type="button" disabled={!INSTAGRAM_READY} className="ops-btn block px-5 min-h-11 disabled:opacity-50">Post to Instagram</button>
      </section>
    </div>
  )
}
