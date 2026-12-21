#!/bin/bash
# Babson Radio Mac server: is everything up?   bash ~/Developer/BabsonRadio/tools/mac-server/health.sh
PORT=3100
HOST=origin-backup.babsonradio.com
ok() { printf '   OK    %s\n' "$*"; }
bad() { printf '   FAIL  %s\n' "$*"; BAD=1; }
BAD=0
for n in web tunnel awake; do
  launchctl print "gui/$(id -u)/com.babsonradio.$n" 2>/dev/null | grep -q 'state = running' && ok "com.babsonradio.$n is running" || bad "com.babsonradio.$n is not running (log: ~/Library/Logs/BabsonRadio/com.babsonradio.$n.log)"
done
c=$(curl -s -o /dev/null -w '%{http_code}' -m 15 "http://127.0.0.1:$PORT/")
[ "$c" = 200 ] && ok "site on this Mac answers ($c)" || bad "site on this Mac answers $c"
c=$(curl -s -o /dev/null -w '%{http_code}' -m 15 "http://127.0.0.1:$PORT/api/nowplaying")
[ "$c" = 200 ] && ok "now playing API answers ($c)" || bad "now playing API answers $c"
c=$(curl -s -o /dev/null -w '%{http_code}' -m 20 "https://$HOST/")
[ "$c" = 200 ] && ok "https://$HOST answers through the tunnel ($c)" || bad "https://$HOST answers $c (530 or 1033 = tunnel down, 502 = site down)"
pmset -g assertions 2>/dev/null | grep -q 'caffeinate' && ok "sleep is blocked (caffeinate)" || bad "nothing is keeping the Mac awake"
pmset -g batt 2>/dev/null | grep -q "AC Power" && ok "on power" || bad "on battery: the Mac will sleep (caffeinate -s only works on power)"
c=$(curl -s -D - -o /dev/null -m 20 -H 'accept: text/html' "https://babsonradio.com/" | tr -d '\r' | grep -i '^x-served-by\|^x-backup-site' | tr '\n' ' ')
echo "   info  babsonradio.com right now: ${c:-served by Vercel}"
exit $BAD
