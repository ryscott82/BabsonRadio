'use client'

import { useState, type FormEvent } from 'react'
import { api } from '@/lib/auth'
import ImagePicker from '@/components/ImagePicker'
import { eventMs, eventProblem } from '@/lib/eventForm'

const box = 'w-full rounded-lg px-3 min-h-11 text-base sk-field text-br-dk-text'

/** E-board and Admins: add an event to the Events page (and the poster maker) from the Bookings tab. The server refuses anyone else. */
export default function ScheduleEvent({ onDone }: { onDone: (title: string, startMs: number) => void }) {
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [place, setPlace] = useState('')
  const [details, setDetails] = useState('')
  const [image, setImage] = useState<{ url: string; path: string } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const s = eventMs(start), en = eventMs(end)
    const p = eventProblem(title, s, en, Date.now())
    if (p || s === null || en === null) { setErr(p); return }
    setBusy(true); setErr('')
    try {
      await api('/api/events/club', { title: title.trim(), startAt: s, endAt: en, place: place.trim(), details: details.trim(), imageUrl: image?.url ?? '', imagePath: image?.path ?? '' })
      onDone(title.trim(), s)
    } catch (er) { setErr(er instanceof Error ? er.message : 'Could not add the event.') }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-4">
      <label className="block"><span className="block text-sm text-br-dk-sub mb-1.5 font-display">Event name</span>
        <input className={box} maxLength={100} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block"><span className="block text-sm text-br-dk-sub mb-1.5 font-display">Starts</span>
          <input type="datetime-local" className={box} value={start} onChange={e => { setStart(e.target.value); if (!end) setEnd(e.target.value) }} /></label>
        <label className="block"><span className="block text-sm text-br-dk-sub mb-1.5 font-display">Ends</span>
          <input type="datetime-local" className={box} value={end} min={start} onChange={e => setEnd(e.target.value)} /></label>
      </div>
      <label className="block"><span className="block text-sm text-br-dk-sub mb-1.5 font-display">Place</span>
        <input className={box} maxLength={120} value={place} onChange={e => setPlace(e.target.value)} placeholder="Where it is" /></label>
      <label className="block"><span className="block text-sm text-br-dk-sub mb-1.5 font-display">Description</span>
        <textarea className={box} rows={3} maxLength={1000} value={details} onChange={e => setDetails(e.target.value)} placeholder="What people should know" /></label>
      <ImagePicker scope="show" value={image} onChange={setImage} />
      {err && <p role="alert" className="text-base text-br-red">{err}</p>}
      <button type="submit" disabled={busy} className="sk-key rounded-lg px-5 min-h-11 text-base font-semibold text-br-dk-text disabled:opacity-50">{busy ? 'Adding…' : 'Add event'}</button>
    </form>
  )
}
