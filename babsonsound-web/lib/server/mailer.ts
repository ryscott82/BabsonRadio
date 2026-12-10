import 'server-only'
import { listUnsubscribeHeaders } from '../mailHeaders'
import { supportEmail } from '../contactEmail'

// Email from babsonradio.com through Resend (https://resend.com). Set in Vercel:
//   RESEND_API_KEY   the key from your Resend dashboard
//   MAIL_FROM        optional, default "Babson Radio <hello@babsonradio.com>" (the domain must be verified in Resend)
//   MAIL_REPLY_TO    optional, where replies go
export const mailConfigured = () => !!process.env.RESEND_API_KEY

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** `bulk: true` is for mail sent to a list of people who did not just ask for it: adds List-Unsubscribe (a mailto to the station address). */
export async function sendMail(to: string, subject: string, text: string, html: string, opts: { bulk?: boolean; unsubscribeUrl?: string } = {}): Promise<boolean> {
  if (!mailConfigured()) return false
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || 'Babson Radio <hello@babsonradio.com>',
        to: [to], subject, text, html,
        ...(process.env.MAIL_REPLY_TO ? { reply_to: process.env.MAIL_REPLY_TO } : {}),
        ...(opts.bulk || opts.unsubscribeUrl ? { headers: listUnsubscribeHeaders({ mailto: supportEmail(), url: opts.unsubscribeUrl }) } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) console.error('[mail]', res.status, (await res.text().catch(() => '')).slice(0, 200))
    return res.ok
  } catch (e) {
    console.error('[mail]', e)
    return false
  }
}

/** Tell a student how their show request went. */
export function slotDecisionMail(o: { approved: boolean; title: string; when: string; note: string; connectionInfo: string }) {
  const subject = o.approved ? `Your show “${o.title}” is approved` : `About your show request “${o.title}”`
  const link = 'https://babsonradio.com/slots'
  const lines = o.approved
    ? [`Good news: your show “${o.title}” is on the schedule for ${o.when}.`,
       ...(o.note ? ['', `A note from the station: ${o.note}`] : []),
       ...(o.connectionInfo ? ['', 'How to go live:', o.connectionInfo] : []),
       '', `You can see everything, or cancel, at ${link}.`]
    : [`Thanks for asking for a spot with “${o.title}” on ${o.when}. We aren’t able to schedule it this time.`,
       ...(o.note ? ['', `A note from the station: ${o.note}`] : []),
       '', `You are welcome to request another time at ${link}.`]
  const text = ['Hi,', '', ...lines, '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5">${
    ['Hi,', ...lines, 'Babson Radio'].map(l => (l === '' ? '' : `<p style="white-space:pre-wrap">${escapeHtml(l)}</p>`)).join('')}</div>`
  return { subject, text, html }
}

/** A student invites a friend by email: "[First name] wants you to join them on Babson Radio!" */
export function friendInviteMail(o: { firstName: string; email: string }) {
  const subject = `${o.firstName} wants you to join them on Babson Radio!`
  const link = 'https://babsonradio.com/auth'
  const line = `${o.firstName} wants you to join them on Babson Radio! Sign up at babsonradio.com with this email to get access!`
  const text = [line, '', link, '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5">
<p><strong>${escapeHtml(o.firstName)}</strong> wants you to join them on Babson Radio!</p>
<p>Sign up at <a href="${link}" style="color:#006644">babsonradio.com</a> with this email (<strong>${escapeHtml(o.email)}</strong>) to get access!</p>
<p>Babson Radio</p></div>`
  return { subject, text, html }
}

