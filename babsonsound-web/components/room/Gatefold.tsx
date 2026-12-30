'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { getEpisodesByShow } from '@/lib/firestore'
import { playEpisode } from '@/lib/roomTape'
import { fmtTime } from '@/lib/episodePlayer'
import { click } from './sound'
import type { RoomShow } from './RoomShell'
import { episodePath } from '@/lib/episodeLink'
import ShowCover from './ShowCover'

interface Ep { id: string; title: string; audio: boolean; duration: number; publishedAt: number; isPublic: boolean }

const day = (ms: number) => (ms ? new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '')

/**
 * A show's record sleeve opened like a gatefold: the show's art, hosts, kind and description on the left, its episodes on the right as a tracklist
 * (each Play puts it on the record player on the home page), with the record sliding out of the edge. On a phone the two sides stack.
 * `bg` is the sleeve's color. Close, Escape or a tap outside puts it back.
 */
export default function Gatefold({ show, bg, onClose }: { show: RoomShow; bg: string; onClose: () => void }) {
  const path = usePathname()
  const onHome = path === '/' || path.startsWith('/episode/') // only the home page has the record player
  const [eps, setEps] = useState<{ id: string; list: Ep[] } | null>(null)
  const [closed, setClosed] = useState(true)
  useEffect(() => {
    let live = true
    getEpisodesByShow(show.id).then(r => {
      if (live) setEps({ id: show.id, list: r.map(e => ({ id: e.id, title: String(e.title ?? 'Episode'), audio: !!e.audio, duration: Number(e.duration ?? 0), publishedAt: Number(e.publishedAt ?? 0), isPublic: e.visibility ? e.visibility === 'public' : true })) })
    })
    return () => { live = false }
  }, [show.id])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  const list = eps?.id === show.id ? eps.list : null
  const meta = [show.hostNames?.join(' and '), show.category].filter(Boolean).join(' · ') || 'Babson Radio'
  const count = list ? list.length : show.totalEpisodes ?? 0
  // First the closed sleeve with the show's details on its cover; a tap opens it.
  if (closed) return <div className="gfold-scrim" onClick={onClose}><ShowCover show={show} bg={bg} onOpen={() => { click('switch'); setClosed(false) }} onClose={onClose} /></div>
  return (
    <div className="gfold-scrim" onClick={onClose}>
      <div className="gfold" role="dialog" aria-modal="true" aria-label={`${show.name}, opened`} style={{ ['--gc' as string]: bg }} onClick={e => e.stopPropagation()}>
        <div className="gf-disc" aria-hidden><i>{show.artworkURL
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={show.artworkURL} alt="" /> : show.name}</i></div>
        <section className="gf-pn gf-l">
          <button type="button" className="gf-x" onClick={onClose}>Close</button>
          <div className="gf-art">{show.artworkURL
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={show.artworkURL} alt="" /> : <span>{show.name}</span>}</div>
          <h2>{show.name}</h2>
          <div className="gf-meta">{meta}</div>
          {show.description && <p>{show.description}</p>}
          <div className="gf-facts"><span><b>{count}</b>{count === 1 ? 'episode' : 'episodes'}</span>{show.category && <span><b>{show.category}</b>kind</span>}</div>
        </section>
        <section className="gf-pn gf-r">
          <div className="gf-side">Side A: episodes</div>
          {list === null && <p className="gf-note">Loading the episodes…</p>}
          {list?.length === 0 && <p className="gf-note">No episodes yet.</p>}
          <ol>
            {list?.map((e, i) => (
              <li key={e.id} className="gf-tr">
                <span className="gf-n">{i + 1}</span>
                <span className="gf-t">{e.title}<small>{[day(e.publishedAt), e.isPublic ? '' : 'Students only'].filter(Boolean).join(', ')}</small></span>
                <span className="gf-d">{e.duration ? fmtTime(e.duration) : ''}</span>
                {onHome && e.audio
                  ? <button type="button" className="gf-pl" aria-label={`Play ${e.title}`} onClick={() => { click('clunk'); void playEpisode({ id: e.id, title: e.title, showName: show.name, art: show.artworkURL || '', duration: e.duration, kind: show.category, hosts: show.hostNames }); onClose() }}>&#9654;</button>
                  : <Link href={e.audio ? episodePath({ id: e.id, showName: show.name, title: e.title }) : `/shows/${show.slug}#${e.id}`} className="gf-pl" aria-label={`Play ${e.title}`}>&#9654;</Link>}
              </li>
            ))}
          </ol>
        </section>
        <div className="gf-crease" aria-hidden />
        <div className="gf-cover" aria-hidden>{show.artworkURL
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={show.artworkURL} alt="" /> : <span>{show.name}</span>}</div>
      </div>
    </div>
  )
}
