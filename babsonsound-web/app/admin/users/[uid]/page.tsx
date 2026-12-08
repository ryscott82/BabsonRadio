'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { apiGet } from '@/lib/auth'
import { roleLabel } from '@/lib/roleLabel'
import { trainingWords } from '@/lib/userProfileView'
import { Avatar, Card, Chip, ErrorLine, Page, Skeleton, btn } from '@/components/paper/kit'

interface Training { trained: boolean; expired: boolean; until: number | null }
interface Profile { name: string; gradYear: string; level: string; radio: Training; studio: Training; standing: string; strikes: { id: string; kind: string; status: string; note: string; at: number }[]; shows: { id: string; title: string; startAt: number; type: string; status: string; content: string }[]; counts: { total: number; approved: number; declined: number; pending: number } }

const when = (ms: number) => (ms ? new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
const tone = (s: string) => (s === 'approved' ? 'good' : s === 'declined' ? 'bad' : 'plain') as 'good' | 'bad' | 'plain'

// A person's page for staff (E-board, BabsonARTS and Admin): standing, training, every show with clean or explicit allowed, and strikes. No email, phone or Instagram.
export default function PersonPage() {
  const { uid } = useParams<{ uid: string }>()
  const { user, isDirector, isArts, loading } = useAuth()
  const router = useRouter()
  const allowed = isDirector || isArts // E-board, BabsonARTS and Admins
  const [p, setP] = useState<Profile | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { if (!loading && (!user || !allowed)) router.replace(user ? '/' : '/auth') }, [loading, user, allowed, router])
  useEffect(() => {
    if (!user || !allowed) return
    apiGet<Profile>(`/api/admin/users/profile?uid=${encodeURIComponent(uid)}`).then(setP).catch(e => setError(e instanceof Error ? e.message : 'Could not load this person.'))
  }, [user, allowed, uid])
  if (loading || !user || !allowed) return <div className="min-h-[60vh]" />

  const peopleHref = isArts && !isDirector ? '/arts/people' : '/eboard/people'
  return (
    <Page title={p?.name ?? 'Person'} sub={p ? `${roleLabel(p.level)}${p.gradYear ? ` · Class of ${p.gradYear}` : ''}` : undefined}
      aside={<Link href={isArts && !isDirector ? '/arts/bans' : '/admin/strikes'} className={btn}>Strikes and bans</Link>}>
      <Link href={peopleHref} className="pp text-base text-[#0f5233] underline">All people</Link>
      {error && <ErrorLine>{error}</ErrorLine>}
      {!p && !error && <Skeleton h={160} />}
      {p && (
        <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] items-start">
          <div className="flex flex-col gap-5">
            <Card title="Standing">
              <div className="flex items-center gap-3"><Avatar name={p.name} size={52} /><Chip tone={p.standing === 'Good standing' ? 'good' : 'bad'}>{p.standing}</Chip></div>
              <p className="text-lg"><span className="opacity-75">Radio: </span>{trainingWords(p.radio)}</p>
              <p className="text-lg"><span className="opacity-75">Studio: </span>{trainingWords(p.studio)}</p>
              <p className="text-base opacity-75">{p.counts.total} show request{p.counts.total === 1 ? '' : 's'}: {p.counts.approved} approved, {p.counts.declined} declined, {p.counts.pending} waiting.</p>
            </Card>
            <Card title="Strikes and bans">
              {p.strikes.length === 0 ? <p className="text-lg">None.</p> : (
                <ul className="divide-y divide-[#ece5d3]">
                  {p.strikes.map(x => (
                    <li key={x.id} className="py-2 space-y-1">
                      <p className="text-lg">{x.kind}</p>
                      <p className="text-base opacity-75">{when(x.at)}{x.note ? ` · ${x.note}` : ''}</p>
                      <Chip tone={x.status === 'confirmed' ? 'bad' : 'plain'}>{x.status}</Chip>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <Card title="Show history">
            {p.shows.length === 0 ? <p className="text-lg">No show requests yet.</p> : (
              <ul className="divide-y divide-[#ece5d3]">
                {p.shows.map(s => (
                  <li key={s.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="flex-1 min-w-[12rem]"><p className="text-xl">{s.title}</p><p className="text-base opacity-75">{when(s.startAt)}</p></div>
                    {s.content && <Chip tone={s.content === 'Clean' ? 'good' : 'warn'}>{s.content}</Chip>}
                    <Chip tone={tone(s.status)}>{s.status}</Chip>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </Page>
  )
}
