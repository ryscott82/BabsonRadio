'use client'

import { useEffect, useState } from 'react'
import { api, apiGet } from '@/lib/auth'
import { ErrorText, Field, GhostButton, PrimaryButton } from '@/components/AuthUI'
import { codeProblem } from '@/lib/referrals'

export interface InviteSummary { code: string; link: string; count: number; clicks: number; quota: number | null }

/** Your invite link (Profile > Invite friends): copy it, pick a custom one, and see how many joined from it. */
export default function InviteLink() {
  const [s, setS] = useState<InviteSummary | null>(null)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => { apiGet<InviteSummary>('/api/referrals').then(setS).catch(e => setMsg(e instanceof Error ? e.message : 'Could not load your link.')) }, [])

  async function copy() {
    if (!s) return
    try {
      if (navigator.share && /Mobi/i.test(navigator.userAgent)) await navigator.share({ title: 'Babson Radio', url: s.link })
      else { await navigator.clipboard.writeText(s.link); setCopied(true); setTimeout(() => setCopied(false), 1500) }
    } catch { /* closed the share sheet */ }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg('')
    try { setS(await api<InviteSummary>('/api/referrals', { code: text })); setEditing(false) }
    catch (err) { setMsg(err instanceof Error ? err.message : 'Could not save.') }
    setBusy(false)
  }

  if (!s) return msg ? <ErrorText>{msg}</ErrorText> : null
  const problem = text ? codeProblem(text) : null
  return (
    <div className="space-y-3">
      <p className="text-br-dk-text text-sm break-all font-mono">{s.link}</p>
      <p className="text-br-dk-sub text-sm">
        {s.count === 1 ? '1 person joined' : `${s.count} people joined`} from your link{s.quota ? `, out of your goal of ${s.quota}` : ''}. {s.clicks} {s.clicks === 1 ? 'visit' : 'visits'}.
      </p>
      {!editing ? (
        <div className="flex gap-4">
          <PrimaryButton type="button" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</PrimaryButton>
          <GhostButton type="button" onClick={() => { setText(s.code); setEditing(true) }}>Change link</GhostButton>
        </div>
      ) : (
        <form onSubmit={save} className="space-y-3">
          <Field label="babsonradio.com/r/" value={text} onChange={e => setText(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={24} />
          {problem && <p className="text-sm text-br-dk-sub">{problem}</p>}
          <p className="text-br-dk-sub text-sm">Your old link keeps working.</p>
          <PrimaryButton type="submit" busy={busy} disabled={!!problem || !text}>Save</PrimaryButton>
          <GhostButton type="button" onClick={() => { setEditing(false); setMsg('') }}>Cancel</GhostButton>
        </form>
      )}
      {msg && <ErrorText>{msg}</ErrorText>}
    </div>
  )
}
