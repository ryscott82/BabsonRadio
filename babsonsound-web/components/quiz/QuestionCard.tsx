'use client'

import { useRef, useState } from 'react'
import type { QuizQuestion, QuizTopic } from '@/lib/training'
import { LIMITS, TOPICS, TOPIC_LABEL, answerLetter, checkQuestion, longestIsRight } from '@/lib/quizBank'

// One quiz question as an editable card (Settings > Training quiz). Tablet and desktop: every card is editable where it sits and saves by itself when you
// leave a field (inline). Phones: the same fields in a full page with Back and Save (the list on the previous page flips to this one).

export type Draft = { id?: string; topic: QuizTopic; q: string; options: string[]; answer: number; why: string }
export const emptyDraft = (topic: QuizTopic = 'studio'): Draft => ({ topic, q: '', options: ['', '', '', ''], answer: 0, why: '' })
export const toDraft = (q: QuizQuestion): Draft => ({ id: q.id, topic: q.topic, q: q.q, options: [...q.options], answer: q.answer, why: q.why })

const field = 'ops-field w-full min-h-11'
const link = 'text-base text-white font-semibold underline underline-offset-2'

export default function QuestionCard({ initial, number, mode, busy, canDelete = true, onSave, onDelete, onDuplicate, onClose }: {
  initial: Draft
  number?: number
  mode: 'inline' | 'phone'
  busy: boolean
  canDelete?: boolean
  onSave: (d: Draft) => Promise<boolean>
  onDelete?: () => void
  onDuplicate?: () => void
  onClose?: () => void
}) {
  const [d, setD] = useState<Draft>(initial)
  const [dirty, setDirty] = useState(false)
  const [state, setState] = useState<'' | 'saving' | 'saved'>('')
  const last = useRef(JSON.stringify(initial))
  const isNew = !initial.id
  // The answer index has to follow its text when blank answers are dropped.
  const prepared = (x: Draft): Draft => {
    const keep = x.options.map((o, i) => ({ o, i })).filter(r => r.o.trim())
    return { ...x, options: keep.map(r => r.o), answer: Math.max(0, keep.findIndex(r => r.i === x.answer)) }
  }
  const check = checkQuestion(prepared(d), new Set())
  const weak = check.ok && longestIsRight(check.question.options, check.question.answer)


  async function save() {
    if (!check.ok) return false
    const snapshot = JSON.stringify(prepared(d))
    if (snapshot === last.current && !isNew) { setDirty(false); return true }
    setState('saving')
    const ok = await onSave(prepared(d))
    if (ok) { last.current = snapshot; setDirty(false); setState('saved') } else setState('')
    return ok
  }
  const change = (n: Draft) => { setD(n); setDirty(true); setState('') }
  // Inline cards save when focus leaves the card (not when it moves between its own fields).
  const onBlurCard = (e: React.FocusEvent<HTMLElement>) => {
    if (mode !== 'inline' || isNew || !dirty) return
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    void save()
  }

  return (
    <section className="ops-card overflow-hidden" aria-label={isNew ? 'New question' : `Question ${number ?? ''}`} onBlur={onBlurCard}>
      <div className="flex flex-wrap items-center gap-3 px-4 py-2 bg-white/10 text-base text-white">
        {number != null && <b>{number}</b>}
        <select aria-label="Topic" value={d.topic} onChange={e => change({ ...d, topic: e.target.value as QuizTopic })} className="ops-field min-h-11">
          {TOPICS.map(t => <option key={t} value={t}>{TOPIC_LABEL[t]}</option>)}
        </select>
        <span className="ml-auto flex items-center gap-4">
          {mode === 'inline' && !isNew && <span className="text-sm" role="status">{state === 'saving' || busy ? 'Saving…' : dirty ? 'Unsaved' : state === 'saved' ? 'Saved' : ''}</span>}
          {onDuplicate && !isNew && <button type="button" className={link} onClick={onDuplicate}>Duplicate</button>}
          {onDelete && canDelete && !isNew && <button type="button" className={link} onClick={onDelete}>Delete</button>}
        </span>
      </div>
      <div className="p-4 space-y-4">
        <label className="block space-y-1"><span className="text-sm font-semibold tracking-wide uppercase text-white">Question</span>
          <textarea value={d.q} maxLength={LIMITS.q} rows={2} onChange={e => change({ ...d, q: e.target.value })} className={field} />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold tracking-wide uppercase text-white">Answers (tap the circle for the right one)</legend>
          {d.options.map((o, i) => (
            <div key={i} className={`flex items-center gap-3 ${d.answer === i ? 'bg-white/10 -mx-2 px-2 py-1' : ''}`}>
              <input type="radio" name={`right-${initial.id ?? 'new'}`} className="size-5" aria-label={`Answer ${answerLetter(i)} is right`} checked={d.answer === i} onChange={() => change({ ...d, answer: i })} />
              <span className="text-base text-white w-5">{answerLetter(i)}</span>
              <input value={o} maxLength={LIMITS.option} onChange={e => change({ ...d, options: d.options.map((x, j) => (j === i ? e.target.value : x)) })} className={field} aria-label={`Answer ${answerLetter(i)}`} />
              {d.options.length > LIMITS.minOptions && (
                <button type="button" aria-label={`Remove answer ${answerLetter(i)}`} className="text-white text-xl px-2 min-h-11"
                  onClick={() => change({ ...d, options: d.options.filter((_, j) => j !== i), answer: d.answer === i ? 0 : d.answer > i ? d.answer - 1 : d.answer })}>×</button>
              )}
            </div>
          ))}
          {d.options.length < LIMITS.maxOptions && <button type="button" className={link} onClick={() => change({ ...d, options: [...d.options, ''] })}>Add an answer</button>}
        </fieldset>
        <label className="block space-y-1"><span className="text-sm font-semibold tracking-wide uppercase text-white">Why (shown to people who get it wrong)</span>
          <textarea value={d.why} maxLength={LIMITS.why} rows={2} onChange={e => change({ ...d, why: e.target.value })} className={field} />
        </label>
        {weak && <p className="text-base text-white">Heads up: the right answer is the longest one, which gives it away. Make the others as long, or shorten this one.</p>}
        {!check.ok && (d.q || d.why) && <p className="text-base text-white">{check.error}</p>}
        {(mode === 'phone' || isNew) && (
          <div className="flex flex-wrap gap-3">
            <button type="button" className="ops-btn px-4 min-h-11 disabled:opacity-50" disabled={busy || !check.ok} onClick={async () => { if (await save()) onClose?.() }}>
              {busy ? 'Saving…' : isNew ? 'Add question' : 'Save'}
            </button>
            {onClose && <button type="button" className="ops-btn px-4 min-h-11" onClick={onClose}>{isNew ? 'Cancel' : 'Back'}</button>}
          </div>
        )}
      </div>
    </section>
  )
}
