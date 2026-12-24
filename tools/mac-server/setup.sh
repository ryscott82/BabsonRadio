#!/bin/bash
# Babson Radio: run babsonradio.com on this Mac as the backup server while Vercel is down. Safe to run again.
#   bash ~/Developer/BabsonRadio/tools/mac-server/setup.sh
# What it does (README.md in this folder has the why):
#   1. a separate copy of main at ~/Developer/BabsonRadio-server (so your own unpushed work is never served)
#   2. npm ci + next build there, then `next start` on port 3100 as a login item that restarts itself (launchd)
#   3. a free Cloudflare Tunnel from https://origin-mac.babsonradio.com to that port (cloudflared, also launchd)
#   4. keeps the Mac from sleeping while it is plugged in (caffeinate, launchd)
#   5. runs the daily auto DJ planning at 4 AM, which Vercel Cron does while Vercel is up
# Nothing here changes the live failover Worker or babsonradio.com itself. That is a separate switch (README step 4).

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
SRV="$HOME/Developer/BabsonRadio-server"
WEB="$SRV/babsonsound-web"
PORT=3100
HOST=origin-mac.babsonradio.com
TUNNEL=babsonradio-mac
LA="$HOME/Library/LaunchAgents"
LOGS="$HOME/Library/Logs/BabsonRadio"
CFDIR="$HOME/.cloudflared"
step() { printf '\n== %s\n' "$*"; }
warn() { printf '   ! %s\n' "$*"; }
stop() { printf '\n!! %s\nStopped. Fix that and run this script again.\n' "$*"; exit 1; }
mkdir -p "$LA" "$LOGS" "$CFDIR" "$HOME/.local/bin"

step "1/6 Checks"
NODE="$(command -v node)" || stop "Node is not installed (it is for npm run dev, so check your PATH)."
NPM="$(command -v npm)"
echo "   Node $("$NODE" -v) at $NODE"
ENVF="$REPO/babsonsound-web/.env.production.local"
[ -f "$ENVF" ] || stop "Missing babsonsound-web/.env.production.local (the production secrets). README step 1 says how to get it."
for k in FIREBASE_SERVICE_ACCOUNT_JSON NEXT_PUBLIC_FIREBASE_API_KEY AZURACAST_API_KEY CRON_SECRET NEXT_PUBLIC_SITE_URL; do
  grep -q "^$k=." "$ENVF" || grep -q "^$k=." "$REPO/babsonsound-web/.env.local" 2>/dev/null || warn "$k is not set in .env.production.local"
done
grep -q '^NEXT_PUBLIC_USE_EMULATORS=1' "$ENVF" && stop ".env.production.local turns on the emulators. Remove NEXT_PUBLIC_USE_EMULATORS."

step "2/6 Server copy of main at $SRV"
cd "$REPO" || stop "Can't open $REPO"
git fetch -q origin main || warn "git fetch failed; using the main you already have"
if [ ! -d "$SRV/.git" ] && [ ! -f "$SRV/.git" ]; then
  git worktree add --detach "$SRV" origin/main || stop "Could not make the server copy."
else
  git -C "$SRV" checkout -q --detach origin/main || stop "Could not move the server copy to origin/main."
fi
cp "$ENVF" "$WEB/.env.production.local"
[ -f "$REPO/babsonsound-web/.env.local" ] && cp "$REPO/babsonsound-web/.env.local" "$WEB/.env.local"
echo "   Serving commit $(git -C "$SRV" log --oneline -1)"

step "3/6 Install and build (a few minutes)"
cd "$WEB" || stop "Can't open $WEB"
"$NPM" ci --no-audit --no-fund || stop "npm ci failed."
"$NPM" run build || stop "The build failed. The error is just above."

step "4/6 cloudflared"
CF="$(command -v cloudflared)"
if [ -z "$CF" ]; then
  if command -v brew >/dev/null; then brew install cloudflared; CF="$(command -v cloudflared)"
  else
    ARCH=$([ "$(uname -m)" = arm64 ] && echo arm64 || echo amd64)
    curl -fsSL "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-$ARCH.tgz" | tar -xz -C "$HOME/.local/bin" && CF="$HOME/.local/bin/cloudflared"
  fi
