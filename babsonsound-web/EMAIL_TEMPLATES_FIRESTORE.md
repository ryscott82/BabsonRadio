# Email: Firestore shape, send guard and templates

All of this is server only. Firestore rules deny every client read and write on these collections; the Settings page reads and writes them through `/api/admin/email/*`.

## Where things are

| What | File |
| --- | --- |
| Guard rules (pure, tested) | `lib/mailGuard.ts` |
| Counters and queue in Firestore | `lib/server/mailGuard.ts` |
| Template list (44 emails, defaults) | `lib/mailTemplateDefs.ts` |
| Renderer, validation of staff edits | `lib/mailTemplates.ts` |
| Reading staff edits (60 second memo) | `lib/server/mailConfig.ts` |
| The one send path | `lib/server/mailer.ts` (`sendTemplate`, `drainMailQueue`) |

Every email goes through `sendTemplate(key, to, values, { unsubscribeUrl? })`. Nothing else talks to Resend (the launch email reserves a slot from the same guard first).

## `mailTemplates/{templateKey}`

One doc per template, only when staff changed something. No doc means the defaults in code.

```
enabled      boolean   optional. false = this email is off. Ignored for locked templates (priority A).
subject      string    optional, up to 160 characters
headline     string    optional, up to 120
body         string    optional, up to 4000. Blank line = new paragraph.
buttonLabel  string    optional, up to 40. Only for templates that have a button.
updatedAt    Timestamp
updatedBy    string    uid of the staff member
```

Empty or missing fields fall back to the default. Placeholders are `{{name}}`, and `{{#name}}...{{/name}}` shows its text only when `name` has a value. Each template lists its placeholders in `def.vars`; `site`, `first_name`, `unsubscribe_url` and `reminders_off_url` work everywhere. `cleanOverride(def, raw)` rejects unknown placeholders, words in all capitals and too-long text. Call `resetMailConfig()` after saving so this server picks the change up at once (other servers within 60 seconds).

Start off: `lateCancel`, `feedbackReceipt`, `adminDigest`. Locked (always on): every priority A email, meaning strikes, sign-in and security mail, show decisions and changes, account deleted, dead air and the email limit warning.

## `mailCounters/d_{YYYY-MM-DD}` and `mailCounters/m_{YYYY-MM}` (Eastern time)

```
sent     number    emails sent (raised in a transaction before sending, given back if Resend refuses)
bulk     number    how many of those were priority C (list mail)
alerted  map       { day80: true } or { month70: true, month90: true }, so each warning goes out once
updatedAt Timestamp
```

## `mailQueue/{auto id}`

A mail the guard held back. It is sent later, never dropped.

```
to, subject, text, html   the finished email
priority   'A' | 'B' | 'C'
template   template key
bulk       boolean
unsubscribeUrl string
wait       'tomorrow' | 'next-month'
queuedAt   Timestamp
tries      number    after 8 failed tries it is logged and removed
```

## The rules (`lib/mailGuard.ts`)

- Hard caps: 100 a day, 3,000 a month.
- A (strikes, sign-in, show decisions): may use everything up to the hard caps.
- B (account and show mail): stops at 90 a day and 2,700 a month, keeping the rest for A.
- C (list mail, birthdays, invites, campaigns): needs under 60 bulk a day and under 2,000 a month, plus the B ceilings.
- Owner alerts (template `mailLimit`) at 70 and 90 percent of the month and at 80 a day, once each.
- The queue drains inside the daily `/api/cron/birthdays` run (Vercel free allows two crons), highest priority first.

`mailStats(db)` (in `lib/server/mailGuard.ts`) returns today's and this month's counts, today's bulk count, the queue size, the limits and the room left per priority.

## Not wired yet (template exists, nothing sends it)

- Mail Firebase sends itself: verifyEmail, passwordReset, emailChange (needs Firebase action links sent through Resend). verifyReminder points at the sign-in page until then.
- welcome, accountDeleted, showChanged, changeAnswered, bookingConfirmed, trainingGranted, strikeLifted, lateCancel, eventSignup, feedbackReceipt, adminDigest, newRole, weeklyOverview, decideSoon, friendInvite, and the campaigns leadership and eventAnnouncement.

## Paste into Babson Belong

Every email is a fully inline-styled table layout (no stylesheet, system fonts, logo at `https://babsonradio.com/email/babson-sound-logo.png`), so the rendered preview can be copied into Belong or any mail app and look the same.
