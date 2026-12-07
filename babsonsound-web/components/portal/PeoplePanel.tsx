'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, apiGet } from '@/lib/auth'
import { roleLabel } from '@/lib/roleLabel'

interface Person { id: string; name: string; gradYear: string; level: string; studioTrained: boolean; radioTrained: boolean; standing: string }

/**
 * People and permissions: every member with their training badges and standing. Set the studio and radio badges here, and open a person's history.
 * Staff roles (BabsonARTS, E-board, Admin) are NOT set here; BabsonARTS and Admins add those from the Staff page.
 */
export default function PeoplePanel({ staffHref }: { staffHref?: string }) {
  const [people, setPeople] = useState<Person[] | null>(null)
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const load = useCallback(() => { apiGet<{ people: Person[] }>('/api/portal/people').then(r => setPeople(r.people)).catch(e => { setErr(e instanceof Error ? e.message : 'Could not load.'); setPeople([]) }) }, [])
  useEffect(() => { queueMicrotask(load) }, [load])
  const shown = useMemo(() => (people ?? []).filter(p => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 100), [people, q])

  async function toggle(p: Person, key: 'studioTrained' | 'radioTrained') {
    setErr(''); setBusy(`${p.id}${key}`)
    try { await api('/api/portal/people', { uid: p.id, [key]: !p[key] }); load() } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.') }
    setBusy('')
  }

  return (
    <div className="px-5 lg:px-8 py-6 space-y-5 max-w-5xl">
      <h1 className="text-4xl font-light leading-tight">People and permissions</h1>
      <p className="text-base">Find a member, set their studio and radio training, and open their history. {staffHref ? <>To make someone BabsonARTS, E-board or Admin, use <Link href={staffHref} className="underline underline-offset-2">Staff</Link>.</> : 'Only Admins and BabsonARTS can make someone E-board or Admin.'}</p>
      <label className="block text-base">Find a member
        <input type="search" className="ops-field w-full min-h-11 mt-1" value={q} onChange={e => setQ(e.target.value)} placeholder="Start typing a name" />
      </label>
      {err && <p role="alert" className="text-base font-semibold">{err}</p>}
      {!people ? <div className="ops-card min-h-[8rem] p-4" aria-busy="true" /> : (
        <ul className="ops-card divide-y divide-white/25">
          {shown.length === 0 && <li className="p-4 text-base">No one matches.</li>}
          {shown.map(p => (
            <li key={p.id} className="p-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex-1 min-w-[12rem]">
                <Link href={`/admin/users/${p.id}`} className="text-xl underline underline-offset-2">{p.name}</Link>
                <p className="text-base opacity-90">{roleLabel(p.level)}{p.gradYear ? ` · Class of ${p.gradYear}` : ''}{p.standing ? ` · ${p.standing}` : ''}</p>
              </div>
              {(['studioTrained', 'radioTrained'] as const).map(k => (
                <label key={k} className="flex items-center gap-2 text-base min-h-11">
                  <input type="checkbox" className="w-5 h-5" checked={p[k]} disabled={busy === `${p.id}${k}`} onChange={() => toggle(p, k)} />
                  {k === 'studioTrained' ? 'Studio trained' : 'Radio trained'}
                </label>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
