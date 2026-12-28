#!/bin/bash
# Serve the latest pushed main on the Mac server: fetch, build, restart. Your own folder (~/Developer/BabsonRadio) is not touched.
#   bash ~/Developer/BabsonRadio/tools/mac-server/update.sh
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
SRV="$HOME/Developer/BabsonRadio-server"
git -C "$REPO" fetch -q origin main || { echo "git fetch failed"; exit 1; }
# The build refreshes content/docs in the server copy (scripts/sync-docs.mjs), and that must not block the next update. Nothing is lost:
# any change in the server copy is saved to a patch next to it first, then checkout -f moves it to the newly pushed main.
if [ -n "$(git -C "$SRV" status --porcelain --untracked-files=no)" ]; then
  SAVED="$HOME/Developer/BabsonRadio-server-changes-$(date +%Y%m%d-%H%M%S).patch"
  git -C "$SRV" diff > "$SAVED" && echo "Saved the server copy's own changes to $SAVED"
fi
git -C "$SRV" checkout -q -f --detach origin/main || { echo "could not update the server copy"; exit 1; }
cp "$REPO/babsonsound-web/.env.production.local" "$SRV/babsonsound-web/.env.production.local"
cd "$SRV/babsonsound-web" && npm ci --no-audit --no-fund && npm run build || { echo "Build failed: the old version keeps running."; exit 1; }
launchctl kickstart -k "gui/$(id -u)/com.babsonradio.web"
sleep 8
echo "Now serving $(git -C "$SRV" log --oneline -1)"
bash "$REPO/tools/mac-server/health.sh"
