#!/bin/bash
# Daily auto DJ planning on the Mac server (launchd runs this at 4 AM). Vercel Cron does the same while Vercel is up;
# planning twice in a day only re-plans the same days, so it is safe either way. Birthday emails are left to Vercel on purpose,
# so nobody gets two.
WEB="$HOME/Developer/BabsonRadio-server/babsonsound-web"
SECRET=$(grep '^CRON_SECRET=' "$WEB/.env.production.local" | head -1 | cut -d= -f2- | sed 's/^"//;s/"$//')
[ -n "$SECRET" ] || { echo "$(date) no CRON_SECRET"; exit 1; }
echo "$(date) autoschedule: $(curl -s -m 120 -w ' HTTP %{http_code}' -H "Authorization: Bearer $SECRET" http://127.0.0.1:3100/api/cron/autoschedule | tail -c 300)"
