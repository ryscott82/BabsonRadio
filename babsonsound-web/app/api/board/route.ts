import { adminDb } from '@/lib/server/admin'
import { handle } from '@/lib/server/http'
import { getDisplay, listenersToday } from '@/lib/server/displays'
import { voteState } from '@/lib/server/votes'
import { buildScheduleFeed } from '@/lib/server/scheduleFeed'
import { reactionsLocked } from '@/lib/server/cpuBudget'
import { currentTrivia, leaderboard } from '@/lib/server/trivia'
import { validDisplayId, type BoardData } from '@/lib/displays'

export const runtime = 'nodejs'

// Everything the full-screen board shows besides the song, in one answer that is the same for everybody asking about the same screen, so the edge
// serves nearly every request: listeners today, this screen's name and who is here, the vote for the next hour, and the next booked show.
let nextShow: { at: number; v: BoardData['next'] } | null = null
async function upcoming(now: number): Promise<BoardData['next']> {
  if (nextShow && now - nextShow.at < 60_000) return nextShow.v
  const items = (await buildScheduleFeed(adminDb(), { days: 1, showStudentHosts: false, now, includeAuto: false }).catch(() => []))
    .filter(i => i.startAt > now).sort((a, b) => a.startAt - b.startAt)
  const i = items[0]
  const v = i ? { title: i.title, startAt: i.startAt, hosts: (i.hosts ?? []).slice(0, 3).join(', ') } : null
  nextShow = { at: now, v }
  return v
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('d') ?? ''
  return handle(async () => {
    const now = Date.now()
    if (await reactionsLocked()) return { paused: true, now }
    const db = adminDb()
    const [today, display, vote, next, trivia, leaders] = await Promise.all([
      listenersToday(db, now).catch(() => 0),
      validDisplayId(id) ? getDisplay(db, id, now).catch(() => null) : Promise.resolve(null),
      voteState(db, null, now).catch(() => null),
      upcoming(now),
      currentTrivia(db, now).catch(() => null),
      leaderboard(db, now, 3).catch(() => []),
    ])
    const out: BoardData = {
      now, listenersToday: today,
      display: display ? { name: display.name, hereToday: display.hereToday, recent: display.recent } : null,
      vote: vote ? { blockEnd: vote.blockEnd, threshold: vote.threshold, options: vote.options } : null,
      next, trivia, leaders: leaders.map(l => ({ name: l.name, pts: l.pts })),
    }
    return out
  }, { 'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10' })
}
