'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { getEpisodesByShow } from '@/lib/firestore'
import { usePathname } from 'next/navigation'
import { playEpisode } from '@/lib/roomTape'
import { useRoom, type Pulled } from './RoomShell'

interface Ep { id: string; title: string; audio: boolean; duration: number }

/** The record taken off the shelf: the sleeve with the disc sliding out, and a card with the show's episodes (or how to host a show, for a blank one). */
export default function PulledCard({ pop }: { pop: Pulled }) {
  const { drop } = useRoom()
  const { user, isBabson, isGuest } = useAuth()
  const show = pop.show
  const path = usePathname()
  const onHome = path === '/' || path.startsWith('/episode/') // only the home page has the record player to play it on
  const [eps, setEps] = useState<{ id: string; list: Ep[] } | null>(null)
  useEffect(() => {
    if (!show) return
    let live = true
    getEpisodesByShow(show.id).then(r => { if (live) setEps({ id: show.id, list: r.map(e => ({ id: e.id, title: String(e.title ?? 'Episode'), audio: !!e.audio, duration: Number(e.duration ?? 0) })) }) })
    return () => { live = false }
  }, [show])
  const list = show && eps?.id === show.id ? eps.list : null
  const canHost = !!user && isBabson && !isGuest
  return (
    <div className="pulled" role="dialog" aria-label={show ? show.name : 'Your show here'} style={{ left: pop.x, top: pop.y }}>
      <div className="sl">
        <span className="disc" />
        <span className="face" style={{ background: pop.bg }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {show?.artworkURL && <img src={show.artworkURL} alt="" />}
          {show && !show.artworkURL && <span style={{ position: 'relative' }}>{show.name}</span>}
          {!show && <span className="wlabel"><span className="hand">Your show here</span><span className="hole" /><span className="hand2">Ask about hosting</span></span>}
        </span>
      </div>
      <div className="info" style={{ position: 'relative' }}>
        <button type="button" className="x" aria-label="Put it back" onClick={drop}>×</button>
        {show ? (
          <>
            <h3 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{show.name}</h3>
            <p style={{ margin: '2px 0 8px', fontSize: 14, color: '#45403a' }}>
              {[show.hostNames?.join(' and '), show.category].filter(Boolean).join(' · ') || 'Babson Radio'}
            </p>
            {show.description && <p style={{ margin: '0 0 8px', fontSize: 14, lineHeight: 1.35, color: '#2b2720' }}>{show.description}</p>}
            <div className="eps">
              {list === null && <p style={{ fontSize: 14, color: '#45403a' }}>Loading the episodes…</p>}
              {list?.length === 0 && <p style={{ fontSize: 14, color: '#45403a' }}>No episodes yet.</p>}
              {list?.map((e, i) => (
                <div key={e.id} style={{ display: 'grid', gridTemplateColumns: '22px 1fr auto', gap: 8, padding: '6px 0', borderTop: '1px solid rgba(27,25,20,.18)', fontSize: 15 }}>
                  <span style={{ color: '#4f4a42' }}>{i + 1}</span>
                  <span style={{ fontWeight: 600 }}>{e.title}</span>
                  {onHome && e.audio
                    ? <button type="button" className="ink2" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }}
                              onClick={() => { void playEpisode({ id: e.id, title: e.title, showName: show.name, art: show.artworkURL || '', duration: e.duration }); drop() }}>Play</button>
                    : <Link href={e.audio ? `/episode/${e.id}` : `/shows/${show.slug}#${e.id}`} className="ink2">Play</Link>}
                </div>
              ))}
            </div>
            <Link href={`/shows/${show.slug}`} className="holder alu" style={{ display: 'inline-grid', marginTop: 12 }}><span>See the show</span></Link>
          </>
        ) : (
          <>
            <h3 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>This could be your show</h3>
            <p style={{ margin: '6px 0 12px', fontSize: 15, lineHeight: 1.35, color: '#2b2720' }}>
              Do the studio training, pick a time in the planner, and your show gets a record on this shelf.
            </p>
            <Link href={canHost ? '/slots' : '/members'} className="holder alu" style={{ display: 'inline-grid' }}><span>Host a show</span></Link>
          </>
        )}
      </div>
    </div>
  )
}
