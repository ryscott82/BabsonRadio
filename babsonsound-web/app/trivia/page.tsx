'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api, apiGet, apiGetPublic } from '@/lib/auth'
import { useAuth } from '@/contexts/AuthContext'
import { openSignIn } from '@/lib/signInPrompt'
import { phaseAt, type TriviaPublic } from '@/lib/trivia'

// Trivia on a phone: where a board's QR code lands. One question every 20 minutes from 10 a.m. to midnight. Answer while it is open; the answer appears for 30 seconds after.
const LETTERS = ['A', 'B', 'C', 'D']
interface Leader { name: string; pts: number; correct: number; played: number }

export default function TriviaPage() {
  const { user, loading, hasMemberAccess } = useAuth()
  const [t, setT] = useState<TriviaPublic | null>(null)
  const [skew, setSkew] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [picked, setPicked] = useState<Record<number, number>>({})
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [leaders, setLeaders] = useState<Leader[]>([])
  const asked = useRef<number | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await apiGetPublic<{ now: number; trivia: TriviaPublic | null }>('/api/trivia')
      setT(r.trivia); setSkew(r.now - Date.now())
    } catch { /* try again on the next tick */ }
  }, [])
  useEffect(() => {
    queueMicrotask(load)
    const i = setInterval(() => { if (!document.hidden) load() }, 3000)
    return () => clearInterval(i)
  }, [load])
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])
  useEffect(() => {
    const get = () => apiGetPublic<{ leaders: Leader[] }>('/api/trivia/leaderboard').then(r => setLeaders(r.leaders)).catch(() => {})
    queueMicrotask(get)
    const i = setInterval(() => { if (!document.hidden) get() }, 30_000)
    return () => clearInterval(i)
  }, [])
  // A reloaded phone asks what it already picked in this round.
  useEffect(() => {
    if (!t || !user || asked.current === t.slot) return
    asked.current = t.slot
    apiGet<{ choice: number | null }>(`/api/trivia/answer?slot=${t.slot}`).then(r => { if (r.choice != null) setPicked(p => ({ ...p, [t.slot]: r.choice as number })) }).catch(() => {})
  }, [t, user])

  const at = now + skew
  const phase = t ? phaseAt(t, at) : 'rest'
  const live = t && phase !== 'rest' ? t : null
  const mine = live ? picked[live.slot] : undefined
  const left = live ? Math.max(0, Math.ceil((live.closesAt - at) / 1000)) : 0

  const pick = async (i: number) => {
    if (!live) return
    if (!user) { openSignIn(); return }
    setBusy(true); setErr('')
    try { await api('/api/trivia/answer', { slot: live.slot, choice: i }); setPicked(p => ({ ...p, [live.slot]: i })) }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save your answer.') }
    finally { setBusy(false) }
  }

  const reveal = live?.phase === 'reveal' && phase === 'reveal'
  const open = live && phase === 'open'
  return (
    <main className="max-w-xl mx-auto px-4 py-8 space-y-6">
      <section className="hw-panel hw-big space-y-4">
        <p className="text-sm text-br-gold font-semibold">Babson Radio trivia</p>
        {!live && (
          <>
            <h1 className="text-2xl font-bold text-br-dk-text">No question right now</h1>
            <p className="text-br-dk-sub">A new question comes every 20 minutes from 10 a.m. to midnight. Keep this page open and it will show up here.</p>
          </>
        )}
        {live && (
          <>
            <div className="flex items-baseline justify-between text-sm text-br-dk-sub">
              <span>{live.show ? `${live.show}${live.by ? ` · from ${live.by}` : ''}` : live.cat === 'music' ? 'Music' : 'Babson'}</span>
              <span className="text-xl font-bold text-br-dk-text tabular-nums">{reveal ? 'Answer' : `${left}s`}</span>
            </div>
            <h1 className="text-2xl font-bold text-br-dk-text leading-snug">{live.q}</h1>
            <div className="grid gap-2">
              {live.options.map((o, i) => {
                const right = reveal && live.correct === i
                const wrong = reveal && mine === i && live.correct !== i
                return (
                  <button key={i} disabled={!open || mine !== undefined || busy || (!!user && !hasMemberAccess)} onClick={() => pick(i)}
                          className={`sk-key hw-pill text-left flex items-center gap-3 px-4 min-h-12 rounded-lg ${right ? 'ring-2 ring-green-400' : ''} ${wrong ? 'opacity-60 line-through' : ''} ${mine === i ? 'ring-2 ring-br-gold' : ''}`}>
                    <b className="w-7 h-7 shrink-0 rounded-full grid place-items-center bg-white/15 text-sm">{LETTERS[i]}</b>
                    <span className="flex-1 py-2">{o}</span>
                    {reveal && live.counts && <span className="text-sm opacity-80">{Math.round((live.counts[i] / Math.max(1, live.counts.reduce((a, b) => a + b, 0))) * 100)}%</span>}
                  </button>
                )
              })}
            </div>
            {err && <p className="text-sm text-red-300" role="alert">{err}</p>}
            {open && mine !== undefined && <p className="text-sm text-br-dk-sub">Locked in. The answer shows when the timer ends.</p>}
            {open && mine === undefined && !loading && !user && <p className="text-sm text-br-dk-sub">Tap an answer to sign in and play.</p>}
            {open && user && !hasMemberAccess && <p className="text-sm text-br-dk-sub">Trivia is for Babson members.</p>}
            {reveal && (
              <p className="text-base text-br-dk-text">
                {mine === undefined ? 'You did not answer this one.' : mine === live.correct ? 'Correct! Points are on the leaderboard.' : 'Not this time.'}
                {live.note ? <span className="block text-sm text-br-dk-sub mt-1">{live.note}</span> : null}
              </p>
            )}
          </>
        )}
      </section>

      {leaders.length > 0 && (
        <section className="hw-panel space-y-2">
          <h2 className="text-lg font-bold text-br-dk-text">This week&rsquo;s leaders</h2>
          <ol className="space-y-1 text-br-dk-text">
            {leaders.map((l, i) => <li key={i} className="flex justify-between"><span>{i + 1}. {l.name}</span><span className="tabular-nums">{l.pts}</span></li>)}
          </ol>
          <p className="text-xs text-br-dk-sub">100 points for a right answer, up to 50 more for being quick. Resets every Monday.</p>
        </section>
      )}
    </main>
  )
}
