'use client'

import { useEffect, useState } from 'react'
import EpisodeCard from '@/components/EpisodeCard'
import { LikesProvider, LikeBar } from '@/components/Likes'
import { getEpisodesByShow } from '@/lib/firestore'

type EpisodeProps = React.ComponentProps<typeof EpisodeCard>['episode']

/** Seconds since 1970 of a stored time, however it arrived (a Firestore time, or the plain form sent down from the server). */
const secs = (t: unknown) => Number((t as { seconds?: number } | undefined)?.seconds ?? 0)

/**
 * A show's episodes. The server sends the public ones (that is all a signed-out visitor, a search engine or the RSS feed may see); once the page is in a browser,
 * a signed-in member's list is read again so students-only episodes, which is how every live-show archive starts, show up too.
 */
export default function ShowEpisodes({ showId, initial }: { showId: string; initial: EpisodeProps[] }) {
  const [list, setList] = useState<EpisodeProps[]>(initial)
  useEffect(() => {
    let live = true
    getEpisodesByShow(showId).then(r => { if (live && r.length >= initial.length) setList(r.map(e => ({ ...e, publishedAt: { seconds: secs(e.publishedAt) } }) as unknown as EpisodeProps)) })
    return () => { live = false }
  }, [showId, initial.length])
  return (
    <>
      <p className="sr-only" aria-live="polite">{list.length} episodes</p>
      {list.length === 0 ? (
        <p className="text-br-dk-muted text-sm py-12 text-center">No episodes published yet.</p>
      ) : (
        <LikesProvider ids={list.map(ep => ep.id)}>
          <div className="space-y-3">
            {list.map(ep => (
              <div key={ep.id}>
                <EpisodeCard episode={ep} layout="row" />
                <LikeBar episodeId={ep.id} />
              </div>
            ))}
          </div>
        </LikesProvider>
      )}
    </>
  )
}
