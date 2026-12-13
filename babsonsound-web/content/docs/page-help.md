# Page help

The longer explanations behind the short lines on the admin pages. Each page links to its section here.

## Launch email
This emails everyone who made an account before launch to say the radio is open. Check the counts, send yourself a test, then send to everyone.
People who unsubscribed or already got this email are skipped, so it is safe to stop and continue. Sending happens in batches while this page is open, so keep the tab open until it says it is done.

## Blocked words
Hosts cannot send these words to listeners or staff from the Host tab. Capital letters, look-alike characters (like $ for s), stretched letters, spaced-out letters and star-outs (f*ck) are caught too. Whole words are matched, so ordinary words that happen to contain a rude one are fine.

## Auto DJ
For each part of the week, the playlists share 1.00 between them. Slide one up and the others shrink to make room, so a 0.60 plays about twice as often as a 0.30, and 0 means never in that part. You should not need to touch the schedule itself.

## Server load: feature impact
Calls an hour are from the backend report and are estimates. Server time per call is from this one server over the last hour, so it is blank until that route has run here. Calls that Vercel answers from its cache never reach a server. Shared work does not grow with the number of listeners; per-listener work does, so the first rows move the limit as the audience grows and the shared rows set the floor.
