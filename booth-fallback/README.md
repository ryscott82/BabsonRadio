# Booth fallback Worker

Keeps the studio PC booth working while babsonradio.com (Vercel) is down or paused. Free Cloudflare plan.

**How it works.** The studio helper calls `https://babsonradio.com/api/booth/...` and `/api/words/check`. This Worker sits on those paths. Every call goes to the real site first, unchanged. Only if the site answers 402 (paused), a platform 429, any 5xx, does not answer, or takes more than 6 seconds, the Worker answers from Firestore itself, with the same request and response shapes. Everything else on the site is handled by the backup-page Worker (`backup-site/`) as before. Normal traffic costs one forwarded fetch and a path check.

**What it can do while the site is down:** session (sign-in), idle, studio-status, event, note, check-text, bypass (admin PIN), live, takeover, studio-checkin, recordings/start, recordings/complete, `/api/words/check`.
**What answers "This needs babsonradio.com" (503, code BR-BTH-006):** door, door-claim, guest, guest-add, live-request.
See the report for the small differences (no invite claiming, library entry made when the site is back).

## Set up (about 15 minutes)

You need: the Cloudflare account that has babsonradio.com, and the four values below from Vercel (Project > Settings > Environment Variables; click the eye to reveal).

### A. From the studio PC (or any computer with Node 20+), with wrangler
1. In a terminal: `cd booth-fallback` then `npm install` (creates `package-lock.json`; commit it).
2. `npx wrangler login` (opens a browser; sign in to the Cloudflare account).
3. Add the secrets, one at a time. Each command asks you to paste the value:
   - `npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON` (Vercel variable of the same name; the whole one-line JSON)
   - `npx wrangler secret put STUDIO_PC_SECRET` (Vercel: `STUDIO_PC_SECRET`, the same value as in the studio helper's `.env`)
   - `npx wrangler secret put BOOTH_EMERGENCY_PIN` (Vercel: `BOOTH_EMERGENCY_PIN`)
   - `npx wrangler secret put OWNER_EMAILS` (Vercel: `OWNER_EMAILS`, comma separated)
   - Optional: `npx wrangler secret put BOOTH_TRAINING_VIDEO_ID` (Vercel: `BOOTH_TRAINING_VIDEO_ID`)
4. `npx wrangler deploy`. This creates the Worker `babsonradio-booth-fallback` and its four routes (from `wrangler.toml`).

### B. Or in the Cloudflare dashboard (no terminal)
1. Workers & Pages > Create > Import a repository > pick the BabsonRadio repo. Root directory `booth-fallback`, build command `npm install`, deploy command `npx wrangler deploy` (the same way the backup-page Worker was set up).
2. Open the new Worker > Settings > Variables and Secrets > Add. Add each secret from the list in A.3 as type **Secret**.
3. Settings > Domains & Routes should show the four routes from `wrangler.toml`. If not, add: `babsonradio.com/api/booth/*`, `babsonradio.com/api/words/check`, `www.babsonradio.com/api/booth/*`, `www.babsonradio.com/api/words/check` (zone babsonradio.com).

### C. One setting worth changing
Cloudflare free plan: 100,000 Worker requests a day for the whole account (this Worker and the backup-page Worker together). If that is ever used up, a route can either fail closed (visitors see an error) or fail open (the request goes straight to the site). In Workers & Pages > each Worker > Settings > Domains & Routes > the route's "Failure mode", choose **Fail open**.

## Test it (the site stays up the whole time)
1. In the dashboard: the Worker > Settings > Variables > add a plain variable `FORCE_FALLBACK` = `1` and deploy. (With wrangler: uncomment `FORCE_FALLBACK` in `wrangler.toml`, `npx wrangler deploy`.) A header would not be safe, because anyone could send one.
2. On the studio PC, sign in to the booth. It works with babsonradio.com still up, but every booth call is now answered by the Worker. Check Worker > Logs: lines like `{"fallback":true,"route":"booth/session","reason":"forced"}`.
3. Try: the door code and "Request to go live" show "This needs babsonradio.com, which is down right now." Everything else works.
4. **Turn it off:** delete the `FORCE_FALLBACK` variable (or set it to `0`) and deploy again. Check the logs show no more `forced` lines.

## What the logs say
`{"fallback":true,"route":"booth/event","reason":"origin-502"}`: route and reason only (`forced`, `timeout`, `network`, `origin-402`, `origin-429`, `origin-5xx`). Nothing personal is logged.

## Undo
Delete the Worker's routes (Workers & Pages > the Worker > Settings > Domains & Routes), or delete the Worker. The booth then talks to the site directly, as before.

## For developers
`npm test` (30 tests), `npm run check` (types), `npm run size` (bundle: about 111 KB, 33 KB gzipped). The Worker imports the site's pure rule files from `../babsonsound-web/lib` (access levels, crew, booth tokens' rules, word filter, host shows, studio rules) so the rules live in one place; Firestore access is its own small REST client in `src/firestore.ts`.
