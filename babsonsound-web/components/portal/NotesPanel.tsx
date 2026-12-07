'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, apiDelete, apiGet } from '@/lib/auth'
import { roleLabel } from '@/lib/roleLabel'
import type { StaffNote } from '@/lib/staffNotes'

type Row = StaffNote & { canDelete: boolean }
const when = (ms: number) => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** Notes and notices for the e-board. An important note shows at the top of the E-board overview for two weeks. */
export default function NotesPanel() {
  const [notes, setNotes] = useState<Row[] | null>(null)
  const [text, setText] = useState('')
  const [important, setImportant] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => { apiGet<{ notes: Row[] }>('/api/portal/notes').then(r => setNotes(r.notes)).catch(e => { setErr(e instanceof Error ? e.message : 'Could not load.'); setNotes([]) }) }, [])
  useEffect(() => { queueMicrotask(load) }, [load])

  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    if (!text.trim()) { setErr('Write the note first.'); return }
    setBusy(true)
    try { await api('/api/portal/notes', { text: text.trim(), important }); setText(''); setImportant(false); load() } catch (x) { setErr(x instanceof Error ? x.message : 'Could not save.') }
    setBusy(false)
  }
  async function remove(id: string) { try { await apiDelete('/api/portal/notes', { id }); load() } catch (x) { setErr(x instanceof Error ? x.message : 'Could not remove.') } }

  return (
    <div className="px-5 lg:px-8 py-6 space-y-5 max-w-3xl">
      <h1 className="text-4xl font-light leading-tight">Notes for the e-board</h1>
      <p className="text-base">Leave a note for the board to see. Mark it important and it shows at the top of the E-board overview for two weeks.</p>
      <form onSubmit={add} className="ops-card p-5 space-y-3">
        <label className="block text-base">Note
          <textarea className="ops-field w-full mt-1 min-h-24" value={text} maxLength={1000} onChange={e => setText(e.target.value)} />
        </label>
        <label className="flex items-center gap-3 text-base min-h-11"><input type="checkbox" className="w-5 h-5" checked={important} onChange={e => setImportant(e.target.checked)} />Important: show it on the overview</label>
        {err && <p role="alert" className="text-base font-semibold">{err}</p>}
        <button type="submit" disabled={busy} className="ops-btn px-5 min-h-11 disabled:opacity-50">Post note</button>
      </form>
      {!notes ? <div className="ops-card min-h-[6rem] p-4" aria-busy="true" /> : notes.length === 0 ? <p className="text-base">No notes yet.</p> : (
        <ul className="ops-card divide-y divide-white/25">
          {notes.map(n => (
            <li key={n.id} className="p-4 space-y-1">
              <p className="text-base whitespace-pre-wrap break-words">{n.important && <span className="font-semibold">Important. </span>}{n.text}</p>
              <p className="text-base opacity-90">{n.byName} ({roleLabel(n.byLevel)}) · {when(n.at)}{n.canDelete && <button type="button" className="underline underline-offset-2 ml-3" onClick={() => void remove(n.id)}>Remove</button>}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
