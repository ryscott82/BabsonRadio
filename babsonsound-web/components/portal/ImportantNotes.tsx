'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { apiGet } from '@/lib/auth'
import { importantNotes, type StaffNote } from '@/lib/staffNotes'

/** Important notes for the e-board, as a yellow strip at the top of the home. One read when the page opens; renders nothing when there are none. */
export default function ImportantNotes({ href = '/eboard/notes' }: { href?: string }) {
  const [notes, setNotes] = useState<StaffNote[]>([])
  useEffect(() => { apiGet<{ notes: StaffNote[] }>('/api/portal/notes').then(r => setNotes(importantNotes(r.notes, Date.now()).slice(0, 3))).catch(() => {}) }, [])
  if (!notes.length) return null
  return (
    <section aria-label="Important notes" className="rounded-[14px] border border-[#e3cf8f] bg-[#fff3cf] px-5 py-3 space-y-1">
      {notes.map(n => <p key={n.id} className="text-lg"><span className="font-semibold">{n.byName}:</span> {n.text}</p>)}
      <Link href={href} className="pp text-base underline text-[#6b4e00]">All notes</Link>
    </section>
  )
}
