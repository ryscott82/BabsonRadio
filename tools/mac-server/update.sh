#!/bin/bash
# Serve the latest pushed main on the Mac server: fetch, build, restart. Your own folder (~/Developer/BabsonRadio) is not touched.
#   bash ~/Developer/BabsonRadio/tools/mac-server/update.sh
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
SRV="$HOME/Developer/BabsonRadio-server"
git -C "$REPO" fetch -q origin main || { echo "git fetch failed"; exit 1; }
git -C "$SRV" checkout -q --detach origin/main || { echo "could not update the server copy"; exit 1; }
cp "$REPO/babsonsound-web/.env.production.local" "$SRV/babsonsound-web/.env.production.local"
cd "$SRV/babsonsound-web" && npm ci --no-audit --no-fund && npm run build || { echo "Build failed: the old version keeps running."; exit 1; }
launchctl kickstart -k "gui/$(id -u)/com.babsonradio.web"
sleep 8
echo "Now serving $(git -C "$SRV" log --oneline -1)"
bash "$REPO/tools/mac-server/health.sh"
