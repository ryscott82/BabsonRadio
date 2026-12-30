'use client'

import { useEffect, useState } from 'react'
import { apiGet } from '@/lib/auth'
import { useAuth } from '@/contexts/AuthContext'
import { qrSvg } from '@/lib/qr'
import { exitFull, useFullView } from '@/lib/fullView'
import { SITE } from '@/lib/referrals'

/** In the full-screen view: a QR card to join Babson Radio (your invite link when you are signed in) and a way back. */
export default function FullViewQr() {
  const full = useFullView()
  const { user } = useAuth()
  const [link, setLink] = useState(SITE)
  useEffect(() => {
    if (!full || !user) return
    apiGet<{ link: string }>('/api/referrals').then(r => setLink(r.link)).catch(() => {})
  }, [full, user])
  if (!full) return null
  const q = qrSvg(link)
  return (
    <>
      <button type="button" className="fullx" onClick={exitFull} aria-label="Leave full screen">Leave full screen</button>
      <aside className="fullqr" aria-label="Join Babson Radio">
        <svg viewBox={`0 0 ${q.size} ${q.size}`} width="132" height="132" role="img" aria-label={`QR code for ${link.replace('https://', '')}`} shapeRendering="crispEdges">
          <rect width={q.size} height={q.size} fill="#fff" /><path d={q.d} fill="#111" />
        </svg>
        <div>
          <b>Listen with us</b>
          <span>Scan to join Babson Radio</span>
          <small>{link.replace('https://', '')}</small>
        </div>
      </aside>
    </>
  )
}
