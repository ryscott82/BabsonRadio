'use client'

import { INSTAGRAM_READY } from '@/lib/instagramPost'
import { Card, Page, btn, btnGhost } from '@/components/paper/kit'
import Link from 'next/link'

/**
 * Posting to Instagram and Stories from the site. A placeholder for now: it waits for the marketing team to set up an Instagram Business or Creator
 * account. When it is ready the plan is Stories on the main Babson Sound account with a "Radio" highlight. lib/instagramPost.ts is the hook.
 */
export default function InstagramPanel() {
  return (
    <Page title="Instagram" sub="Coming soon">
      <Card title="Posting from here is not on yet">
        <p className="text-lg max-w-3xl">Soon you will send a poster or an upcoming show straight to Instagram or to Stories with one button. It needs an Instagram Business or Creator account for Babson Sound first, which the marketing team is setting up.</p>
        <p className="text-lg max-w-3xl">The plan: Stories on the main Babson Sound account, saved to a highlight called Radio.</p>
        <p className="text-lg max-w-3xl">Until then, make the poster, download it, and post it from the Instagram app.</p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link href="/admin/poster-maker" className={btn}>Open the poster maker</Link>
          <button type="button" disabled={!INSTAGRAM_READY} className={btnGhost}>Post to Instagram</button>
        </div>
      </Card>
    </Page>
  )
}