/** Day-10 reminder: verify the email to get member features back. */
export function verifyReminderMail() {
  const subject = 'Verify your email to unlock your Babson Sound account'
  const link = 'https://babsonradio.com/auth'
  const lines = [
    'Your Babson Radio email is not verified yet, so member features are locked.',
    'Verify it to unlock them. Your account and everything in it is kept.',
    `Sign in at ${link} and tap Resend email if you need a new link.`,
  ]
  const text = ['Hi,', '', ...lines, '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5">${
    ['Hi,', ...lines, 'Babson Radio'].map(l => `<p>${escapeHtml(l)}</p>`).join('')}</div>`
  return { subject, text, html }
}

/** Studio training badges are ending: 14 days before, and again on May 1. */
export function trainingExpiryMail(o: { badges: string[]; expiresAt: number; kind: 'd14' | 'may1' }) {
  const what = o.badges.map(b => (b === 'studio' ? 'Studio' : 'Radio')).join(' and ')
  const when = new Date(o.expiresAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })
  const subject = o.kind === 'd14' ? `Your Babson Radio ${what} training ends soon` : `Renew your Babson Radio ${what} training before June 30`
  const lines = [
    `Your ${what} training runs out on ${when}.`,
    'After that you cannot request new live shows until you renew. Shows already approved stay on the schedule.',
    'To renew, retake the training at babsonradio.com/training (a short video, the quiz and the agreement).',
  ]
  const text = ['Hi,', '', ...lines, '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5">${
    ['Hi,', ...lines, 'Babson Radio'].map(l => `<p>${escapeHtml(l)}</p>`).join('')}</div>`
  return { subject, text, html }
}

