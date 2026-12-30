'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiPatch } from '@/lib/auth'
import { useAuth } from '@/contexts/AuthContext'
import { Card, Chip, ErrorLine, Page, Skeleton, btn, field } from '@/components/paper/kit'

interface BoardRow { uid: string; name: string; role: string; code: string; link: string; count: number; quota: number; met: boolean; pct: number }
interface Data {
  quota: number; board: BoardRow[]; others: { uid: string; name: string; count: number }[]
  recent: { name: string; by: string; code: string; at: number; guest: boolean }[]
}

const when = (ms: number) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' })

/** E-board > Invites: everyone's invite link and how many people joined from it, against the invite goal. */
export default function InvitesPage() {
  const { isAdmin } = useAuth()
  const [d, setD] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [quota, setQuota] = useState('')
  const [msg, setMsg] = useState('')
  const [copied, setCopied] = useState('')
  const load = useCallback(() => { apiGet<Data>('/api/eboard/referrals').then(r => { setD(r); setQuota(String(r.quota)) }).catch(e => setErr(e instanceof Error ? e.message : 'Could not load.')) }, [])
  useEffect(() => { queueMicrotask(load) }, [load])

  async function saveQuota(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setMsg('')
    try { await apiPatch('/api/eboard/referrals', { quota: Number(quota) }); setMsg('Saved.'); load() }
    catch (e2) { setErr(e2 instanceof Error ? e2.message : 'Could not save.') }
  }
  const copy = async (link: string) => { await navigator.clipboard.writeText(link).catch(() => {}); setCopied(link); setTimeout(() => setCopied(''), 1500) }

  return (
    <Page title="Invites" sub="Who brought people to Babson Radio">
      <p className="text-lg max-w-3xl">Everyone has their own link (Profile, then Invite friends). A new account counts for the link it came from when it signs up within 7 days.</p>
      {err && <ErrorLine>{err}</ErrorLine>}
      {!d && !err && <Skeleton h={220} />}
      {d && (
        <>
          <Card title={`E-board goal: ${d.quota} each`}>
            {isAdmin && (
              <form onSubmit={saveQuota} className="flex flex-wrap items-end gap-3 mb-4">
                <label className="block"><span className="block text-base mb-1">Invites each E-board member should bring</span>
                  <input className={`${field} w-32`} inputMode="numeric" value={quota} onChange={e => setQuota(e.target.value.replace(/\D/g, ''))} />
                </label>
                <button type="submit" className={btn}>Save goal</button>
                {msg && <span className="text-base">{msg}</span>}
              </form>
            )}
            <ul className="divide-y divide-[#d9d0b8]">
              {d.board.map(r => (
                <li key={r.uid} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-[12rem] flex-1">
                    <p className="text-lg font-semibold">{r.name} <span className="text-base font-normal opacity-70">{r.role}</span></p>
                    <button type="button" onClick={() => copy(r.link)} className="text-base underline underline-offset-4 break-all text-left">{copied === r.link ? 'Copied' : r.link.replace('https://', '')}</button>
                  </div>
                  <div className="w-48">
                    <div className="h-3 rounded-full bg-[#ece5d3] overflow-hidden" role="img" aria-label={`${r.count} of ${r.quota}`}>
                      <div className="h-full bg-[#0f5233]" style={{ width: `${r.pct}%` }} />
                    </div>
                  </div>
                  <p className="text-lg tabular-nums w-24 text-right">{r.count}{r.quota ? ` / ${r.quota}` : ''}</p>
                  {r.met && <Chip tone="good">Goal met</Chip>}
                </li>
              ))}
            </ul>
          </Card>
          {d.others.length > 0 && (
            <Card title="Other members who invited people">
              <ul className="grid sm:grid-cols-2 gap-2 text-lg">{d.others.map(o => <li key={o.uid} className="flex justify-between gap-4"><span>{o.name}</span><span className="tabular-nums">{o.count}</span></li>)}</ul>
            </Card>
          )}
          <Card title="Recent joins">
            {d.recent.length === 0 ? <p className="text-lg">No one has joined from an invite yet.</p> : (
              <ul className="space-y-1 text-lg">{d.recent.map((r, i) => <li key={i}>{when(r.at)}: <b>{r.name}</b>{r.guest ? ' (guest)' : ''}, invited by {r.by}</li>)}</ul>
            )}
          </Card>
        </>
      )}
    </Page>
  )
}
