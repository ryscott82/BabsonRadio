# Babson Radio error codes (staff key)

Generated from `lib/error-codes.json`. Public version: `/support/errors`.
Format: `BR-<AREA>-<NNN>`. Unexpected server errors also show a `ref`: search Vercel → Logs for it.

## Signing in

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-AUTH-001 | **Wrong email or password**: Firebase rejected the email/password pair (or no such account). | Re-type both carefully, or use Forgot password. Students use the student sign-in; non-Babson emails use Guest access. | Confirm which sign-in they used. Check Firebase Console → Authentication → Users for the email. |
| BR-AUTH-002 | **Sign-in required**: The request reached the server without a valid sign-in. | Sign in and try again. | If they ARE signed in, have them sign out and in again; check the device clock. |
| BR-AUTH-003 | **Session expired**: Their sign-in token was rejected as expired or invalid. | Sign out, sign back in. | If it repeats for everyone, check FIREBASE_SERVICE_ACCOUNT_JSON belongs to the same Firebase project as the app/site config (BR-SRV-002). |
| BR-AUTH-004 | **Recent sign-in needed**: Deleting an account requires a sign-in from the last 5 minutes. | Enter your password when asked, then try deleting again right away. | — |
| BR-AUTH-005 | **Email not verified**: The action needs a verified email address. | Open the verification email, click the link, then tap 'I've verified'. Check spam. | Firebase Console → Authentication → Users shows verified status. Resend from the app or website. |
| BR-AUTH-006 | **Too many attempts**: Firebase temporarily blocked this device after repeated failures. | Wait about 15 minutes, or reset the password. | — |
| BR-AUTH-007 | **Sign-in failed (other reason)**: Firebase returned an error we don't have a specific code for. | Try again; if it repeats, send us the code and what you were doing. | Check the browser console / Xcode log for the raw Firebase error code. |
| BR-AUTH-008 | **Email sign-in is turned off**: Email/Password is not enabled in Firebase (auth/operation-not-allowed). | Nothing you can do; contact the station. | Firebase Console → Authentication → Sign-in method → enable Email/Password. |
| BR-AUTH-009 | **This website address isn't authorized**: The domain isn't in Firebase's authorized list (auth/unauthorized-domain). | Nothing you can do; contact the station. | Firebase Console → Authentication → Settings → Authorized domains → add the domain (babsonradio.com, www., and any .vercel.app). |
| BR-AUTH-010 | **Account disabled**: The account was disabled in Firebase. | Contact the station. | Firebase Console → Authentication → Users → re-enable. |
| BR-AUTH-011 | **Signed in, profile did not load**: The app signed in with Firebase but could not load the account from the server. | Close and reopen the app, then try again. | Check /api/health (admin-only) and the Vercel logs for /api/me. The app must send X-Preview-Key while the site is locked. |
| BR-AUTH-012 | **Firebase rejected the developer sign-in**: The server accepted the password but Firebase would not sign the app in with the token. | Try again in a minute. | The iOS GoogleService-Info.plist and the web/server Firebase project must be the same project (babson-radio). Check Authentication is enabled. |