fi
[ -x "$CF" ] || stop "Could not install cloudflared."
echo "   $("$CF" --version)"
TOKENF="$CFDIR/babsonradio-tunnel.token"
if [ -s "$TOKENF" ]; then
  echo "   Token tunnel: using $TOKENF (made in the Cloudflare dashboard; hostname and DNS are set there)."
  TUNNEL_CMD="exec '$CF' tunnel --no-autoupdate run --token \"\$(cat '$TOKENF')\""
else
  if [ ! -f "$CFDIR/cert.pem" ]; then
    echo "   A browser window opens: sign in to Cloudflare and click babsonradio.com, then come back here."
    "$CF" tunnel login || stop "Cloudflare sign-in did not finish."
  fi
  "$CF" tunnel info "$TUNNEL" >/dev/null 2>&1 || "$CF" tunnel create "$TUNNEL" || stop "Could not create the tunnel."
  TID="$("$CF" tunnel list --name "$TUNNEL" --output json | "$NODE" -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const t=JSON.parse(s||"[]")[0];process.stdout.write(t?t.id:"")})')"
  [ -n "$TID" ] || stop "Could not read the tunnel id."
  "$CF" tunnel route dns "$TUNNEL" "$HOST" 2>&1 | sed 's/^/   /'
  cat > "$CFDIR/$TUNNEL.yml" <<EOF
tunnel: $TID
credentials-file: $CFDIR/$TID.json
ingress:
  - hostname: $HOST
    service: http://127.0.0.1:$PORT
  - service: http_status:404
EOF
  TUNNEL_CMD="exec '$CF' tunnel --no-autoupdate --config '$CFDIR/$TUNNEL.yml' run"
fi

step "5/6 Login items (launchd)"
plist() { # name, then the program and its arguments; KeepAlive restarts it if it stops
  local name=$1; shift
  {
    echo '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
    echo "<plist version=\"1.0\"><dict><key>Label</key><string>$name</string><key>ProgramArguments</key><array>"
    for a in "$@"; do echo "<string>$a</string>"; done
    echo "</array><key>WorkingDirectory</key><string>$WEB</string>"
    echo "<key>EnvironmentVariables</key><dict><key>NODE_ENV</key><string>production</string><key>PATH</key><string>$(dirname "$NODE"):/usr/bin:/bin:/usr/sbin:/sbin</string></dict>"
    echo "<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer>"
    echo "<key>StandardOutPath</key><string>$LOGS/$name.log</string><key>StandardErrorPath</key><string>$LOGS/$name.log</string></dict></plist>"
  } > "$LA/$name.plist"
}
plist com.babsonradio.web "$NODE" "$WEB/node_modules/next/dist/bin/next" start -p "$PORT" -H 127.0.0.1
plist com.babsonradio.tunnel /bin/bash -c "$TUNNEL_CMD"
# -i idle sleep, -m disk, -s system sleep (only while on power). Closing the lid still sleeps unless an external display is attached.
plist com.babsonradio.awake /usr/bin/caffeinate -ims
# Daily auto DJ planning at 4 AM (Vercel Cron's 9:00 UTC). Not KeepAlive: it runs once at that time.
plist com.babsonradio.cron /bin/bash "$REPO/tools/mac-server/cron.sh"
sed -i '' 's#<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>#<key>StartCalendarInterval</key><dict><key>Hour</key><integer>4</integer><key>Minute</key><integer>0</integer></dict>#' "$LA/com.babsonradio.cron.plist"
for n in web tunnel awake cron; do
  launchctl bootout "gui/$(id -u)/com.babsonradio.$n" 2>/dev/null
  launchctl bootstrap "gui/$(id -u)" "$LA/com.babsonradio.$n.plist" || warn "could not start com.babsonradio.$n"
done

step "6/6 Health check (waits for the site to start)"
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 2; done
bash "$REPO/tools/mac-server/health.sh"
echo
echo "Done. The Mac serves https://$HOST. babsonradio.com does not use it yet: README step 4 turns that on."
