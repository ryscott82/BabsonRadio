'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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

const isOn = (d: TemplateDef, o?: Override) => (d.locked ? true : (o?.enabled ?? d.defaultOn))

/** The list on the left, grouped the way people think about them. A template not listed here lands in Other. */
const GROUPS: [string, string[]][] = [
  ['Account', ['verifyEmail', 'welcome', 'passwordReset', 'emailChange', 'setPassword', 'studioInvite', 'verifyReminder', 'accountDeleted', 'friendInvite']],
  ['Shows', ['showApproved', 'showDeclined', 'requestCancelled', 'showChanged', 'changeAnswered', 'showReminder', 'recordingUploaded', 'episodeReady']],
  ['Studio and training', ['bookingConfirmed', 'bookingReleased', 'trainingEnds', 'trainingGranted']],
  ['Strikes', ['strike1', 'strike2', 'strike3', 'studioBan', 'strikeLifted', 'lateCancel']],
  ['Events and extras', ['eventSignup', 'feedbackReceipt', 'birthday']],
  ['Campaigns (copy into Belong)', ['launch', 'leadership', 'eventAnnouncement']],
  ['For staff', ['deadAir', 'usageAlert', 'usageReminder', 'adminDigest', 'mailLimit', 'newRole', 'weeklyOverview', 'decideSoon']],
]
function grouped(): [string, TemplateDef[]][] {
  const by = new Map(TEMPLATES.map(t => [t.key, t]))
  const used = new Set(GROUPS.flatMap(g => g[1]))
  const out = GROUPS.map(([n, keys]) => [n, keys.map(k => by.get(k)).filter((t): t is TemplateDef => !!t)] as [string, TemplateDef[]])
  const rest = TEMPLATES.filter(t => !used.has(t.key))
  return rest.length ? [...out, ['Other', rest]] : out
}

function Meter({ label, used, limit, soft }: { label: string; used: number; limit: number; soft: number }) {
  const pct = Math.min(100, Math.round((used / limit) * 100))
  return (
    <span className="inline-flex items-center gap-2 text-sm text-br-dk-sub" title={`Routine mail stops at ${soft}. The rest is kept for strikes, sign-in mail and show decisions.`}>
      {label} <span className="text-br-dk-text tabular-nums">{used} of {limit.toLocaleString()}</span>
      <span className="inline-block w-24 h-1.5 rounded bg-br-dk-border overflow-hidden"><span className={`block h-full ${used >= soft ? 'bg-br-red' : 'bg-br-gold'}`} style={{ width: `${pct}%` }} /></span>
    </span>
  )
}

function Switch({ on, disabled, label, onChange }: { on: boolean; disabled?: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={e => { e.stopPropagation(); onChange(!on) }}
      className="relative shrink-0 w-10 h-6 rounded-full transition-colors" style={{ background: on ? 'var(--br-accent, #0B6B47)' : '#c9c1ad' }}>
      <span className="absolute top-[3px] w-[18px] h-[18px] rounded-full bg-white shadow transition-all" style={{ left: on ? 19 : 3 }} />
    </button>
  )
}