## Accounts

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-ACC-001 | **Babson email required**: Student sign-up/sign-in needs a @babson.edu address (or a guest used a Babson address). | Use your @babson.edu email for student accounts; use Guest access with any other email. | — |
| BR-ACC-002 | **Email already has an account**: An account with this email already exists. | Sign in instead, or use Forgot password. | Firebase Console → Authentication → Users. |
| BR-ACC-003 | **Phone number already registered**: Another account already uses this phone number. | Sign in to the existing account. If it isn't yours, contact the station. | The number is stored encrypted, so you cannot search for it. The phoneIndex document id is the phoneHash of the owning account (its uid is inside). Never share who it is with the requester. |
| BR-ACC-004 | **Invalid phone number**: Not a valid 10-digit US number. | Enter 10 digits, e.g. (617) 555-0123. | — |
| BR-ACC-005 | **Password problem**: Password too short/long (8–128 characters) or too weak. | Use at least 8 characters. | — |
| BR-ACC-006 | **Name missing**: First name is required. | Enter your first name. | — |
| BR-ACC-007 | **Delete confirmation missing**: The delete request didn't include the confirmation. | Use the Delete my account button and enter your password. | — |
| BR-ACC-008 | **Profile not found**: The sign-in exists but its profile record is missing. | Sign out and back in. If it repeats, contact the station. | Compare Authentication → Users with Firestore users/{uid}. A failed sign-up can leave Auth without a profile; delete the Auth user so they can re-register. |
| BR-ACC-009 | **Invalid email address**: The email isn't formatted correctly. | Check for typos. | — |
| BR-ACC-017 | **Last name missing**: Sign-up needs both a first and last name. | Enter your last name. | No longer used: sign-up does not ask for a last name. |
| BR-ACC-018 | **Graduation year missing**: Sign-up needs a graduation year (or Alumni / Faculty or staff). | Pick your graduation year from the list and try again. | No longer used at sign-up. Graduation year is optional and asked later in About you. |
| BR-ACC-019 | **Terms not accepted**: Creating an account requires agreeing to the Terms of Use and Privacy Policy. | Tick the box that says you agree to the Terms of Use and Privacy Policy, then try again. | None needed. Acceptance time and version are saved on the user's profile (termsAcceptedAt, termsVersion). |
| BR-ACC-021 | **Verify your email to keep using Babson Radio**: The account is more than 7 days old and its email is still not verified, so the server only allows sign-in and verification calls. Nothing is deleted; member features unlock as soon as the email is verified. | Open the verification email and click the link (check spam), or use Resend email on the verify screen. If the address is wrong, sign out and sign up again with the right one. | Firebase Console → Authentication → check the Email verified column. The demo reviewer account is never locked. The nightly job only sends one day-10 reminder; unverified accounts are never deleted automatically. |
| BR-ACC-022 | **Quick check needed**: Sign-up looks busy or unusual right now (several sign-ups from one network, a burst across the site, or repeated failures), so the server asks for a Cloudflare Turnstile check. The iOS app passes with App Check instead. | Complete the check shown under the password box, then tap Create account again. | Normal on launch day on campus Wi-Fi. If the check never appears, NEXT_PUBLIC_TURNSTILE_SITE_KEY is missing in Vercel; if it always fails, check TURNSTILE_SECRET_KEY and the widget hostname in Cloudflare. |
| BR-ACC-023 | **Too many sign-ups right now**: Sign-up hit a hard limit: a very large burst from one IP, one email domain, or the whole site in a minute, or a very large number of failures from one IP. | Wait a few minutes and try again. | Look for [signup blocked] in the Vercel logs: the reason says which limit (ip burst, ip day, ip failures, domain flood, site flood). Limits are in lib/signupLimits.ts. |
| BR-ACC-024 | **Open Babson Radio from the app**: The request had no valid Firebase App Check token. App Check proves the call comes from the real iOS app. Only enforced when APPCHECK_ENFORCE=1. | Update the app to the latest version and open it from the home screen. A jailbroken or emulated device will not pass. | Firebase Console → App Check → confirm the iOS app is registered with App Attest. If real users fail, set APPCHECK_ENFORCE empty to switch enforcement off. |
| BR-ACC-025 | **That name isn't allowed**: A first or last name contains a word on the blocked list (Settings → Blocked words, plus the built-in lists). | Use a different name. | Look at the name the person was trying to use. If it is a real name that is wrongly blocked, check Settings → Blocked words for a custom entry. |

## Guest access

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-GST-001 | **Sponsor not found**: No verified Babson student with that email is registered. | Check the spelling; the student must have created and verified an account. | Look up users where email == sponsor email and check emailVerified in Authentication. |
| BR-GST-002 | **Sponsor is at the guest limit**: A student can sponsor up to 10 guests at once. | Ask the student to revoke an old pass. | Limit is MAX_ACTIVE_GUESTS_PER_STUDENT in lib/guest.ts. |
| BR-GST-003 | **Too many guest requests today**: Guests can send 5 sponsor requests per 24 hours. | Try again tomorrow. | — |
| BR-GST-004 | **End-of-semester not configured**: No upcoming semester-end date. | Pick 24 hours, 7 days or 30 days. | SEMESTER_END_DATES in Vercel (MM-DD,MM-DD). Defaults to 12-18,05-14 if unset. |
| BR-GST-005 | **Guest access not needed**: Students already have full access. | Sign in with your Babson account. | — |
| BR-GST-006 | **Guest trial or pass ended**: Live access has run out. | Ask a Babson student to sponsor you. | Check guestTrials/{uid} and guestPasses/{uid}. |

