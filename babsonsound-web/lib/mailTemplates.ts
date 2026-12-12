// Email templates: the registry of every email the site sends, and the renderer that turns one into subject, plain text and HTML.
// Pure (no Firestore, no Resend), so the tests can load it. Defaults are in lib/mailTemplateDefs.ts; staff edits are stored as overrides
// (see docs/EMAIL_TEMPLATES_FIRESTORE.md) and applied here, so a template that was never edited renders exactly its default.
//
// Template text syntax (one rule each):
//   {{name}}                 a value, escaped for HTML
//   {{#name}}...{{/name}}    shown only when the value is not empty (not nested)
//   a blank line             starts a new paragraph
import type { MailPriority } from './mailGuard.ts'

export type MailFooter = 'account' | 'list' | 'reminder' | 'admin'

export interface TemplateDef {
  key: string
  /** Name shown on the Settings page. */
  name: string
  /** One line: when this email is sent and to whom. */
  when: string
  priority: MailPriority
  footer: MailFooter
  /** true: this email cannot be turned off (sign-in, security, strikes, show decisions). Its words can still be edited. */
  locked: boolean
  /** false: ships turned off (optional mails). */
  defaultOn: boolean
  /** Placeholders this template may use, with a short help line each. The built-in ones (site, first_name) work everywhere. */
  vars: Record<string, string>
  subject: string
  headline: string
  body: string
  button?: { label: string; url: string }
  /** Replaces the sign-off line. Default "Babson Sound". */
  signoff?: string
}

/** Always available in every template. */
export const BUILTIN_VARS: Record<string, string> = {
  site: 'https://babsonradio.com',
  first_name: 'The person’s first name (empty when we do not know it)',
  unsubscribe_url: 'One-click unsubscribe link (list mail only)',
  reminders_off_url: 'One-tap link that turns reminders off (reminder mail only)',
}

export type Vars = Record<string, string | number | boolean | null | undefined>
export interface Override { enabled?: boolean; subject?: string; headline?: string; body?: string; buttonLabel?: string }

export const SITE = 'https://babsonradio.com'
export const LOGO_URL = `${SITE}/email/babson-sound-logo.png`
export const DEFAULT_SIGNOFF = 'Babson Sound'

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const val = (v: Vars, k: string): string => { const x = v[k]; return x === undefined || x === null || x === false ? '' : String(x) }

/** Fills {{#x}}..{{/x}} and {{x}} from the values. `esc` escapes each value (HTML) or leaves it (text, subject). */
export function fillText(src: string, v: Vars, esc: (s: string) => string = s => s): string {
  const sections = src.replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_m, k: string, inner: string) => (val(v, k) ? inner : ''))
  return sections.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => esc(val(v, k)))
}

const paragraphs = (s: string) => s.split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)