export default function EmailSettingsPage() {
  const { user, isAdmin, loading } = useAuth()
  const router = useRouter()
  const [d, setD] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [sel, setSel] = useState<string>(TEMPLATES[0].key)
  // Phones and tablets flip between two views: the list, then one email to edit with a Back button. A computer shows both side by side.
  const [editing, setEditing] = useState(false)
  const open = (k: string) => { setSel(k); setEditing(true); window.scrollTo({ top: 0 }) }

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
  const def = TEMPLATES.find(t => t.key === sel) ?? TEMPLATES[0]
  return (
    <div className="px-5 lg:px-8 py-6 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-br-dk-border pb-3">
        <div>
          <div className="flex items-baseline gap-3">
            <Link href="/admin" className="text-br-dk-sub text-xs">Settings</Link>
            <h1 className="text-br-dk-text text-base font-semibold">Email</h1>
          </div>
          <p className="text-sm text-br-dk-sub mt-1">Pick an email, then click any text in it to change the wording.</p>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <Meter label="Today" used={s.day} limit={s.limits.dayHard} soft={s.limits.dayRoutine} />
          <Meter label="This month" used={s.month} limit={s.limits.monthHard} soft={s.limits.monthRoutine} />
          {s.queued > 0 && <span className="text-sm text-br-dk-sub">{s.queued} waiting to go out</span>}
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-br-red">{error}</p>}
      {notice && <p role="status" className="text-sm text-br-gold">{notice}</p>}

      <div className="grid gap-5 lg:grid-cols-[300px_1fr] items-start">
        <nav aria-label="Emails" className={`${editing ? 'hidden lg:block' : ''} sk-raised rounded-xl p-2 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto`}>
          {grouped().map(([g, list]) => (
            <div key={g} className="mb-2">
              <p className="px-2 pt-2 pb-1 text-xs font-semibold text-br-dk-sub">{g}</p>
              {list.map(t => {
                const o = d.overrides[t.key], on = isOn(t, o), edited = !!(o?.subject || o?.headline || o?.body || o?.buttonLabel)
                return (
                  <div key={t.key} role="button" tabIndex={0} aria-current={t.key === sel ? 'true' : undefined}
                    onClick={() => open(t.key)} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(t.key) } }}
                    className={`flex items-center gap-2 px-2 py-2 rounded-lg cursor-pointer text-sm ${t.key === sel ? 'em-sel' : ''}`}>
                    <span className="flex-1 min-w-0 text-br-dk-text">{t.name}{edited && <span className="text-xs text-br-gold ml-1.5">edited</span>}</span>
                    {t.locked ? <span className="text-xs text-br-dk-sub shrink-0">Always on</span>
                      : t.priority === 'C' && g.startsWith('Campaigns') ? <span className="text-xs text-br-dk-sub shrink-0">By hand</span>
                      : <span onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}><Switch on={on} label={`${t.name}: ${on ? 'on' : 'off'}`} onChange={v => save({ key: t.key, enabled: v }, v ? `${t.name} is on.` : `${t.name} is off.`)} /></span>}
                  </div>
                )
              })}
            </div>
          ))}
        </nav>
        <div className={`${editing ? '' : 'hidden lg:block'} min-w-0 space-y-3`}>
          <button type="button" className="lg:hidden sk-key inline-flex items-center gap-2 px-4 min-h-11 text-base" onClick={() => setEditing(false)}>
            <span aria-hidden>←</span> All emails
          </button>
          <Editor key={def.key} def={def} o={d.overrides[def.key]} save={save} campaign={GROUPS[5][1].includes(def.key)} />
        </div>
      </div>
      <p className="text-xs text-br-dk-sub">List mail (birthdays, invites, campaigns) uses at most {s.limits.bulkDay} a day ({s.bulkToday} so far today) and waits for the next day when it is used up. For a message to everyone, copy a campaign and send it through Babson Belong.</p>
    </div>
  )
}

