#!/usr/bin/env bash
# Makes the studio PC's own copy of the booth page: tools/studio-helper/www (the helper serves it at http://127.0.0.1:7781/booth, so the
# panel and all its pictures load from the PC even when babsonradio.com is down). Run after changing the booth, commit www/ with it; the PC
# gets it with its next helper update. The page's Firebase web key comes from the helper's .env: the helper puts it in place of the stand-in
# below as it sends the code (lib/localpage.mjs KEY_STANDIN). See tools/studio-helper/lib/localpage.mjs.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=../tools/studio-helper/www
export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_FIREBASE_API_KEY=from-the-helper NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=babson-radio.firebaseapp.com NEXT_PUBLIC_FIREBASE_PROJECT_ID=babson-radio
export NEXT_PUBLIC_STREAM_URL=https://a12.asurahosting.com/listen/babson_radio/radio.mp3   # the station stream, for Play radio on the welcome screen (public; same as the iOS app)
export NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET= NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID= NEXT_PUBLIC_FIREBASE_APP_ID=
# Pages that read Firestore while building get nothing (the emulator addresses point nowhere); only /booth is kept.
export FIRESTORE_EMULATOR_HOST=127.0.0.1:9 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9
export NEXT_DIST_DIR=.next-booth-local
npx next build
# The build adds its folder to tsconfig.json; that is only for this build, so put it back.
git checkout -- tsconfig.json 2>/dev/null || true
D=.next-booth-local
rm -rf "$OUT" && mkdir -p "$OUT/_next"
cp "$D/server/app/booth.html" "$OUT/booth.html"
cp -r "$D/static" "$OUT/_next/static"
cp -r public/booth public/booth-es2 "$OUT/"
# Everything else the page asks for by address (icons, the manifest): copy it if public/ has it.
grep -oE '(href|src)="/[^"_][^"]*"' "$OUT/booth.html" | sed -E 's/^(href|src)="//; s/"$//; s/\?.*//' | sort -u | while read -r p; do
  [ -f "public$p" ] && mkdir -p "$OUT$(dirname "$p")" && cp "public$p" "$OUT$p"
  [ -f "app$p" ] && cp "app$p" "$OUT$p"
done
# Pictures the page's styles ask for (the site-wide stylesheet points at a few under /hw and /room).
grep -rhoE '/(hw|room)/[A-Za-z0-9._-]+' "$OUT/_next/static" | sort -u | while read -r p; do
  [ -f "public$p" ] && mkdir -p "$OUT$(dirname "$p")" && cp "public$p" "$OUT$p"
done
# Built from this commit (the helper's update check compares the helper, which carries www/ with it).
git rev-parse --short HEAD > "$OUT/BUILT_FROM.txt"
echo "www: $(du -sh "$OUT" | cut -f1)"
