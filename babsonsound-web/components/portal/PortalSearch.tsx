'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { portalSearch } from '@/lib/portalSearch'

/** Search every page (and, for Admins, every setting) from the portal home, so nobody has to dig through menus. */
export default function PortalSearch({ portal, isAdmin }: { portal: 'eboard' | 'arts'; isAdmin: boolean }) {
  const [q, setQ] = useState('')
  const id = useId()
  const hits = portalSearch(portal, isAdmin, q)
  return (
    <div className="ps-search space-y-2" role="search">
      <label htmlFor={id} className="sr-only">Search pages and settings</label>
      <input id={id} type="search" value={q} onChange={e => setQ(e.target.value)} autoComplete="off"
        placeholder={isAdmin ? 'Search pages and settings' : 'Search pages'}
        className="w-full min-h-12 rounded-[14px] border px-4 text-lg ps-search-field" />
      {q.trim() && (
        <ul className="rounded-[14px] border divide-y ps-search-list" aria-live="polite">
          {hits.length === 0 && <li className="px-4 py-3 text-base opacity-80">Nothing found.</li>}
          {hits.map(h => (
            <li key={h.href}>
              <Link href={h.href} className="pp block px-4 py-2.5 no-underline">
                <span className="block text-lg">{h.title}</span>
                <span className="block text-sm opacity-75">{h.where}{h.text ? ` · ${h.text}` : ''}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