/** A field that looks like the email text it edits and grows with what is typed. */
function Grow({ value, onChange, className, style, label, max, onFocus }: { value: string; onChange: (v: string) => void; className?: string; style?: React.CSSProperties; label: string; max: number; onFocus: (el: HTMLTextAreaElement) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px' } }, [value]) // browsers without field-sizing
  return (
    <textarea ref={ref} aria-label={label} value={value} maxLength={max} rows={1} onFocus={e => onFocus(e.currentTarget)}
      onChange={e => onChange(e.target.value)} className={`em-edit ${className ?? ''}`} style={{ ...style, fieldSizing: 'content' } as React.CSSProperties} />
  )
}

function Editor({ def, o, save, campaign }: { def: TemplateDef; o?: Override; save: (body: Record<string, unknown>, done?: string) => Promise<boolean>; campaign: boolean }) {
  const base = useMemo(() => effective(def, o), [def, o])
  const [subject, setSubject] = useState(base.subject)
  const [headline, setHeadline] = useState(base.headline)
  const [body, setBody] = useState(base.body)
  const [button, setButton] = useState(base.buttonLabel)
  const [copied, setCopied] = useState('')
  const [preview, setPreview] = useState(false)
  const [focus, setFocus] = useState<{ el: HTMLTextAreaElement; set: (v: string) => void } | null>(null)

  const draft: Override = { subject, headline, body, buttonLabel: button }
  const r = useMemo(() => renderTemplate(def, sampleValues(def), draft), [def, subject, headline, body, button]) // eslint-disable-line react-hooks/exhaustive-deps
  const vars = { ...BUILTIN_VARS, ...def.vars }
  const dirty = subject !== base.subject || headline !== base.headline || body !== base.body || button !== base.buttonLabel

  function insert(name: string) {
    if (!focus) return
    const { el, set } = focus, tag = `{{${name}}}`
    const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a
    set(el.value.slice(0, a) + tag + el.value.slice(b))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + tag.length, a + tag.length) })
  }
  const track = (set: (v: string) => void) => (el: HTMLTextAreaElement) => setFocus({ el, set })

  async function copy(what: 'email' | 'subject') {
    try {
      if (what === 'subject') await navigator.clipboard.writeText(r.subject)
      else await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([r.html], { type: 'text/html' }), 'text/plain': new Blob([r.text], { type: 'text/plain' }) })])
      setCopied(what === 'email' ? 'Email copied. In Belong: Compose Email, Source, paste.' : 'Subject copied.')
    } catch { setCopied('Your browser blocked copying.') }
  }
  const same = (v: string, d: string) => (v.trim() === d.trim() ? '' : v) // text that matches the original is not an edit

  return (
    <section className="sk-raised rounded-xl p-4 space-y-4 min-w-0" aria-label={def.name}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-br-dk-text text-base font-semibold">{def.name}</h2>
          <p className="text-sm text-br-dk-sub">{def.when}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="sk-field rounded-lg px-3 py-2 text-sm text-br-dk-sub" onClick={() => setPreview(!preview)}>{preview ? 'Edit' : 'Preview with example names'}</button>
          <button type="button" className="sk-field rounded-lg px-3 py-2 text-sm text-br-dk-sub"
            onClick={async () => { if (await save({ key: def.key, reset: true }, `${def.name} is back to the original.`)) { setSubject(def.subject); setHeadline(def.headline); setBody(def.body); setButton(def.button?.label ?? '') } }}>Back to the original</button>
          <button type="button" className="ops-btn rounded-lg px-4 py-2 text-sm" disabled={!dirty}
            onClick={() => save({ key: def.key, subject: same(subject, def.subject), headline: same(headline, def.headline), body: same(body, def.body), ...(def.button ? { buttonLabel: same(button, def.button.label) } : {}) }, `${def.name} saved.`)}>Save</button>
        </div>
      </div>

      {preview ? (
        <div className="space-y-2">
          <p className="text-sm text-br-dk-sub">Subject: <span className="text-br-dk-text">{r.subject}</span></p>
          <iframe title={`Preview of ${def.name}`} sandbox="" srcDoc={`<!doctype html><html><body style="margin:0">${r.html}</body></html>`} className="w-full h-[560px] rounded-lg border border-br-dk-border" style={{ background: '#fff' }} />
        </div>
      ) : (
        <div className="em-stage rounded-lg p-4 sm:p-6">
          <label className="block em-col mb-3">
            <span className="em-tag">Subject</span>
            <Grow label="Subject" value={subject} onChange={setSubject} max={OVERRIDE_LIMITS.subject} onFocus={track(setSubject)} className="em-subject" />
          </label>
          <div className="em-mail em-col">
            <div className="em-head">Babson Radio</div>
            <div className="em-body">
              <label className="block"><span className="em-tag">Headline</span>
                <Grow label="Headline" value={headline} onChange={setHeadline} max={OVERRIDE_LIMITS.headline} onFocus={track(setHeadline)} className="em-h" /></label>
              <label className="block mt-4"><span className="em-tag">Message (a blank line starts a new paragraph)</span>
                <Grow label="Message" value={body} onChange={setBody} max={OVERRIDE_LIMITS.body} onFocus={track(setBody)} className="em-p" /></label>
              {def.button && (
                <label className="block mt-4"><span className="em-tag">Button</span>
                  <Grow label="Button label" value={button} onChange={setButton} max={OVERRIDE_LIMITS.buttonLabel} onFocus={track(setButton)} className="em-btn" /></label>
              )}
              <p className="em-sign">{def.signoff ?? 'Babson Sound'}</p>
            </div>
          </div>
          <div className="em-col mt-3 flex flex-wrap items-center gap-2 text-sm text-br-dk-sub">
            <span>Insert{focus ? '' : ' (click into a text first)'}:</span>
            {Object.entries(vars).filter(([k]) => k !== 'site' && !/(_url|_link|_path)$/.test(k)).map(([k, v]) => (
              <button key={k} type="button" title={v} disabled={!focus} onMouseDown={e => e.preventDefault()} onClick={() => insert(k)}
                className="sk-field rounded-full px-2.5 py-0.5 text-xs text-br-dk-text">{k.replace(/_/g, ' ')}</button>
            ))}
          </div>
        </div>
      )}

      {campaign && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="ops-btn rounded-lg px-3 py-2 text-sm" onClick={() => copy('email')}>Copy email for Belong</button>
          <button type="button" className="sk-field rounded-lg px-3 py-2 text-sm text-br-dk-sub" onClick={() => copy('subject')}>Copy subject</button>
          {copied && <span role="status" className="text-sm text-br-gold">{copied}</span>}
        </div>
      )}
    </section>
  )
}
