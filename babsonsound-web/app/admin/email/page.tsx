'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { api, apiGet } from '@/lib/auth'
import { TEMPLATES } from '@/lib/mailTemplateDefs'
import { BUILTIN_VARS, OVERRIDE_LIMITS, effective, renderTemplate, sampleValues, type Override, type TemplateDef } from '@/lib/mailTemplates'

interface Stats {
  day: number; month: number; bulkToday: number; queued: number
  limits: { dayHard: number; monthHard: number; dayRoutine: number; monthRoutine: number; bulkDay: number; bulkMonth: number }
  room: { A: number; B: number; C: number }
}
interface Data { stats: Stats; overrides: Record<string, Override> }

const PRIORITY: Record<string, string> = { A: 'Always sent', B: 'Account and show mail', C: 'List mail, may wait' }
const isOn = (d: TemplateDef, o?: Override) => (d.locked ? true : (o?.enabled ?? d.defaultOn))

function Meter({ label, used, limit, soft }: { label: string; used: number; limit: number; soft: number }) {
  const pct = Math.min(100, Math.round((used / limit) * 100))
  return (
    <div className="sk-field rounded-lg px-3 py-2 flex-1 min-w-[220px]">
      <p className="text-xs text-br-dk-sub">{label}</p>
      <p className="text-br-dk-text text-xl tabular-nums">{used} <span className="text-sm text-br-dk-sub">of {limit}</span></p>
      <div className="h-1.5 rounded bg-br-dk-border mt-2 overflow-hidden"><div className={`h-full ${used >= soft ? 'bg-br-red' : 'bg-br-gold'}`} style={{ width: `${pct}%` }} /></div>
      <p className="text-xs text-br-dk-sub mt-1">Routine mail stops at {soft}. The rest is kept for strikes, sign-in mail and show decisions.</p>
    </div>
  )
}

export default function EmailSettingsPage() {
  const { user, isAdmin, loading } = useAuth()
  const router = useRouter()
  const [d, setD] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => { if (!loading && (!user || !isAdmin)) router.replace('/') }, [loading, user, isAdmin, router])
  const load = useCallback(async () => {
    try { setD(await apiGet<Data>('/api/admin/email')) } catch (e) { setError(e instanceof Error ? e.message : 'Could not load.') }
  }, [])
  useEffect(() => { if (user && isAdmin) queueMicrotask(load) }, [user, isAdmin, load])

  async function save(body: Record<string, unknown>, done = 'Saved.') {
    setError(''); setNotice('')
    try { await api('/api/admin/email', body); setNotice(done); await load(); return true }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save.'); return false }
  }

  if (loading || !user || !isAdmin || !d) return <div className="min-h-[60vh]" />
  const s = d.stats
  return (
    <div className="px-5 lg:px-8 py-6 space-y-5">
      <div className="flex items-baseline gap-3 border-b border-br-dk-border pb-3">
        <Link href="/admin" className="text-br-dk-sub text-xs">Settings</Link>
        <h1 className="text-br-dk-text text-base font-semibold">Email</h1>
      </div>
      {error && <p role="alert" className="text-sm text-br-red">{error}</p>}
      {notice && <p role="status" className="text-sm text-br-gold">{notice}</p>}

      <div className="sk-raised p-4 space-y-3">
        <p className="text-sm text-br-dk-text font-medium">Emails sent</p>
        <div className="flex flex-wrap gap-3">
          <Meter label="Today" used={s.day} limit={s.limits.dayHard} soft={s.limits.dayRoutine} />
          <Meter label="This month" used={s.month} limit={s.limits.monthHard} soft={s.limits.monthRoutine} />
        </div>
        <p className="text-sm text-br-dk-sub">
          {s.queued ? `${s.queued} waiting to go out. ` : 'Nothing is waiting. '}
          List mail (birthdays, invites, campaigns) uses at most {s.limits.bulkDay} a day, {s.bulkToday} so far today, and waits for the next day when it is used up.
          For a message to everyone, copy it from below and send it through Babson Belong instead.
        </p>
      </div>

      <ul className="space-y-2">
        {TEMPLATES.map(def => (
          <TemplateRow key={def.key} def={def} o={d.overrides[def.key]} isOpen={open === def.key}
            toggleOpen={() => setOpen(open === def.key ? null : def.key)} save={save} />
        ))}
      </ul>
    </div>
  )
}

function TemplateRow({ def, o, isOpen, toggleOpen, save }: {
  def: TemplateDef; o?: Override; isOpen: boolean; toggleOpen: () => void
  save: (body: Record<string, unknown>, done?: string) => Promise<boolean>
}) {
  const on = isOn(def, o)
  const edited = !!(o?.subject || o?.headline || o?.body || o?.buttonLabel)
  return (
    <li className="sk-raised rounded-xl">
      <div className="flex items-center gap-3 p-3">
        <button type="button" onClick={toggleOpen} aria-expanded={isOpen} className="flex-1 min-w-0 text-left">
          <span className="text-sm text-br-dk-text font-medium">{def.name}</span>
          {edited && <span className="text-xs text-br-gold ml-2">edited</span>}
          <span className="block text-xs text-br-dk-sub">{def.when}</span>
        </button>
        <span className="text-xs text-br-dk-sub hidden sm:block">{PRIORITY[def.priority]}</span>
        <label className="flex items-center gap-2 text-sm text-br-dk-text shrink-0">
          <input type="checkbox" checked={on} disabled={def.locked} onChange={e => save({ key: def.key, enabled: e.target.checked }, e.target.checked ? `${def.name} is on.` : `${def.name} is off.`)} />
          {def.locked ? 'Always on' : on ? 'On' : 'Off'}
        </label>
      </div>
      {isOpen && <Editor def={def} o={o} save={save} />}
    </li>
  )
}

