'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { apiGet } from '@/lib/auth'
import { importantNotes, type StaffNote } from '@/lib/staffNotes'

/** Important notes for the e-board, at the top of the overview. One read when the page opens; renders nothing when there are none. */
export default function ImportantNotes({ href = '/eboard/notes' }: { href?: string }) {
  const [notes, setNotes] = useState<StaffNote[]>([])
  useEffect(() => { apiGet<{ notes: StaffNote[] }>('/api/portal/notes').then(r => setNotes(importantNotes(r.notes, Date.now()).slice(0, 3))).catch(() => {}) }, [])
  if (!notes.length) return null
  return (
    <section aria-label="Important notes" className="ops-card p-4 space-y-2 shrink-0">
      <h2 className="text-2xl font-light">Important notes</h2>
      <ul className="space-y-1">{notes.map(n => <li key={n.id} className="text-base"><span className="font-semibold">{n.byName}:</span> {n.text}</li>)}</ul>
      <Link href={href} className="text-base underline underline-offset-2">All notes</Link>
    </section>
  )
}