## Contacts & friends

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-NET-001 | **Contact sync limit reached**: Contact matching is limited to 5 times per day. | Try again tomorrow. | — |
| BR-NET-002 | **Contact data problem**: The contact list sent was empty or too large. | Update the app and try again. | Max 5000 hashes per sync. |

## Air-time requests

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-SLT-001 | **Time not allowed**: Air-time requests must start 24h–60 days ahead, 15–240 minutes long, on a 15-minute mark. | Pick a time that fits those rules. | Rules live in lib/slots.ts. |
| BR-SLT-002 | **Time already booked**: Another approved slot overlaps. | Pick a different time. | Check airSlots for the time range. |
| BR-SLT-003 | **Too many pending requests**: Limit of 3 pending requests per person. | Wait for a decision or cancel one. | — |
| BR-SLT-004 | **Request can't be changed**: It was already decided, cancelled or started. | Refresh the list. | — |
| BR-SLT-005 | **Request details missing or invalid**: Title, category, type or audio link is missing or invalid (audio links must be https and only for pre-recorded shows). | Fix the highlighted fields. | — |
| BR-SLT-006 | **Live show too long**: A live show request is longer than 90 minutes. Pre-recorded shows keep the longer limit. | Pick 90 minutes or less, or make it a pre-recorded show. | Existing longer live shows are left alone. |

## Permissions

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-PERM-001 | **Verification or permission needed**: The action requires a verified Babson account. | Verify your @babson.edu email. | — |
| BR-PERM-002 | **Staff only**: The action is limited to staff or the owner. | Ask a staff member. | — |

## Unsubscribe

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-UNS-001 | **Unsubscribe link didn't work**: The unsubscribe link is damaged, or the account no longer exists. | Open the link again from the email. If it still fails, reply to the email and we will remove you. | Tokens are signed with LAUNCH_SECRET. If that was changed, old links stop working. |

## Launch email

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-LCH-001 | **Launch email isn't set up**: RESEND_API_KEY or LAUNCH_SECRET is missing on the server. |  | Set RESEND_API_KEY, MAIL_FROM and LAUNCH_SECRET in Vercel and redeploy. |
| BR-LCH-002 | **Launch test email was refused**: Resend did not accept the test email. |  | Read the reason in the error. Common: the sending domain is not verified in Resend, or the free plan's daily limit is used up. |

## Age and birthday

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-AGE-001 | **Under 13**: The birthday or age range says the person is under 13. Babson Radio keeps no data about under-13s, so the account and everything on it was deleted. | Babson Radio is for people 13 and older. | Nothing is kept. Check the Firebase user is gone if the person disputes it. |
| BR-AGE-002 | **Parent or guardian OK needed**: People 13 to 17 must confirm a parent or guardian agrees to them using Babson Radio. | Tick the parent or guardian box, then continue. | None needed. The answer is saved as parentalConsent on the user's profile. |
| BR-AGE-003 | **Birthday or age range missing or not valid**: The birthday was not a real past date, or neither a birthday nor an age range was sent. | Pick your birthday, or tap 'use age range instead' and pick a range. | None needed. The app blocks this before the server is called. |

## Account setup

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-SET-001 | **Unknown setup step**: The app asked about a setup step that does not exist. | Update the app and try again. | Valid steps: verifyEmail, name, avatar, birthday, gradYear, phone (lib/setup.ts). An old or modified client can send something else. |
| BR-SET-002 | **Step not part of this account**: The step does not apply to this kind of account. Graduation year, phone number and Instagram are for students only; Guests never get them. | Nothing to do. Skip it. | Guests have no gradYear, phone or instagram step; if a Guest sees one, the app is out of date. |
| BR-SET-003 | **This step cannot be skipped**: The email step is required and cannot be skipped. | Open the link in your verification email. | Only verifyEmail is required. Its deadline is emailDeadlineAt in the setup block of /api/me. |
| BR-SET-004 | **Month and day needed**: The birth year sits on the 13 or 18 line, so the year alone cannot tell whether the person is old enough or an adult. | Add your month and day. | Only happens for a year-only birthday in the cutoff years. Nothing was saved. |
| BR-SET-005 | **Phone number already on the account**: A number is already saved. Changing it needs an admin to approve it. | Use Profile > Phone number to ask for a change. | Changes go through /api/me/phone and Admin > Phone changes. |
| BR-SET-006 | **Finish this step from your email**: The email step is completed by opening the verification link, not by saving a value. | Open the link in your verification email, then check again. Look in spam. | Firebase Console > Authentication > Users shows verified status. The app resends with sendEmailVerification. |
| BR-SET-007 | **Name missing**: The name step needs a name. | Enter your name. | — |
| BR-SET-008 | **Avatar color not valid**: The color is not one of the profile colors. | Pick one of the colors shown. | Valid ids are in lib/profile.ts (AVATAR_COLORS). |
| BR-SET-009 | **Babson campus line**: The number is one of Babson's own lines (781-239), not a personal number. Nothing was saved. | Enter your own mobile number, or skip this step. | The blocked prefixes are BLOCKED_NUMBER_PREFIXES in lib/phone.ts (kept in step with blockedNumberPrefixes in ProfileView.swift). Contact lists drop these hashes too. |
| BR-SET-010 | **Instagram handle not valid**: The text is not an Instagram handle or an instagram.com profile link. A handle is 1 to 30 letters, numbers, periods or underscores. Nothing was saved. | Type your handle like @name, or paste your profile link. Or skip this step. | Rules are in lib/instagram.ts (cleanInstagram). Handles are never checked against Instagram and need not be unique. An admin can clear one in Admin > People (logged in instagramClears). |

