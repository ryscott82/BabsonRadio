# Page help

The longer explanations behind the short lines on the admin pages. Each page links to its section here.

## Launch email
This emails everyone who made an account before launch to say the radio is open. Check the counts, send yourself a test, then send to everyone.
People who unsubscribed or already got this email are skipped, so it is safe to stop and continue. Sending happens in batches while this page is open, so keep the tab open until it says it is done.

## Blocked words
Hosts cannot send these words to listeners or staff from the Host tab. Capital letters, look-alike characters (like $ for s), stretched letters, spaced-out letters and star-outs (f*ck) are caught too. Whole words are matched, so ordinary words that happen to contain a rude one are fine.

## Auto DJ
The matrix has a Weekdays / Weekend switch, and each side is set separately. Weekdays run from Sunday 9 PM to Thursday 9 PM, and the weekend from Thursday 9 PM to Sunday 9 PM. Each side has a row per playlist and a column per part of the day: mornings 5a–12p, afternoons 12–5p, evenings 5–9p, nights 9p–2a, and overnight 2–5a. A night and the overnight after it count with the day the night began. A weekend box you have never set starts as a copy of the weekday one. Tap a box to step through Never, Rarely, Sometimes, Often and Mostly. Each word counts twice the one before (Rarely 1, Sometimes 2, Often 4, Mostly 8), and a playlist's share of a column is its count over the column's total, so the percentages work themselves out with any number of playlists. Never everywhere means a playlist does not play.

Seasonal playlists (Christmas, Halloween) show in the matrix and play only on the days their special days cover. Christmas ramps up by itself: one hour a day (noon to 1 PM) in November, a third of the music Dec 1–10, half Dec 11–22 (both from 6 AM to 9 PM only), and all of it, day and night, Dec 23–25. Halloween plays now and then the week before Halloweekend and a little more on Halloweekend (the Thursday to Sunday around the Saturday nearest Oct 31). Change or remove any of these on the Special days calendar.

Clean and explicit versions: the clean one plays 6 AM to 8 PM, the explicit one 8 PM to 6 AM. "Play more of what listeners like" multiplies a playlist's share by how it does with listeners at that time of day (0.4× to 2×); it never moves a playlist into a part where it is Never.

## Server load: feature impact
Calls an hour are from the backend report and are estimates. Server time per call is from this one server over the last hour, so it is blank until that route has run here. Calls that Vercel answers from its cache never reach a server. Shared work does not grow with the number of listeners; per-listener work does, so the first rows move the limit as the audience grows and the shared rows set the floor.
