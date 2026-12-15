'use client'

import { useCallback, useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { signInWithCustomToken } from 'firebase/auth'
import { auth, db } from '@/lib/firebase'
import { hostsWith, type CrewPerson } from '@/lib/crew'
import { attestHeaders, boothFetch, helper } from './helper'
import type { Show } from './ShowInfo'
import { DoorCode, Field, Key, Pop, T, Tick } from './es2/Stage'

/** The studio crew, on the studio PC while someone is signed in (the In the studio window on the panel). Other people who scan the door code join the crew (named on screen, added to the show's
 *  hosts); a crew member can take over with "Take control" (not while on air or recording). Takes the crew from each check-in (crew prop). */
export default function CrewPanel({ crew, driverName, sessionId, onAir, getToken, onToast }: { crew: CrewPerson[]; driverName: string; sessionId: string; onAir: boolean; getToken: () => Promise<string>; onToast: (text: string) => void }) {
  const [list, setList] = useState<CrewPerson[]>(crew)
  const [pick, setPick] = useState<CrewPerson | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [guests, setGuests] = useState<string[]>([])
  const [adding, setAdding] = useState(false)
  const [gName, setGName] = useState('')
  const [gEmail, setGEmail] = useState('')
  const [gOk, setGOk] = useState(false)
  const [seenSid, setSeenSid] = useState(sessionId)
  if (seenSid !== sessionId) { setSeenSid(sessionId); setGuests([]) }
  const [seen, setSeen] = useState(crew)
  if (seen !== crew) { setSeen(crew); setList(crew) }

  const addHost = useCallback(async (name: string) => {
    try {
      const tk = await getToken()
      const s = await helper<Show>('/show/get', { token: tk })
      const hosts = hostsWith(s.hosts ?? [], driverName, name)
      if (hosts.length !== (s.hosts ?? []).length) await helper('/show/set', { token: tk, title: s.title, hosts, description: s.description, category: s.category })
    } catch { /* the host list can still be edited by hand in Show info */ }
  }, [getToken, driverName])

  useEffect(() => {
    let first = true, last = ''
    return onSnapshot(doc(db, 'boothDoorPing', 'latest'), snap => {
      const claimId = String(snap.get('claimId') ?? '')
      if (first) { first = false; last = claimId; return }
      if (!claimId || claimId === last) return
      last = claimId
      void (async () => {
        try {
          const h = await attestHeaders()
          const r = await boothFetch<{ crew?: boolean; firstName: string; name: string; members: CrewPerson[] }>('/api/booth/door-claim', { claimId, nonce: h['x-booth-nonce'], sig: h['x-booth-sig'] })
          if (!r.crew) return
          setList(r.members); onToast(`${r.firstName} joined the studio`)
          void addHost(r.name || r.firstName)
        } catch { /* expired or not for this PC */ }
      })()
    }, () => {})
  }, [addHost, onToast])

  const addGuest = async () => {
    setBusy(true); setErr('')
    try {
      const h = await attestHeaders()
      const r = await boothFetch<{ name: string }>('/api/booth/guest-add', { sessionId, name: gName, email: gEmail, wantsLink: gOk, nonce: h['x-booth-nonce'], sig: h['x-booth-sig'] })
      setGuests(g => [...g, r.name]); onToast(`${r.name} added as a guest`)
      void addHost(gName.trim())
      setAdding(false); setGName(''); setGEmail(''); setGOk(false)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.') }
    setBusy(false)
  }

  const takeOver = async () => {
    if (!pick) return
    setBusy(true); setErr('')
    try {
      const h = await attestHeaders()
      const r = await boothFetch<{ customToken: string }>('/api/booth/takeover', { uid: pick.uid, nonce: h['x-booth-nonce'], sig: h['x-booth-sig'] })
      await signInWithCustomToken(auth, r.customToken)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.'); setBusy(false) }
  }

  return (
    <>
      <div id="hostlist" className="lw row px" aria-label="In the studio">
        <span>{driverName || '…'}</span>
        {list.map(p => (
          <button key={p.uid} type="button" className="px" disabled={onAir} title={onAir ? 'Take control opens when the show ends.' : `Take control as ${p.firstName || p.name}`} onClick={() => { setErr(''); setPick(p) }}>
            <span className="inv">&nbsp;{p.firstName || p.name}&nbsp;</span>
          </button>
        ))}
        {guests.map((g, i) => <span key={i} title="Guest">{g}</span>)}
        <button type="button" className="px" title="Add another user: members scan the code, guests type their name" onClick={() => { setErr(''); setAdding(true) }}><span className="inv">&nbsp;+ Add&nbsp;</span></button>
      </div>
      {list.length > 0 && <div className="eng s hint">{onAir ? 'Take control opens when the show ends' : 'Tap a name to hand over control'}</div>}
      {adding && (
        <Pop id="pop-crew" title="Add someone to the studio" onClose={() => setAdding(false)} plain>
          <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
            <div style={{ width: 150, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <T b>Members</T>
              <T s>Scan with your phone to join the studio. You are added to the show.</T>
              <DoorCode size={132} caption="Scan to join" />
            </div>
            <form style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }} onSubmit={e => { e.preventDefault(); void addGuest() }}>
              <T b>Guests (no account)</T>
              <Field placeholder="Name" value={gName} maxLength={60} autoFocus aria-label="Guest name" onChange={e => setGName(e.target.value)} />
              <Field placeholder="Email" type="email" value={gEmail} maxLength={200} aria-label="Guest email" onChange={e => setGEmail(e.target.value)} />
              <Tick id="gok" on={gOk} onChange={setGOk}>Email me a link to the show</Tick>
              <T s>Listed as a host. We keep the email with this show.</T>
              {err && <T warn role="alert">{err}</T>}
              <div className="keys">
                <Key onClick={() => setAdding(false)} disabled={busy}>Cancel</Key>
                <Key size="green-150x28" onClick={() => void addGuest()} disabled={busy || !gName.trim() || !gEmail.trim()}>Add guest</Key>
              </div>
            </form>
          </div>
        </Pop>
      )}
      {pick && (
        <Pop id="pop-take" title={`Take control as ${pick.firstName || pick.name}?`} onClose={() => setPick(null)} plain>
          <T>{driverName} stays in the studio. {pick.firstName || pick.name} runs the panel from now on.</T>
          {err && <T warn role="alert">{err}</T>}
          <div className="keys">
            <Key onClick={() => setPick(null)} disabled={busy}>Cancel</Key>
            <Key size="green-150x28" onClick={() => void takeOver()} disabled={busy}>Take control</Key>
          </div>
        </Pop>
      )}
    </>
  )
}