## Host training

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-TRN-001 | **Training required**: A student tried to request a slot without being certified. | Take the host quiz at /training, or request in-person training. | Admin > Training shows who is certified. Directors can certify by hand. |
| BR-TRN-002 | **Quiz retried too fast**: A second quiz attempt came within 20 seconds of the last. | Read the explanations, then try again. | — |
| BR-TRN-003 | **Quiz not finished**: Some questions were left blank. | Answer every question before submitting. | — |
| BR-TRN-010 | **Radio training ended**: The radio badge ran out (it ends each June 30) and a new live show was requested. | Come to a training session to renew. Shows already approved stay on the schedule. | Admin > Studio roster shows the expiry. A director or admin can extend it by hand with a reason. |

## Conduct agreements

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-CON-001 | **Conduct agreement not signed**: The conduct agreement needs every box ticked and a typed full name. | Tick every box and type your first and last name. | Signed records are in conductConsents (kind=conduct). |
| BR-CON-002 | **Clean-hours pledge not signed**: A slot that overlaps 6 AM to 8 PM Eastern needs the signed clean-hours pledge. | Sign the pledge, or pick a time outside the clean hours. | Signed records are in conductConsents (kind=clean); the request stores cleanPledgeId. |
| BR-CON-003 | **Contacts were checked recently**: Contact suggestions can be refreshed once a day per account. | Try again tomorrow. | Nothing to fix. The limit is MIN_GAP_MS in lib/contactLimits.ts. |
| BR-CON-004 | **Verify your school email first**: Contact matching only works for accounts whose school email is verified. The 7-day grace period does not count. | Open the verification email we sent to your school address and click the link, then try again. | Firebase Console → Authentication → Email verified column for this user. |
| BR-CON-005 | **Contacts already synced today**: Matching contacts can be done once a day per account. | Try again tomorrow. | Nothing to fix. The limit is MIN_GAP_MS in lib/contactLimits.ts. |
| BR-CON-006 | **Too many new contacts this month**: No error is shown for this: once an account has sent about 5,000 different numbers in 30 days, further new numbers are ignored. Numbers sent before still work. | Nothing to do; the limit resets as old numbers age out after 30 days. | A real contact list is almost never this big. A sweep of arbitrary numbers is what this stops. NEW_HASH_CAP in lib/contactLimits.ts. |
| BR-CON-007 | **Contacts are paused for this account**: A sync looked like someone checking lots of numbers (a very high number of matches, or most of a big list matching), so contacts are paused until an admin clears it. | Contact Babson Radio if you think this is a mistake. | Settings → Phone lookup → Paused accounts. Look at the reason and the account. Clear it if it is a real student with a big friend list. Thresholds: FLAG_MATCHED and FLAG_RATIO in lib/contactLimits.ts. |

