'use client'

import { useEffect, useState } from 'react'
import { apiGet } from '@/lib/auth'
import { flipDigits } from '@/lib/episodeReactions'

/** How many reactions listeners left on your recorded shows, as a flip-clock counter. A first version: the design is still to be talked through. */
export default function FlipCounter() {
  const [d, setD] = useState<{ total: number; shows: { id: string; title: string; n: number }[] } | null>(null)
  useEffect(() => { apiGet<{ total: number; shows: { id: string; title: string; n: number }[] }>('/api/host/reactions').then(setD).catch(() => {}) }, [])
  if (!d) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0 10px' }}>
      <div aria-label={`${d.total} reactions on your shows`} role="img" style={{ display: 'flex', gap: 3 }}>
        {flipDigits(d.total).map((c, i) => (
          <span key={i} style={{
            width: 24, height: 34, borderRadius: 4, display: 'grid', placeItems: 'center', font: '700 22px/1 "Barlow Condensed", sans-serif', color: '#f2efe8',
            background: 'linear-gradient(#2b2d31 0 49%, #111214 49% 51%, #232528 51%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.12), 0 1px 2px rgba(0,0,0,.4)',
          }}>{c}</span>
        ))}
      </div>
      <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.25 }}>
        reactions on your shows{d.shows[0] ? <><br />Most: {d.shows[0].title} ({d.shows[0].n})</> : null}
      </div>
    </div>
  )
}
