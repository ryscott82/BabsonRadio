'use client'

import Link from 'next/link'
import PortalSearch from '@/components/portal/PortalSearch'
import { useAuth } from '@/contexts/AuthContext'
import ImportantNotes from '@/components/portal/ImportantNotes'
import { Card, Page, Tile, field } from '@/components/paper/kit'

/** The BabsonARTS Radio Portal home: find someone first, then the things you do most. */
export default function ArtsHome() {
  const { isAdmin } = useAuth()
  return (
    <Page title="Who are you looking for?" sub="BabsonARTS Radio Portal">
      <PortalSearch portal="arts" isAdmin={isAdmin} />
      <ImportantNotes href="/arts/notes" />
      <Link href="/arts/people" className={`pp block ${field} flex items-center text-[#6b7a70] no-underline`}>Search a name</Link>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Tile href="/arts/people" tone="green" title="People" text="Training, permissions and each person's page" />
        <Tile href="/arts/bans" title="Strikes and bans" text="Give, confirm or review. No note needed" />
        <Tile href="/arts/quiet-hours" title="Quiet hours" text="Edit the keep-it-low times" />
        <Tile href="/arts/notes" title="Notes for the e-board" text="Write or pin a note" />
        <Tile href="/admin/poster-maker" title="Poster maker" text="Make and publish a poster" />
        <Tile href="/arts/staff" title="Staff" text="Add BabsonARTS, E-board or Admin" />
      </div>
      <Card title="Training and the quiz">
        <p className="text-lg">Check people in and certify them, or edit the quiz questions.</p>
        <div className="flex gap-4 pt-1"><Link href="/admin/training" className="pp underline text-[#0f5233] text-lg">Training</Link><Link href="/admin/quiz" className="pp underline text-[#0f5233] text-lg">Training quiz</Link></div>
      </Card>
    </Page>
  )
}