## Public sharing

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-PUB-001 | **Public sharing blocked: someone under 18**: A host or person in this content is under 18, so it cannot be made public. This is a minor-safety rule and cannot be overridden. | Leave it as students-only. Nothing else is needed. | Do not set visibility to public by hand for content with any under-18 host. |
| BR-PUB-002 | **Age not on file**: A host has not given a birthday or age range yet, so we cannot confirm they are 18 or older. | Open your profile and add your birthday or age range, then try again. | The user's profile needs onboardedAt and minor=false. |
| BR-PUB-003 | **No known host**: The episode has no linked host account, so ages cannot be checked. | Ask staff to add the host's school email to the episode. | Set hostUids on the episode (host emails in Admin > Library content). |
| BR-PUB-004 | **Signature incomplete**: Public sharing needs every box ticked and a full name typed. | Tick all the boxes and type your first and last name. | The signed record is saved in publicConsents with the agreement version and time. |
| BR-PUB-005 | **Not your episode**: Only the host named on an episode can sign to make it public. | Ask the host to do it from their Host page. | Check hostUids on the episode. |

## Operations

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-OPS-001 | **Pick a date range**: The play log or another report needs a valid start and end date. | Choose both dates (end on or after start). | — |
| BR-OPS-002 | **Date range too long**: The play log is limited to 93 days at a time. | Export in smaller chunks. | — |

## Requests

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-REQ-001 | **Invalid request**: The server couldn't use what was sent. | Check the form and try again; update the app if it repeats. | — |
| BR-REQ-002 | **Not found or already handled**: The item doesn't exist or was already dealt with. | Refresh and try again. | — |
| BR-REQ-003 | **Rate limit**: Too many requests too quickly. | Wait a minute and retry. | — |

## Server / setup

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-SRV-000 | **Unexpected server error**: Something failed that we haven't classified. | Try again. If it repeats, send the code AND the 'ref' number. | Search Vercel → Logs for the ref value; the full error is printed next to it. |
| BR-SRV-001 | **Server key missing**: FIREBASE_SERVICE_ACCOUNT_JSON isn't set on the server. | Contact the station. | Vercel → Settings → Environment Variables → add it, then redeploy. Check /api/health (admin-only, or send the x-health-key header). |
| BR-SRV-002 | **Server key malformed**: FIREBASE_SERVICE_ACCOUNT_JSON isn't valid one-line JSON or the key is wrong. | Contact the station. | Regenerate the key, convert to ONE line (json.dumps), paste with no extra quotes, redeploy. |
| BR-SRV-003 | **Server secret missing**: PHONE_HASH_PEPPER is missing or under 16 characters. | Contact the station. | Set a random 32+ character value (openssl rand -hex 32) in Vercel and redeploy. Never change it later. |
| BR-SRV-004 | **Database not created**: Firestore has no database in this Firebase project. | Contact the station. | Firebase Console → Firestore Database → Create database. |
| BR-SRV-005 | **Database index missing**: A query needs a Firestore index. | Contact the station. | firebase deploy --only firestore:indexes (or open the link in the error log). Wait until the index shows Enabled. |
| BR-SRV-006 | **Authentication not set up**: Firebase Authentication isn't initialized for the project. | Contact the station. | Firebase Console → Authentication → Get started → enable Email/Password. |
| BR-SRV-007 | **Server not allowed to use the database**: The service account lacks permission or belongs to a different project. | Contact the station. | Regenerate the key from the SAME project (babson-radio); check IAM roles (Firebase Admin SDK / Editor). |
| BR-SRV-008 | **Server couldn't reach Firebase**: Network timeout or connection failure to Google services. | Wait a minute and retry. | Check status.firebase.google.com; usually transient. |
| BR-SRV-009 | **Encryption key missing**: PII_KEY isn't set on the server, so birthdays and age ranges can't be stored encrypted. | Contact the station. | Vercel → Settings → Environment Variables → add PII_KEY (run: openssl rand -base64 32), then redeploy. Keep a copy: without it saved birthdays can't be read. |

## App & connection

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-CLI-001 | **Can't reach Babson Radio**: The device is offline or the server didn't answer. | Check your internet connection and try again. | Sign in as an admin on the same device and open /api/health (it is admin-only). |
| BR-CLI-002 | **App not connected to server**: The iOS app's server address isn't set. | Update the app. | BackendConfig.baseURLString must be the live site URL, no trailing slash. |
| BR-CLI-003 | **Sign-in not set up in this app build**: The iOS build is missing Firebase or GoogleService-Info.plist. | Update the app. | Add the Firebase package and a correctly named GoogleService-Info.plist to the BabsonRadio target; clean build. |
| BR-CLI-004 | **Unreadable server reply**: The server answered with something the app couldn't understand. | Update the app and retry. | Compare app and website versions; check /api/health (admin-only). |
| BR-CLI-005 | **Playback couldn't start**: The stream didn't load. | Check your connection and try again. | Open the stream URL directly; check the Asura panel (source connected? bitrate/listener limit?). |

