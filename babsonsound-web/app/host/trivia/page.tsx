'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiDelete, apiGet } from '@/lib/auth'
import { openSignIn } from '@/lib/signInPrompt'
import { ErrorText, Field, PrimaryButton } from '@/components/AuthUI'
import type { HostQ } from '@/lib/trivia'

// Hosts write trivia for their own show. While the show is on air, every second trivia round is one of these.
export default function HostTrivia() {
  const { user, loading } = useAuth()
  const [qs, setQs] = useState<HostQ[]>([])
  const [show, setShow] = useState('')
  const [q, setQ] = useState('')
  const [a, setA] = useState(['', '', '', ''])
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => apiGet<{ questions: HostQ[] }>('/api/trivia/host').then(r => setQs(r.questions)).catch(e => setErr(e instanceof Error ? e.message : 'Could not load your questions.')), [])
  useEffect(() => { if (!loading && !user) openSignIn() }, [loading, user])
  useEffect(() => { if (user) queueMicrotask(load) }, [user, load])
  if (!user) return null

  const save = async () => {
    setBusy(true); setErr(''); setOk('')
    try {
      await api('/api/trivia/host', { showTitle: show, q, a })
      setQ(''); setA(['', '', '', '']); setOk('Added. It will come up while your show is on air.'); await load()
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not save the question.') }
    finally { setBusy(false) }
  }
  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-8">
      <div>
        <Link href="/host" className="text-sm text-br-dk-sub underline underline-offset-4">&larr; Host panel</Link>
        <h1 className="font-display text-br-dk-text text-3xl mt-2">Trivia for your show</h1>
        <p className="text-sm text-br-dk-sub mt-2">Write a question and four answers. The first answer is the right one; people see them shuffled. While your show is on air, every other trivia round (one every 20 minutes) is one of yours.</p>
      </div>
      <section className="hw-panel space-y-4">
        <Field label="Show name (exactly as it appears on the schedule)" value={show} onChange={e => setShow(e.target.value)} />
        <Field label="Question" value={q} onChange={e => setQ(e.target.value)} />
        {a.map((v, i) => <Field key={i} label={i === 0 ? 'Right answer' : `Wrong answer ${i}`} value={v} onChange={e => setA(a.map((y, j) => j === i ? e.target.value : y))} />)}
        <ErrorText>{err}</ErrorText>
        {ok && <p className="text-sm text-br-dk-text">{ok}</p>}
        <PrimaryButton onClick={save} busy={busy}>Add question</PrimaryButton>
      </section>
      {qs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-br-dk-text">Your questions</h2>
          {qs.map(x => (
            <div key={x.id} className="hw-panel flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-xs text-br-dk-sub">{x.showTitle}</p>
                <p className="text-br-dk-text">{x.q}</p>
                <p className="text-sm text-br-dk-sub">Answer: {x.a[0]}</p>
              </div>
              <button onClick={() => apiDelete('/api/trivia/host', { id: x.id }).then(load)} className="text-sm underline underline-offset-4 text-br-dk-sub">Delete</button>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
