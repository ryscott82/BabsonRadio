#!/bin/bash
# Stop the Mac server: removes the login items. Leaves the tunnel, its DNS name and ~/Developer/BabsonRadio-server in place
# (README "Turning it off" says how to remove those too).
for n in web tunnel awake cron; do
  launchctl bootout "gui/$(id -u)/com.babsonradio.$n" 2>/dev/null
  rm -f "$HOME/Library/LaunchAgents/com.babsonradio.$n.plist"
done
echo "Stopped. The Mac can sleep again and no longer serves the site."