## Studio PC

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-BTH-001 | **Not the studio PC**: The go-live page was opened somewhere the studio helper is not running, or the helper's secret does not match the website's. | Use the studio PC. | On the studio PC, check the helper window is running. STUDIO_PC_SECRET in tools/studio-helper/.env must match the Vercel variable of the same name. |
| BR-BTH-002 | **Studio helper refused**: The helper on the studio PC rejected the control token (expired, or signed with another secret). | Sign out and sign in again on the studio PC. | Check the PC clock is right and the two STUDIO_PC_SECRET values match. |
| BR-BTH-003 | **Studio session over**: The studio PC session this request belongs to ended or belongs to someone else. | Sign in again on the studio PC. | — |
| BR-BTH-004 | **Studio PC not set up**: STUDIO_PC_SECRET is missing or too short on the website server. | Tell a station admin. | Add STUDIO_PC_SECRET (32+ random characters) in Vercel and redeploy. Use the same value in tools/studio-helper/.env. |
| BR-BTH-005 | **Website not reachable from the studio PC**: The studio PC's own copy of the booth could not reach babsonradio.com (no internet, or the site and its backup both down). | Check the studio PC's internet. Music and the sound board still work. | The helper passes the booth's /api calls to SITE_URL; check the PC's network and that babsonradio.com answers. |
| BR-BTH-006 | **Needs the website**: babsonradio.com's server is down and its backup can't do this one (door QR sign-in, guests, Request to go live). | Sign in on the studio PC instead, or try again when the site is back. | Answered by the Cloudflare fallback Worker while Vercel is down. |

## Library worker

| Code | What it is | What the user should do | What staff check |
|---|---|---|---|
| BR-LIB-001 | **Library worker not set up**: WORKER_SECRET is missing or shorter than 32 characters on the website server. | Tell a station admin. | Add WORKER_SECRET (32+ random characters) in Vercel and redeploy. Use the same value on the studio PC. |
| BR-LIB-002 | **Studio PC not accepted**: The worker's signature was wrong or expired, or its sign-in token is not the studio worker's. | Nothing to do on the website; check the studio PC. | The PC clock must be within 2 minutes. WORKER_SECRET must match on the PC and in Vercel. Each nonce works once. |
| BR-LIB-003 | **Job type not allowed**: The job type is not one of the allowed library jobs. | Pick a job from the Library page. | Allowed: library.scan, fetch_metadata, fetch_art, analyze_beats, measure_loudness, apply, undo, schedule.reconcile. |
| BR-LIB-004 | **Job parameters not valid**: The job's params do not fit its type (unknown key, too many ids, bad value). | Change the options and try again. | See LIBRARY_WORKER.md for the params of each job type. |
| BR-LIB-005 | **Job already queued**: A job of this type is already queued or running. | Wait for it to finish, or cancel it first. | If the PC is off, cancel the queued job from the Library page. |
| BR-LIB-006 | **Job not found**: No job with that id. | Refresh the Library page. | — |
| BR-LIB-007 | **Job already finished**: Only queued or running jobs can be cancelled. | Nothing to do. | — |
| BR-LIB-008 | **Proposal can't be changed**: The proposal does not exist, or it was already applied. | Refresh the list. | — |
| BR-LIB-009 | **Proposal edit not valid**: An edited field is not allowed, empty, or the art link is not https. | Fix the field and save again. | Editable: title, artist, album, artUrl. |
| BR-LIB-010 | **Request not valid**: A list was empty or too long (400 ids at most), an id was not valid, or a filter was unknown. | Select fewer rows and try again. | — |
| BR-LIB-011 | **Change refused**: The PC reported a change the server will not record: the job is not running, it is the wrong kind of job, the song has no approved proposal, or the change was already undone. | Nothing to do on the website; tell the station team. | Apply jobs may only change songs whose proposal is approved. An undo can be recorded once per change. |
| BR-LIB-012 | **Beats shard full**: One beats document would grow past the safe size. | Tell a station admin. | Split the shard (use two characters) in lib/worker.ts beatShard before adding more beats. |
| BR-LIB-013 | **Too many tries**: Too many refused worker requests in a minute. | Wait a minute. | Check WORKER_SECRET and the PC clock. |
