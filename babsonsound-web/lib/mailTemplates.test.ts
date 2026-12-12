import test from 'node:test'
import assert from 'node:assert/strict'
import { TEMPLATES, TEMPLATE_BY_KEY } from './mailTemplateDefs.ts'
import { BUILTIN_VARS, cleanOverride, fillText, placeholdersIn, renderTemplate, sampleValues } from './mailTemplates.ts'

test('every template renders with sample values, with no leftover braces and no all-caps words', () => {
  assert.ok(TEMPLATES.length >= 40)
  assert.equal(new Set(TEMPLATES.map(t => t.key)).size, TEMPLATES.length)
  for (const t of TEMPLATES) {
    const r = renderTemplate(t, sampleValues(t))
    for (const part of [r.subject, r.text, r.html]) assert.doesNotMatch(part, /\{\{|\}\}/, `${t.key} has a leftover placeholder`)
    assert.ok(r.subject.length > 0 && r.subject.length < 120, t.key)
    assert.doesNotMatch(r.subject, /[A-Z]{5,}/, `${t.key} subject has all caps`)
    assert.match(r.html, /babson-sound-logo\.png/, t.key)
  }
})

test('every placeholder a template uses is declared, so the Settings page can list it', () => {
  for (const t of TEMPLATES) {
    const known = new Set([...Object.keys(BUILTIN_VARS), ...Object.keys(t.vars)])
    const used = placeholdersIn([t.subject, t.headline, t.body, t.signoff ?? '', t.button?.url ?? ''].join(' '))
    for (const u of used) assert.ok(known.has(u), `${t.key} uses undeclared {{${u}}}`)
  }
})

test('sign-off is Babson Sound, strikes are signed by the E-board, no "director", no Auto DJ', () => {
  assert.match(renderTemplate(TEMPLATE_BY_KEY.get('showApproved')!, { show_title: 'x', when: 'y' }).text, /\nBabson Sound\n/)
  assert.match(renderTemplate(TEMPLATE_BY_KEY.get('strike1')!, { reason: 'x' }).text, /Babson Sound E-board/)
  for (const t of TEMPLATES) assert.doesNotMatch([t.subject, t.headline, t.body].join(' '), /director|auto dj/i, t.key)
})

test('values are escaped in HTML but not in the plain text', () => {
  const t = TEMPLATE_BY_KEY.get('showDeclined')!
  const r = renderTemplate(t, { show_title: '<b>Jazz & more</b>', when: 'Friday', note: '' })
  assert.match(r.html, /&lt;b&gt;Jazz &amp; more&lt;\/b&gt;/); assert.doesNotMatch(r.html, /<b>Jazz/)
  assert.match(r.text, /<b>Jazz & more<\/b>/)
  assert.doesNotMatch(r.text, /A note from the E-board/) // the empty note section is dropped
})

test('sections show only when their value is filled, and empty paragraphs vanish', () => {
  assert.equal(fillText('a{{#x}}[{{x}}]{{/x}}b', { x: '' }), 'ab')
  assert.equal(fillText('a{{#x}}[{{x}}]{{/x}}b', { x: 'hi' }), 'a[hi]b')
  const t = TEMPLATE_BY_KEY.get('showApproved')!
  const a = renderTemplate(t, { show_title: 'S', when: 'W' })
  assert.doesNotMatch(a.text, /How to go live|automatically|note from the station/)
  const b = renderTemplate(t, { show_title: 'S', when: 'W', auto: '1', connection_info: 'Door code 1' })
  assert.match(b.text, /approved automatically/); assert.match(b.text, /How to go live: Door code 1/)
})

test('the greeting appears only when the first name is known; the button is in HTML and text', () => {
  const t = TEMPLATE_BY_KEY.get('verifyEmail')!
  const named = renderTemplate(t, { first_name: 'Sam', firebase_link: 'https://x.test/v' })
  assert.match(named.text, /^Hi Sam,/); assert.match(named.text, /Verify my email: https:\/\/x\.test\/v/)
  assert.match(named.html, /href="https:\/\/x\.test\/v"[^>]*>Verify my email<\/a>/)
  assert.doesNotMatch(renderTemplate(t, { firebase_link: 'https://x.test/v' }).text, /^Hi/)
})

test('list mail carries the unsubscribe line, reminders the off link, account mail neither', () => {
  assert.match(renderTemplate(TEMPLATE_BY_KEY.get('launch')!, { when: 'soon', unsubscribe_url: 'https://babsonradio.com/u?t=1' }).text, /Unsubscribe: https:\/\/babsonradio\.com\/u\?t=1/)
  assert.match(renderTemplate(TEMPLATE_BY_KEY.get('showReminder')!, { subject_line: 's', lead: 'l', reminders_off_url: 'https://babsonradio.com/o' }).text, /Turn these reminders off: https:\/\/babsonradio\.com\/o/)
  assert.doesNotMatch(renderTemplate(TEMPLATE_BY_KEY.get('strike2')!, { reason: 'r', until: 'u' }).text, /nsubscribe/)
})

test('the birthday mail is signed by the E-board names, one per line', () => {
  const r = renderTemplate(TEMPLATE_BY_KEY.get('birthday')!, { first_name: 'Sam', eboard_names: 'Ryan Scott\nHarry Luo' })
  assert.match(r.text, /From everyone on the Babson Sound team,\nRyan Scott\nHarry Luo/)
  assert.match(r.html, /Ryan Scott<br>Harry Luo/)
})

test('priority A mail cannot be turned off; strikes and security are all A', () => {
  for (const t of TEMPLATES) if (t.priority === 'A') assert.equal(t.locked, true, t.key)
  for (const k of ['strike1', 'strike2', 'strike3', 'studioBan', 'strikeLifted', 'passwordReset', 'verifyEmail', 'emailChange', 'showApproved', 'showDeclined', 'accountDeleted']) assert.equal(TEMPLATE_BY_KEY.get(k)!.priority, 'A', k)
  assert.equal(TEMPLATE_BY_KEY.get('launch')!.priority, 'C')
})

test('staff edits: applied, validated, and empty fields fall back to the default', () => {
  const t = TEMPLATE_BY_KEY.get('bookingReleased')!
  assert.equal(renderTemplate(t, { when: 'Mon' }, { subject: 'Freed: {{when}}' }).subject, 'Freed: Mon')
  assert.equal(renderTemplate(t, { when: 'Mon' }, { subject: '  ' }).subject, 'Your studio booking was released')
  assert.deepEqual(cleanOverride(t, { subject: 'Hi {{when}}', enabled: false }), { ok: true, value: { subject: 'Hi {{when}}', enabled: false } })
  assert.match((cleanOverride(t, { body: 'Hello {{frist_name}}' }) as { error: string }).error, /unknown placeholder/)
  assert.match((cleanOverride(t, { subject: 'x'.repeat(200) }) as { error: string }).error, /too long/)
  assert.match((cleanOverride(t, { subject: 'THIS IS LOUD' }) as { error: string }).error, /all caps/)
  assert.match((cleanOverride(TEMPLATE_BY_KEY.get('feedbackReceipt')!, { buttonLabel: 'Go' }) as { error: string }).error, /no button/)
  assert.match((cleanOverride(TEMPLATE_BY_KEY.get('strike1')!, { enabled: false }) as { error: string }).error, /cannot be turned off/)
  assert.equal(cleanOverride(TEMPLATE_BY_KEY.get('strike1')!, { enabled: true }).ok, true)
})
