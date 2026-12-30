'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { apiGet } from '@/lib/auth'
import { openSignIn } from '@/lib/signInPrompt'
import { parseStart } from '@/lib/episodePlayer'
import { playEpisode } from '@/lib/roomTape'
import type { Ep } from '@/components/EpisodeRow'
import EpisodeView from '@/components/EpisodeView'
import RoomHome from '@/components/room/RoomHome'
import type { RoomShow } from '@/components/room/RoomShell'

/**
 * A shared episode link (/episode/<id>): the listening room's home page with that recording already on the record player, ready to play
 * (browsers often refuse to start sound by themselves, so it waits on Play when they do). Video episodes, and anything that can't be played here,
 * keep the plain episode page. A private episode asks a signed-out visitor to sign in, over the room.
 */
export default function EpisodeRoom({ id, t = '', shows }: { id: string; t?: string; shows: RoomShow[] }) {
  const { user, loading } = useAuth()
  const key = `${id}:${user?.uid ?? ''}`
  const [res, setRes] = useState<{ key: string; audio?: boolean; err?: string } | null>(null)
  const start = parseStart(t)
  useEffect(() => {
    if (loading) return
    let off = false
    apiGet<{ episode: Ep }>(`/api/episodes/${encodeURIComponent(id)}`).then(r => {
      if (off) return
      const e = r.episode
      if (e.audio) {
        const art = e.thumbnailURL || shows.find(s => s.slug === e.showSlug)?.artworkURL || ''
        void playEpisode({ id: e.id, title: e.title, showName: e.showName, art, duration: e.duration, kind: e.category, hosts: e.contributors }, { start, quiet: true })
      }
      setRes({ key, audio: !!e.audio })
    }).catch(e => { if (!off) setRes({ key, err: (e as Error).message || 'Could not load this episode.' }) })
    return () => { off = true }
  }, [id, key, loading, shows, start])
  const now = res && res.key === key ? res : null
  if (now && now.audio === false) return <EpisodeView id={id} t={t} /> // a video episode
  const needSignIn = !!now?.err && /sign in|BR-PERM-001|students/i.test(now.err) && !/not found/i.test(now.err)
  if (now?.err && !needSignIn) return <EpisodeView id={id} t={t} /> // not found and the like: the plain page says so
  return (
    <>
      <RoomHome shows={shows} />
      {needSignIn && (
        <div role="alertdialog" aria-label="Sign in to listen" style={{ position: 'fixed', left: '50%', top: 90, transform: 'translateX(-50%)', zIndex: 90, width: 'min(420px, 92vw)', padding: '16px 20px', borderRadius: 4,
          background: '#f6f1e4', color: '#1b1914', boxShadow: '0 12px 30px rgba(0,0,0,.55)', fontFamily: "'Barlow Semi Condensed', sans-serif" }}>
          <h2 style={{ margin: 0, fontSize: 22 }}>This episode is for Babson students</h2>
          <p style={{ margin: '6px 0 12px', fontSize: 16 }}>{user ? 'Your account does not have library access.' : 'Sign in with your Babson account to listen.'}</p>
          {!user && <button type="button" className="holder alu" onClick={() => openSignIn()}><span>Sign in</span></button>}
        </div>
      )}
    </>
  )
}