function Editor({ def, o, save }: { def: TemplateDef; o?: Override; save: (body: Record<string, unknown>, done?: string) => Promise<boolean> }) {
  const base = useMemo(() => effective(def, o), [def, o])
  const [subject, setSubject] = useState(base.subject)
  const [headline, setHeadline] = useState(base.headline)
  const [body, setBody] = useState(base.body)
  const [button, setButton] = useState(base.buttonLabel)
  const [copied, setCopied] = useState('')

  const draft: Override = { subject, headline, body, buttonLabel: button }
  const r = useMemo(() => renderTemplate(def, sampleValues(def), draft), [def, subject, headline, body, button]) // eslint-disable-line react-hooks/exhaustive-deps
  const vars = { ...BUILTIN_VARS, ...def.vars }
  const field = 'sk-field rounded-lg px-3 py-2 text-sm text-br-dk-text w-full'

  async function copy(what: 'email' | 'html' | 'subject') {
    try {
      if (what === 'subject') await navigator.clipboard.writeText(r.subject)
      else if (what === 'html') await navigator.clipboard.writeText(r.html)
      else await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([r.html], { type: 'text/html' }), 'text/plain': new Blob([r.text], { type: 'text/plain' }) })])
      setCopied(what === 'email' ? 'Email copied. Paste it into Belong.' : what === 'html' ? 'HTML copied.' : 'Subject copied.')
    } catch { setCopied('Your browser blocked copying. Try Copy HTML.') }
  }

  return (
    <div className="border-t border-br-dk-border p-3 grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <label className="block text-xs text-br-dk-sub">Subject
          <input className={field} value={subject} maxLength={OVERRIDE_LIMITS.subject} onChange={e => setSubject(e.target.value)} />
        </label>
        <label className="block text-xs text-br-dk-sub">Headline
          <input className={field} value={headline} maxLength={OVERRIDE_LIMITS.headline} onChange={e => setHeadline(e.target.value)} />
        </label>
        <label className="block text-xs text-br-dk-sub">Message (a blank line starts a new paragraph)
          <textarea className={`${field} min-h-[180px]`} value={body} maxLength={OVERRIDE_LIMITS.body} onChange={e => setBody(e.target.value)} />
        </label>
        {def.button && (
          <label className="block text-xs text-br-dk-sub">Button label
            <input className={field} value={button} maxLength={OVERRIDE_LIMITS.buttonLabel} onChange={e => setButton(e.target.value)} />
          </label>
        )}
        <details className="text-xs text-br-dk-sub">
          <summary className="cursor-pointer">Placeholders you can use</summary>
          <p className="mt-1">Write them in double curly braces, like {'{{first_name}}'}. Wrap text in {'{{#name}}...{{/name}}'} to show it only when there is a value.</p>
          <ul className="mt-1 space-y-0.5">{Object.entries(vars).map(([k, v]) => <li key={k}><code>{`{{${k}}}`}</code> {v}</li>)}</ul>
        </details>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="sk-field rounded-lg px-3 py-2 text-sm text-br-dk-text"
            onClick={() => { const same = (v: string, d: string) => (v.trim() === d.trim() ? '' : v) /* text that matches the original is not an edit */; save({ key: def.key, subject: same(subject, def.subject), headline: same(headline, def.headline), body: same(body, def.body), ...(def.button ? { buttonLabel: same(button, def.button.label) } : {}) }, `${def.name} saved.`) }}>Save</button>
          <button type="button" className="sk-field rounded-lg px-3 py-2 text-sm text-br-dk-sub"
            onClick={async () => { if (await save({ key: def.key, reset: true }, `${def.name} is back to the original.`)) { setSubject(def.subject); setHeadline(def.headline); setBody(def.body); setButton(def.button?.label ?? '') } }}>Back to the original</button>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs text-br-dk-sub">Subject: <span className="text-br-dk-text">{r.subject}</span></p>
        <iframe title={`Preview of ${def.name}`} sandbox="" srcDoc={`<!doctype html><html><body style="margin:0">${r.html}</body></html>`} className="w-full h-[480px] rounded-lg border border-br-dk-border bg-white" />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="sk-field rounded-lg px-3 py-2 text-sm text-br-dk-text" onClick={() => copy('email')}>Copy email</button>
          <button type="button" className="sk-field rounded-lg px-3 py-2 text-sm text-br-dk-sub" onClick={() => copy('html')}>Copy HTML</button>
          <button type="button" className="sk-field rounded-lg px-3 py-2 text-sm text-br-dk-sub" onClick={() => copy('subject')}>Copy subject</button>
        </div>
        {copied && <p role="status" className="text-xs text-br-gold">{copied}</p>}
        <p className="text-xs text-br-dk-sub">The preview uses example names and links. Every style is written into the email itself, so it looks the same pasted into Belong.</p>
      </div>
    </div>
  )
}