/** The placeholder names a piece of text uses (in {{x}} and {{#x}}). */
export const placeholdersIn = (s: string): string[] => [...new Set([...s.matchAll(/\{\{[#/]?(\w+)\}\}/g)].map(m => m[1]))]

function footerLines(kind: MailFooter): string {
  switch (kind) {
    case 'account': return 'You are getting this because of your Babson Radio account. Need help? Reply to this email.'
    case 'list': return 'You are getting this because you signed up at babsonradio.com. Unsubscribe: {{unsubscribe_url}}'
    case 'reminder': return 'Turn these reminders off: {{reminders_off_url}}'
    case 'admin': return 'Sent to owners and admins of Babson Radio.'
  }
}

export interface Rendered { subject: string; text: string; html: string }

/** Applies staff edits to the defaults. Only the fields staff may change; empty or missing fields keep the default. */
export function effective(def: TemplateDef, o?: Override | null) {
  return {
    subject: o?.subject?.trim() || def.subject,
    headline: o?.headline?.trim() || def.headline,
    body: o?.body?.trim() || def.body,
    buttonLabel: o?.buttonLabel?.trim() || def.button?.label || '',
  }
}

/** Renders one email. `unsubscribe_url` / `reminders_off_url` go in the values when the footer needs them. */
export function renderTemplate(def: TemplateDef, values: Vars, o?: Override | null): Rendered {
  const v: Vars = { site: SITE, ...values }
  const e = effective(def, o)
  const subject = fillText(e.subject, v).replace(/\s+/g, ' ').trim()
  const headline = fillText(e.headline, v).trim()
  const paras = paragraphs(fillText(e.body, v))
  const htmlParas = paragraphs(fillText(e.body, v, escapeHtml))
  const buttonUrl = def.button ? fillText(def.button.url, v).trim() : ''
  const signoff = (def.signoff ? fillText(def.signoff, v) : DEFAULT_SIGNOFF).split('\n').map(s => s.trim()).filter(Boolean)
  const footerText = fillText(footerLines(def.footer), v)
  const footerHtml = fillText(footerLines(def.footer), v, escapeHtml)
    .replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" style="color:#4A453A;text-decoration:underline">${u.length > 40 ? 'link' : u}</a>`)

  const greeting = val(v, 'first_name') ? `Hi ${val(v, 'first_name')},` : ''
  const text = [
    ...(greeting ? [greeting, ''] : []),
    headline ? headline : '',
    ...(headline ? [''] : []),
    ...paras.flatMap(p => [p, '']),
    ...(buttonUrl && e.buttonLabel ? [`${e.buttonLabel}: ${buttonUrl}`, ''] : []),
    ...signoff, '', footerText,
  ].join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'

  // Fully inline-styled table layout: it must look right when pasted into Babson Belong's mail tool or any mail app, with no stylesheet.
  const FONT = "font-family:Arial,Helvetica,sans-serif"
  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F4F1EA" style="background:#F4F1EA"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:560px;background:#ffffff;${FONT};color:#1A1710;font-size:16px;line-height:1.55">
<tr><td bgcolor="#15130F" style="background:#15130F;padding:16px 24px"><img src="${LOGO_URL}" width="160" height="40" alt="Babson Sound" style="display:block;border:0"></td></tr>
<tr><td style="padding:24px;${FONT};color:#1A1710">
${headline ? `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;${FONT};color:#1A1710">${escapeHtml(headline)}</h1>` : ''}
${htmlParas.map(p => `<p style="margin:0 0 14px;${FONT};font-size:16px;line-height:1.55;color:#1A1710">${p}</p>`).join('\n')}
${buttonUrl && e.buttonLabel ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0"><tr><td bgcolor="#E8462B" style="background:#E8462B;border-radius:8px"><a href="${escapeHtml(buttonUrl)}" style="display:inline-block;padding:14px 24px;${FONT};font-size:16px;font-weight:bold;color:#1A1710;text-decoration:none">${escapeHtml(e.buttonLabel)}</a></td></tr></table>` : ''}
<p style="margin:0;${FONT};font-size:16px;color:#1A1710">${signoff.map(escapeHtml).join('<br>')}</p>
</td></tr>
<tr><td bgcolor="#F4F1EA" style="background:#F4F1EA;padding:16px 24px;${FONT};font-size:13px;line-height:1.5;color:#4A453A">${footerHtml}</td></tr>
</table></td></tr></table>`
  return { subject, text, html }
}

/** Limits for staff edits (the Settings page and its route use the same numbers). */
export const OVERRIDE_LIMITS = { subject: 160, headline: 120, body: 4000, buttonLabel: 40 } as const

/**
 * Checks staff edits against a template: lengths, and only placeholders the template knows (a typo like {{frist_name}} would send a
 * blank). Returns the clean override, or an error sentence. An empty string for a field means "use the default again".
 */
export function cleanOverride(def: TemplateDef, raw: unknown): { ok: true; value: Override } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Send an object.' }
  const r = raw as Record<string, unknown>
  const out: Override = {}
  const known = new Set([...Object.keys(BUILTIN_VARS), ...Object.keys(def.vars)])
  if ('enabled' in r) {
    if (typeof r.enabled !== 'boolean') return { ok: false, error: 'enabled must be true or false.' }
    if (!r.enabled && def.locked) return { ok: false, error: `${def.name} cannot be turned off.` }
    out.enabled = r.enabled
  }
  for (const f of ['subject', 'headline', 'body', 'buttonLabel'] as const) {
    if (!(f in r)) continue
    if (typeof r[f] !== 'string') return { ok: false, error: `${f} must be text.` }
    const s = (r[f] as string).replace(/\r\n/g, '\n').trim()
    if (s.length > OVERRIDE_LIMITS[f]) return { ok: false, error: `${f} is too long (${OVERRIDE_LIMITS[f]} characters at most).` }
    if (f === 'buttonLabel' && s && !def.button) return { ok: false, error: `${def.name} has no button.` }
    const bad = placeholdersIn(s).filter(p => !known.has(p))
    if (bad.length) return { ok: false, error: `${f}: unknown placeholder ${bad.map(b => `{{${b}}}`).join(', ')}.` }
    if (/\b[A-Z]{4,}\b/.test(s.replace(/\{\{[^}]*\}\}/g, ''))) return { ok: false, error: `${f}: no all caps, please.` }
    out[f] = s
  }
  return { ok: true, value: out }
}

/** Sample values for the Settings page preview: each placeholder shows a readable example. */
export const sampleValues = (def: TemplateDef): Vars => ({
  first_name: 'Sam', unsubscribe_url: `${SITE}/unsubscribe?t=sample`, reminders_off_url: `${SITE}/unsubscribe?t=sample`,
  ...Object.fromEntries(Object.keys(def.vars).map(k => [k, `(${k.replace(/_/g, ' ')})`])),
})
