# Moving the backup server to the Studio PC (Windows)

Nothing in Cloudflare changes: same tunnel `babsonradio-mac`, same name `origin-backup.babsonradio.com`, same Worker variable. Only one machine should run the tunnel at a time (two would split visitors), so stop the Mac first: `bash tools/mac-server/uninstall.sh`.

## Bring over (from the Mac, `~/.cloudflared/`)
- `<tunnel-id>.json` (the tunnel credentials; the id is in `babsonradio-mac.yml`)
- `babsonradio-mac.yml` (rename it `config.yml`)
- `babsonsound-web/.env.production.local`
Move them by USB or a private channel. They are secrets, never commit them.

## On the PC (PowerShell, as Administrator)
1. `winget install Git.Git OpenJS.NodeJS.LTS Cloudflare.cloudflared` then reopen PowerShell.
2. `git clone https://github.com/ryscott82/babsonradio C:\babson-server` and put `.env.production.local` in `C:\babson-server\babsonsound-web\`.
3. `cd C:\babson-server\babsonsound-web; npm ci; npm run build`
4. Put the two cloudflared files in `C:\Users\<you>\.cloudflared\`, and edit `config.yml`: set `credentials-file:` to that Windows path and keep `service: http://127.0.0.1:3100`.
5. Run the site at startup (Task Scheduler, run whether logged on or not, restart on failure):
   `cmd /c "cd /d C:\babson-server\babsonsound-web && set NODE_ENV=production && npx next start -p 3100 -H 127.0.0.1"`
6. Run the tunnel as a Windows service: `cloudflared --config C:\Users\<you>\.cloudflared\config.yml service install`, then `Start-Service cloudflared`.
7. Stop Windows sleep: `powercfg /change standby-timeout-ac 0`.
8. Check: `curl.exe -s -o NUL -w "%{http_code}" https://origin-backup.babsonradio.com/api/nowplaying` should print 200.
9. The 4 AM auto DJ job (cron.sh on the Mac): make a daily Task Scheduler task at 4 AM running `curl.exe -s -H "Authorization: Bearer <CRON_SECRET from .env.production.local>" http://127.0.0.1:3100/api/cron/autoschedule`.
To update: `git pull; npm ci; npm run build`, then restart the Task Scheduler task.
