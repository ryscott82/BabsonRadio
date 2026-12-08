'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, apiDelete, apiGet } from '@/lib/auth'
import { roleLabel } from '@/lib/roleLabel'
import type { StaffNote } from '@/lib/staffNotes'
import { Avatar, Card, Chip, ErrorLine, Page, Skeleton, btn, field } from '@/components/paper/kit'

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
    <Page title="Notes for the e-board" sub="Leave a note for the board to see">
      <Card title="Write a note">
        <form onSubmit={add} className="space-y-3">
          <textarea className={`${field} py-3 min-h-28`} value={text} maxLength={1000} onChange={e => setText(e.target.value)} aria-label="Note" placeholder="What should the board know?" />
          <label className="flex items-center gap-3 text-lg min-h-11"><input type="checkbox" className="w-5 h-5" checked={important} onChange={e => setImportant(e.target.checked)} />Important: show it at the top of the E-board home for two weeks</label>
          {err && <ErrorLine>{err}</ErrorLine>}
          <button type="submit" disabled={busy} className={btn}>Post note</button>
        </form>
      </Card>
      {!notes ? <Skeleton h={120} /> : notes.length === 0 ? <p className="text-lg">No notes yet.</p> : (
        <ul className="space-y-3">
          {notes.map(n => (
            <li key={n.id} className={`rounded-[14px] border p-4 flex gap-3 ${n.important ? 'bg-[#fff3cf] border-[#e3cf8f]' : 'bg-white border-[#d9d0b8]'}`}>
              <Avatar name={n.byName} />
              <div className="flex-1 min-w-0 space-y-1">
                <p className="text-lg whitespace-pre-wrap break-words">{n.text}</p>
                <p className="text-base opacity-75">{n.byName} ({roleLabel(n.byLevel)}) · {when(n.at)} {n.important && <Chip tone="warn">Important</Chip>}{n.canDelete && <button type="button" className="pp underline ml-3 text-[#0f5233]" onClick={() => void remove(n.id)}>Remove</button>}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
