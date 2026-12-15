'use client'

import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/auth'
import { errText, helper } from './helper'
import { Area, Field, Key, Pop, T } from './es2/Stage'

export const SHOW_CATEGORIES = ['Music', 'Interview', 'Podcast', 'Talk', 'News']
export interface Show { title: string; hosts: string[]; description: string; category: string; /** Clean show or Explicit show, from the booth's checks. */ rating?: 'clean' | 'explicit' | ''; onAir?: boolean }

/** Name the show and who is on it. Shown in the library when the show is archived. Open it any time: changes are saved on this PC as you type,
 *  so it can be edited during the show, and whatever it says when the show ends is what the archive gets. */
export default function ShowInfo({ getToken, live, onClose }: { getToken: () => Promise<string>; live: boolean; onClose: () => void }) {
  const [show, setShow] = useState<Show | null>(null)
  const [hosts, setHosts] = useState('')
  const [state, setState] = useState<'' | 'saving' | 'saved'>('')
  const [error, setError] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef<Show | null>(null)

  useEffect(() => {
    let off = false
    ;(async () => {
      try {
        const s = await helper<Show>('/show/get', { token: await getToken() })
        if (off) return
        latest.current = s; setShow(s); setHosts(s.hosts.join(', '))
      } catch (e) { if (!off) setError(errText(e)) }
    })()
    return () => { off = true }
  }, [getToken])

  const flush = async () => {
    const s = latest.current
    if (!s) return
    setState('saving'); setError('')
    try { await api('/api/booth/check-text', { texts: [s.title, ...s.hosts, s.description] }); await helper('/show/set', { token: await getToken(), title: s.title, hosts: s.hosts, description: s.description, category: s.category, rating: s.rating ?? '' }); setState('saved') }
    catch (e) { setError(errText(e)); setState('') }
  }
  const change = (patch: Partial<Show>) => {
    if (!latest.current) return
    latest.current = { ...latest.current, ...patch }; setShow(latest.current)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void flush() }, 700)
  }
  // Closing the window saves what is still waiting.
  const close = async () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; await flush() } onClose() }

  return (
    <Pop id="pop-show" title="Show details" onClose={() => void close()} lg>
      <T>{live ? 'You can change this during the show. ' : ''}This is how the show is named in the Babson Sound library after it ends.</T>
      {!show ? <T warn={!!error}>{error || 'Loading…'}</T> : (
        <>
          <T s b>Show name</T>
          <Field value={show.title} onChange={e => change({ title: e.target.value })} maxLength={80} autoFocus placeholder="Friday Night Mix" aria-label="Show name" />
          <T s b>Who’s on the show (separate with commas)</T>
          <Field value={hosts} onChange={e => { setHosts(e.target.value); change({ hosts: e.target.value.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean) }) }}
                 placeholder="Pat Doe, Kim Roe" aria-label="Who is on the show" />
          <T s b>Type</T>
          <div className="row" role="group" aria-label="Type of show">
            {SHOW_CATEGORIES.map(c => <Key key={c} size="metal-104x26" on={show.category === c} aria-pressed={show.category === c} onClick={() => change({ category: show.category === c ? '' : c })}>{c}</Key>)}
          </div>
          <T s b>About the show (optional)</T>
          <Area rows={4} value={show.description} onChange={e => change({ description: e.target.value })} maxLength={500} aria-label="About the show" />
        </>
      )}
      {error && show && <T warn role="alert">{error}</T>}
      <div className="keys" style={{ alignItems: 'center' }}>
        <T s>{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : ''}</T>
        <Key size="green-150x28" onClick={() => void close()}>Done</Key>
      </div>
    </Pop>
  )
}
