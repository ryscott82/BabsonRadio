'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, apiGet } from '@/lib/auth'
import { roleLabel } from '@/lib/roleLabel'
import { Avatar, Card, Chip, ErrorLine, Page, Skeleton, Tile, field, btn, btnGhost } from '@/components/paper/kit'
import { SECTION_CARDS } from '@/lib/portals'

interface Person { id: string; name: string; gradYear: string; level: string; studioTrained: boolean; radioTrained: boolean; standing: string }

/**
 * People: search first. Each row is a person with their standing and two training switches; the name opens their page (shows, strikes, training).
 * Staff roles (BabsonARTS, E-board, Admin) are not set here: BabsonARTS and Admins add those on the Staff page.
 */
export default function PeoplePanel({ home }: { home: 'eboard' | 'arts' }) {
  const [people, setPeople] = useState<Person[] | null>(null)
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const load = useCallback(() => { apiGet<{ people: Person[] }>('/api/portal/people').then(r => setPeople(r.people)).catch(e => { setErr(e instanceof Error ? e.message : 'Could not load.'); setPeople([]) }) }, [])
  useEffect(() => { queueMicrotask(load) }, [load])
  const shown = useMemo(() => (people ?? []).filter(p => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 60), [people, q])

  async function toggle(p: Person, key: 'studioTrained' | 'radioTrained') {
    setErr(''); setBusy(`${p.id}${key}`)
    try { await api('/api/portal/people', { uid: p.id, [key]: !p[key] }); load() } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.') }
    setBusy('')
  }
  const tools = home === 'eboard' ? SECTION_CARDS.people : []

  return (
    <Page title="People" sub="Find a member, see their history, set their training">
      <input type="search" className={field} value={q} onChange={e => setQ(e.target.value)} placeholder="Who are you looking for? Start typing a name" aria-label="Find a member" />
      {err && <ErrorLine>{err}</ErrorLine>}
      {!people ? <Skeleton h={200} /> : (
        <Card>
          {shown.length === 0 && <p className="text-lg">No one matches.</p>}
          <ul className="divide-y divide-[#ece5d3]">
            {shown.map(p => (
              <li key={p.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Avatar name={p.name} />
                <div className="flex-1 min-w-[12rem]">
                  <Link href={`/admin/users/${p.id}`} className="pp text-xl text-[#1f2a24] hover:underline">{p.name}</Link>
                  <p className="text-base opacity-75">{roleLabel(p.level)}{p.gradYear ? ` · Class of ${p.gradYear}` : ''}</p>
                </div>
                {p.standing && <Chip tone="bad">{p.standing}</Chip>}
                {(['studioTrained', 'radioTrained'] as const).map(k => (
                  <button key={k} type="button" aria-pressed={p[k]} disabled={busy === `${p.id}${k}`} onClick={() => toggle(p, k)} className={p[k] ? btn : btnGhost}>
                    {k === 'studioTrained' ? 'Studio trained' : 'Radio trained'}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {tools.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{tools.map(l => <Tile key={l.href} href={l.href} title={l.title} text={l.text} />)}</div>
      )}
    </Page>
  )
}
