# Mac backup server

While Vercel is down, Ryan's Mac can serve the whole babsonradio.com site (sign-in, studio, booking, APIs), not just the static backup page. It uses free tools only: Next.js on the Mac, a free Cloudflare Tunnel, and the failover Worker we already have.

```
visitor → babsonradio.com (Cloudflare) → failover Worker
            ├─ Vercel answers fine            → Vercel (normal)
            ├─ Vercel 402/429/5xx/timeout     → the Mac, via https://origin-backup.babsonradio.com (Cloudflare Tunnel)
            └─ the Mac is asleep, offline or erroring → the static backup page (pages), or a 503 JSON error (API calls)
```

The Mac serves its own copy of **pushed `main`** at `~/Developer/BabsonRadio-server`. It never serves unpushed work from `~/Developer/BabsonRadio`.

## 1. Production secrets (once)

The site needs its production settings, and `.env.local` only has the browser ones. Make `babsonsound-web/.env.production.local` in `~/Developer/BabsonRadio`. Git ignores it, so never commit it.

The easy way, if the Vercel CLI still works while the project is paused:
```
cd ~/Developer/BabsonRadio/babsonsound-web
npx vercel link            # pick the babsonradio project
npx vercel env pull --environment=production .env.production.local
```
Values marked "Sensitive" in Vercel come back empty. Fill those in by hand:
- `FIREBASE_SERVICE_ACCOUNT_JSON`: in Firebase console, go to Project settings > Service accounts > Generate new private key. Paste the whole JSON on one line, inside single quotes.
- `CRON_SECRET`, `STREAM_SECRET`, `AZURACAST_API_KEY`, `RESEND_API_KEY` and the others in `.env.example`.

Then check that these lines are there:
```
NEXT_PUBLIC_SITE_URL=https://babsonradio.com
```
Also make sure there is **no** `NEXT_PUBLIC_USE_EMULATORS` line.

## 2. Set up the Mac (once, about 10 minutes)

```
bash ~/Developer/BabsonRadio/tools/mac-server/setup.sh
```
The script stops with a message if something is missing, and it's safe to run again. Partway through it opens a browser to sign in to Cloudflare. Pick **babsonradio.com** there. It then:
- builds the site and runs it on port 3100. If it ever stops, it restarts within about 10 seconds, and it starts again when you log in.
- creates the tunnel `babsonradio-mac` and the new DNS name `origin-backup.babsonradio.com`. babsonradio.com and www are not changed.
- keeps the Mac awake while it's plugged in.
- runs the daily auto DJ planning at 4 AM, which Vercel Cron normally does. Birthday emails are left to Vercel, so nobody gets two.

## 3. Check it

```
bash ~/Developer/BabsonRadio/tools/mac-server/health.sh
```
Every line should say OK. Then open https://origin-backup.babsonradio.com on your phone over cellular. It should be the full site.

## 4. Turn it on for babsonradio.com (needs your OK)

The Worker change is in `backup-site/worker.js`, and it does nothing until a setting is added. In Cloudflare, go to Workers & Pages > **babsonradio-failover** > Settings > Variables and add:
```
ORIGIN_BACKUP_URL = https://origin-backup.babsonradio.com
```
Save and deploy. To turn it off, delete that variable. Everything then goes back to Vercel or the static page, exactly as before.

## 5. Test plan

| # | Do | Expect |
|---|---|---|
| 1 | Run `health.sh` | All OK |
| 2 | Open https://origin-backup.babsonradio.com on your phone (cellular) | The full site, and you can sign in |
| 3 | While Vercel is paused, open babsonradio.com and in Terminal run `curl -sI https://babsonradio.com \| grep -i x-served` | The full site, and `x-served-by: mac` |
| 4 | Sign in, book a studio slot, like a song | It works, and you can see it saved in Firebase |
| 5 | Unplug the Mac and close the lid, wait a minute, then reload babsonradio.com | The static backup page (`x-backup-site: 1`) |
| 6 | Open the lid, plug in, wait about a minute, then reload | The full site again (`x-served-by: mac`) |
| 7 | `launchctl kickstart -k gui/$(id -u)/com.babsonradio.web`, then reload within 10 s | A short gap at most, then the site again |
| 8 | When Vercel is back, reload | No `x-served-by` header, because Vercel serves again |

## Every day

- **After you push** new code, run `bash ~/Developer/BabsonRadio/tools/mac-server/update.sh`. It builds the new main and restarts. If the build fails, the old version keeps running.
- **Logs** are in `~/Library/Logs/BabsonRadio/`.
- **Risks:** the Mac sleeping is the main one. Closing the lid on battery, or taking it off Wi-Fi, means visitors get the static backup page until it's back. That's safe, just reduced. Optionally, add a free UptimeRobot monitor on `https://origin-backup.babsonradio.com/api/nowplaying` to get an email when it drops.
- Your own `npm run dev` on port 3000 still works next to it.

## Turning it off

```
bash ~/Developer/BabsonRadio/tools/mac-server/uninstall.sh
```
Then remove the `ORIGIN_BACKUP_URL` variable in Cloudflare. If you like, also run `cloudflared tunnel delete babsonradio-mac`, delete the `origin-backup` DNS record, and run `git worktree remove ~/Developer/BabsonRadio-server`.

## Tests

`node --test tools/mac-server/test/worker.test.mjs` checks the failover Worker in all the cases above, using a fake network.