/** Sent after someone opens the Studio training form: a link to set a password for their Babson Sound account. */
export function setPasswordMail(o: { link: string }) {
  const subject = 'Set your Babson Radio password'
  const lines = [
    'You opened the Studio training form at babsonradio.com, so we made you a Babson Sound account.',
    'Set a password to sign in and see your Studio access:',
  ]
  const text = ['Hi,', '', ...lines, '', o.link, '', 'If this was not you, you can ignore this email.', '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5">
<p>Hi,</p>${lines.map(l => `<p>${escapeHtml(l)}</p>`).join('')}
<p style="margin:28px 0"><a href="${escapeHtml(o.link)}" style="background:#006644;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;display:inline-block;font-weight:600">Set password</a></p>
<p>If this was not you, you can ignore this email.</p><p>Babson Radio</p></div>`
  return { subject, text, html }
}

/** Sent by an admin to someone who is Studio trained but has not signed up yet. */
export function studioInviteMail(o: { link: string }) {
  const subject = 'Set up your Babson Sound account'
  const lines = [
    'You are on the Babson Radio Studio trained list, but you have not set up your account yet.',
    'Enter your email on this page to open the Studio form and get a link to set a password:',
  ]
  const text = ['Hi,', '', ...lines, '', o.link, '', 'If this does not look right, you can ignore this email. To stop these emails, reply with "unsubscribe".', '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5">
<p>Hi,</p>${lines.map(l => `<p>${escapeHtml(l)}</p>`).join('')}
<p style="margin:28px 0"><a href="${escapeHtml(o.link)}" style="background:#006644;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;display:inline-block;font-weight:600">Set up my account</a></p>
<p>If this does not look right, you can ignore this email. To stop these emails, reply with &ldquo;unsubscribe&rdquo;.</p><p>Babson Radio</p></div>`
  return { subject, text, html }
}

const plainMail = (subject: string, lines: string[]) => {
  const text = ['Hi,', '', ...lines, '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5">${
    ['Hi,', ...lines, 'Babson Radio'].map(l => (l === '' ? '' : `<p style="white-space:pre-wrap">${escapeHtml(l)}</p>`)).join('')}</div>`
  return { subject, text, html }
}

/** A studio booking nobody checked in to was released. Friendly: it is a note, not a penalty. */
export function studioReleasedMail(o: { when: string }) {
  return plainMail('Your studio booking was released', [
    `We didn’t see anyone check in to your studio booking on ${o.when}, so we freed the time for other members.`,
    'No problem if plans changed. You can book the studio again any time at https://babsonradio.com/members.',
  ])
}

/** A strike was confirmed by the E-board. 1 = a friendly note, 2 = a formal warning, 3 = the semester pause. */
export function strikeMail(o: { kind: 'mistake' | 'warning' | 'ban' | 'studio-ban'; reason: string; until: string }) {
  if (o.kind === 'studio-ban') {
    return plainMail('The studio is paused for you for one week', [
      `The studio is paused for you until ${o.until}: ${o.reason}.`,
      'Show requests and everything else stay as they are. If you think this is a mistake, reply to this email or talk to the E-board.',
    ])
  }
  if (o.kind === 'mistake') {
    return plainMail('A note about your Babson Radio booking', [
      `This is your first strike: ${o.reason}.`,
      'It happens. Nothing else changes. A second strike pauses the studio for a week, and a third pauses show requests and studio bookings until the semester ends. Strikes clear at the end of the semester.',
    ])
  }
  if (o.kind === 'warning') {
    return plainMail('Warning: second strike on your Babson Sound account', [
      `The E-board confirmed a second strike: ${o.reason}.`,
      `The studio is paused for you for one week, until ${o.until}. A third strike this semester pauses new show requests and studio bookings until the semester ends. Strikes clear at the end of the semester.`,
      'If you think this is a mistake, reply to this email or talk to the E-board.',
    ])
  }
  return plainMail('Show requests and studio bookings are paused', [
    `The E-board confirmed a third strike: ${o.reason}.`,
    `New show requests and studio bookings are paused until ${o.until}. Shows that are already approved stay on the schedule.`,
    'If you think this is a mistake, reply to this email or talk to the E-board.',
  ])
}

/** The student's recording finished uploading. */
export function recordingReadyMail(o: { title: string }) {
  return plainMail(`Your recording “${o.title}” is uploaded`, [
    `Your recording “${o.title}” is safely uploaded to Babson Radio.`,
    'To air it, attach it to your pre-recorded show at https://babsonradio.com/members. Listen to the whole recording first.',
  ])
}

/** A short reminder for a host: the show or booking, when, where, the schedule, the support line and a one-tap link that turns reminders off. */
export function showReminderMail(o: { lead: string; place: string; offUrl: string; whatsapp?: string }) {
  const sched = 'https://babsonradio.com/schedule'
  const lines = [o.lead, ...(o.place ? [o.place] : []), `Schedule: ${sched}`, ...(o.whatsapp ? [`Questions? WhatsApp support: ${o.whatsapp}`] : [])]
  const foot = `Turn these reminders off: ${o.offUrl}`
  const text = [...lines, '', foot, '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5">${
    lines.map(l => `<p>${escapeHtml(l)}</p>`).join('')}<p style="font-size:13px;color:#6b6558"><a href="${escapeHtml(o.offUrl)}" style="color:#6b6558">Turn these reminders off</a></p></div>`
  return { text, html }
}

/** A show request cancelled because the training was not taken within 48 hours of booking. */
export function trainingLapsedMail(title: string) {
  const subject = `Your show request “${title}” was cancelled`
  const text = ['Hi,', '', `Your request for “${title}” was cancelled because the training was not taken within 48 hours.`, '', 'Take the training at https://babsonradio.com/training, then request a time again at https://babsonradio.com/slots.', '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5"><p>Hi,</p><p>Your request for “${escapeHtml(title)}” was cancelled because the training was not taken within 48 hours.</p><p><a href="https://babsonradio.com/training">Take the training</a>, then <a href="https://babsonradio.com/slots">request a time again</a>.</p><p>Babson Radio</p></div>`
  return { subject, text, html }
}

/** Your recorded show is in the library: a link to it and to Members > Recordings. */
export function episodeReadyMail(o: { title: string; episodeId: string; attach?: boolean }) {
  const link = `https://babsonradio.com/episode/${encodeURIComponent(o.episodeId)}`
  const members = 'https://babsonradio.com/members'
  const subject = `View your recorded show “${o.title}”`
  const lines = [
    `Your recorded show “${o.title}” is ready in the Babson Sound library.`,
    'Sign in with your Babson Sound account to listen. It is private (students only) until a host makes it public.',
    ...(o.attach ? ['To air it, attach it to your pre-recorded show on the Members page. Listen to the whole recording first.'] : []),
  ]
  const text = ['Hi,', '', ...lines, '', `View your recorded show here: ${link}`, '', `You can also find it, edit it or share it under Recordings at ${members}.`, '', 'Babson Radio'].join('\n')
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1710;line-height:1.5">
<p>Hi,</p>${lines.map(l => `<p>${escapeHtml(l)}</p>`).join('')}
<p style="margin:28px 0"><a href="${escapeHtml(link)}" style="background:#006644;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;display:inline-block;font-weight:600">View your recorded show here</a></p>
<p>You can also find it, edit it or share it under Recordings on your <a href="${members}" style="color:#006644">Members page</a>.</p><p>Babson Radio</p></div>`
  return { subject, text, html }
}
