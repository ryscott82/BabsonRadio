import LivePlayer from '@/components/LivePlayer'
import EpisodeCard from '@/components/EpisodeCard'
type EpisodeProps = React.ComponentProps<typeof EpisodeCard>['episode']
import { LikesProvider, LikeBar } from '@/components/Likes'
import Link from 'next/link'
import VoteCard from '@/components/VoteCard'
import LiveShell from '@/components/LiveShell'
import AutoUpcoming from '@/components/AutoUpcoming'
import ArtTheme from '@/components/ArtTheme'
import { HideForGuests } from '@/components/GuestFence'
import { getRecentEpisodes, getShows, getTodaySchedule } from '@/lib/firestore'
import RoomHome from '@/components/room/RoomHome'
import { roomShows } from '@/components/room/roomShows'
import { NarrowOnly } from '@/lib/useRoomWide'

export const revalidate = 60 // re-fetch data every 60 seconds

export default async function HomePage() {
  const [episodes, schedule, shows] = await Promise.all([
    getRecentEpisodes(8),
    getTodaySchedule(),
    getShows(),
  ])

  // Wide windows get the listening room; phones and small windows get the page below (CSS shows one, components/room/room.css).
  return (
    <>
    <RoomHome shows={roomShows(shows)} />
    <ArtTheme className="max-w-[1340px] mx-auto px-4 lg:px-10 py-10 space-y-10 hw-stage room-fallback">

      <NarrowOnly><LiveShell>
        {/* Cover and amp */}
        <LivePlayer pane />

        {/* Schedule and the music vote (with ratings) */}
        <div className="grid lg:grid-cols-[1.1fr_1fr] gap-14 items-stretch">
          <section className="hw-panel hw-big">
            <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-br-dk-border">
              <h2 className="hw-title !whitespace-normal text-[1.9rem]">On the air today</h2>
              <HideForGuests><Link href="/schedule" className="text-sm font-semibold text-br-gold underline underline-offset-4">See the week</Link></HideForGuests>
            </div>
            {schedule.length > 0 ? (
              <ul className="divide-y divide-br-dk-border">
                {schedule.map(slot => (
                  <li key={slot.id} className="flex items-center gap-4 py-4">
                    <span className="w-14 shrink-0 font-bold text-br-gold text-sm tabular-nums">{slot.startTime}</span>
                    {slot.isLive ? <span aria-hidden className="w-2 h-2 rounded-full bg-br-red shrink-0" /> : <span aria-hidden className="w-2 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold text-br-dk-text truncate">{slot.showName}</p>
                      {slot.hostNames?.length > 0 && <p className="text-sm hw-sub truncate">{slot.hostNames.join(' and ')}</p>}
                    </div>
                    {slot.isLive
                      ? <span className="font-display text-br-red text-sm">Live</span>
                      : <HideForGuests><Link href="/schedule" className="sk-key hw-pill inline-flex items-center gap-1.5 h-8 px-4 rounded-full text-sm font-semibold shrink-0">
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6zM10 19a2 2 0 004 0" /></svg>
                          Remind me
                        </Link></HideForGuests>}
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <p className="text-sm hw-sub pt-5 pb-1">No live shows today. Music is on all day:</p>
                <AutoUpcoming />
              </>
            )}
          </section>
          <VoteCard />
        </div>
      </LiveShell></NarrowOnly>

      {/* Library picks (Students only: guests get the Live page and nothing else) */}
      <HideForGuests><section className="hw-panel hw-big">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 className="hw-title !whitespace-normal text-[1.9rem]">You might like...</h2>
          </div>
          <Link href="/library" className="text-sm font-semibold text-br-gold underline underline-offset-4">Browse the library</Link>
        </div>
        {episodes.length > 0 ? (
          <LikesProvider ids={episodes.slice(0, 6).map(ep => ep.id)}>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8 mt-6">
              {episodes.slice(0, 6).map(ep => (
                <div key={ep.id}><EpisodeCard episode={ep as EpisodeProps} layout="wide" /><LikeBar episodeId={ep.id} /></div>
              ))}
            </div>
          </LikesProvider>
        ) : (
          <p className="text-sm hw-sub py-6">No episodes yet.</p>
        )}
      </section></HideForGuests>
    </ArtTheme>
    </>
  )
}
