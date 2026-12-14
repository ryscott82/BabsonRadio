'use client'

import PortalSearch from './PortalSearch'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { api, apiGet } from '@/lib/auth'
import { useAuth } from '@/contexts/AuthContext'
import ConfirmDialog from '@/components/admin/ConfirmDialog'
import Controls from '@/components/admin/today/Controls'
import CriticalStrip from '@/components/admin/today/CriticalStrip'
import ComingUp from '@/components/admin/today/ComingUp'
import LiveRequests, { type LiveRequestRow } from '@/components/admin/today/LiveRequests'
import ReportBug from '@/components/admin/today/ReportBug'
import ImportantNotes from '@/components/portal/ImportantNotes'
import { Card, Chip, Page, Skeleton, Tile, btn, btnDanger, btnGhost, field, ErrorLine } from '@/components/paper/kit'
import { DASHBOARD_URL, approveAllBody, approveAllLabel, flagWords, isFlagged, startPolling, type ApproveResultRow, type Critical, type NextRow, type PendingRow, resultLines, waitingFor } from '@/lib/todayPage'

interface Dash { radioConnected: boolean; next: NextRow[]; pending: PendingRow[]; pendingTotal: number; critical: Critical; liveRequests?: LiveRequestRow[] }

const when = (ms: number) => new Date(ms).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const greeting = (h: number) => (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening')

/**
 * The E-board home, built for this layout: a greeting, important notes, four big doors (shows waiting, poster, event, Instagram), the shows that need a yes or no,
 * and the station controls with what is coming up. One data call every 5 minutes while the tab is showing. Admins see the same page.
 */
export default function TodayHome() {
  const { user, isAdmin, userDoc } = useAuth()
  const [dash, setDash] = useState<Dash | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [declining, setDeclining] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [asking, setAsking] = useState(false)
  const [shown, setShown] = useState<PendingRow[]>([])
  const [results, setResults] = useState<ApproveResultRow[] | null>(null)
  const [now] = useState(() => new Date())

  const load = useCallback(() => { apiGet<Dash>(DASHBOARD_URL).then(d => { setDash(d); setFailed(false) }).catch(() => setFailed(true)) }, [])
  useEffect(() => {
    if (!user) return
    return startPolling(load, { hidden: () => document.hidden, every: (fn, ms) => { const t = setInterval(fn, ms); return () => clearInterval(t) } })
  }, [user, load])

  async function decide(r: PendingRow, action: 'approve' | 'decline') {
    setBusy(r.id); setErr('')
    try { await api('/api/slots/decision', { requestId: r.id, action, note: action === 'decline' ? note : '', connectionInfo: '' }); setDeclining(null); setNote(''); load() }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save that.') }
    setBusy('')
  }
  async function approveAll() {
    setBusy('all'); setErr('')
    try { const r = await api<{ results: ApproveResultRow[] }>('/api/admin/slots/approve-all', approveAllBody(shown)); setResults(r.results) }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not approve them.') }
    setBusy('')
  }
  const close = () => { setAsking(false); setResults(null); setShown([]); load() }

  const first = (userDoc?.firstName ?? userDoc?.displayName ?? '').trim()
  const waiting = dash?.pendingTotal ?? 0
  const rows = dash?.pending ?? null
  const role = isAdmin ? 'admin' : 'director'

  return (
    <Page title={`${greeting(now.getHours())}${first ? `, ${first}` : ''}`} sub={now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}>
      <PortalSearch portal="eboard" isAdmin={isAdmin} />
      <ImportantNotes />
      <CriticalStrip critical={dash?.critical} role={role} />
      <LiveRequests rows={dash?.liveRequests ?? []} onChanged={load} />
      {failed && !dash && <ErrorLine>Could not load. It will try again in a minute.</ErrorLine>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile href="/admin/slots" tone="green" mark={dash ? String(waiting) : '…'} title={waiting === 1 ? 'show waiting for you' : 'shows waiting for you'} text="Review them" />
        <Tile href="/admin/poster-maker" mark="+" title="Make a poster" text="Pick a show, get a poster" />
        <Tile href="/admin/club-events" mark="+" title="Add an event" text="One time or weekly" />
        <Tile href="/admin/poster-maker" mark="+" title="Post to Instagram" text="Make it, then publish" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start">
        <Card title="Needs a yes or no">
          {!rows && <Skeleton h={120} />}
          {rows && rows.length === 0 && <p className="text-lg">Nothing is waiting. Nice.</p>}
          {err && <ErrorLine>{err}</ErrorLine>}
          {rows && rows.length > 1 && <button type="button" className={btnGhost} onClick={() => { setShown(rows); setResults(null); setAsking(true) }}>Approve all {rows.length}</button>}
          <ul className="divide-y divide-[#ece5d3]">
            {rows?.map(r => (
              <li key={r.id} className="py-3 space-y-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="flex-1 min-w-[12rem]">
                    <p className="text-xl leading-snug">{r.title}</p>
                    <p className="text-base opacity-75">{r.hostName} · {when(r.startAt)} · {r.durationMin} min</p>
                  </div>
                  {declining !== r.id && (
                    <div className="flex gap-2">
                      <button type="button" className={btn} disabled={!!busy} onClick={() => decide(r, 'approve')}>{busy === r.id ? 'Working…' : 'Approve'}</button>
                      <button type="button" className={btnGhost} disabled={!!busy} onClick={() => { setDeclining(r.id); setNote('') }}>Decline</button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {r.flags.length > 0 && <Chip tone="warn">{flagWords(r.flags).join(', ')}</Chip>}
                  <Chip tone={waitingFor(r, now.getTime()).auto ? 'plain' : 'warn'}>{waitingFor(r, now.getTime()).text}</Chip>
                </div>
                {declining === r.id && (
                  <div className="space-y-2">
                    <label className="block text-base">Note to the host (optional)<input className={`${field} mt-1`} value={note} onChange={e => setNote(e.target.value)} maxLength={300} /></label>
                    <div className="flex gap-2">
                      <button type="button" className={btnDanger} disabled={!!busy} onClick={() => decide(r, 'decline')}>Decline request</button>
                      <button type="button" className={btnGhost} onClick={() => { setDeclining(null); setNote('') }}>Cancel</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {rows && waiting > rows.length && <p className="text-base opacity-75">{waiting - rows.length} more waiting. <Link href="/admin/slots" className="pp underline text-[#0f5233]">Open show requests</Link></p>}
        </Card>

        <div className="space-y-5 min-w-0">
          <Card title="On air controls"><Controls role={role} /></Card>
          <ComingUp rows={dash ? dash.next : null} />
        </div>
      </div>
      <ReportBug />

      {asking && !results && (
        <ConfirmDialog title="Approve every request listed?" action={approveAllLabel(shown.length)} busy={busy === 'all'} onNo={close} onYes={approveAll}
          body={`This approves ${shown.length} show request${shown.length === 1 ? '' : 's'} and sends each host an email. Requests marked with a flag need a person to look first.`}>
          <ul className="space-y-2">{shown.map(r => <li key={r.id} className="p-2 text-base border border-[#d9d0b8] rounded-lg"><span className="font-semibold">{r.title}</span> · {r.hostName} · {when(r.startAt)}{isFlagged(r) && <span className="block font-semibold">Flag: {flagWords(r.flags).join(', ')}</span>}</li>)}</ul>
        </ConfirmDialog>
      )}
      {asking && results && (
        <ConfirmDialog title="Approve all: results" onNo={close}>
          <ul className="space-y-2">{resultLines(shown, results).map(l => <li key={l.id} className={`p-2 text-base rounded-lg ${l.ok ? 'border border-[#d9d0b8]' : 'bg-[#f6d9d6] font-semibold'}`}>{l.title}: {l.text}</li>)}</ul>
        </ConfirmDialog>
      )}
    </Page>
  )
}
