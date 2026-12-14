# Backup site and auto-switch (Cloudflare)

If babsonradio.com (Vercel) is down or paused, visitors see a small page with the live stream, now playing, the coming-up list and a link to the music library. It runs on Cloudflare Pages (free) and needs nothing from Vercel or Firebase.

Files
- `index.html`: the whole backup page. Reads AzuraCast's public pages (`/api/nowplaying/babson_radio`, `/api/station/babson_radio/schedule`, `/public/babson_radio/ondemand`). The stream address comes from the now-playing data, so nothing is hard-coded except the AzuraCast address at the top of the script.
- `worker.js` + `wrangler.toml`: a Cloudflare Worker in front of babsonradio.com. Normal visits pass straight through. If the site errors, answers 402 (paused), 429, 5xx or takes over 6 s, page visits get the backup page. APIs and files are never replaced.

What Ryan does (once)
1. Make a free Cloudflare account (or use the one for the domain).
2. Pages: Workers & Pages > Create > Pages > Connect to Git > this repo, build command empty, output directory `backup-site`. Name the project `babsonradio-backup` (or change BACKUP_URL in wrangler.toml to the real `.pages.dev` address).
3. Check the Pages address works on a phone: music plays, now playing shows.
4. Domain: babsonradio.com must use Cloudflare DNS for the Worker to sit in front. Transfer status unknown (the IONOS 60-day block should have ended in early December). Alternative that needs no transfer: change only the nameservers to Cloudflare while the registrar stays at IONOS.
5. In Cloudflare DNS keep the records Vercel gave (proxied, orange cloud) and set SSL/TLS to Full (strict).
6. Deploy the Worker (Workers & Pages > Create > Worker, paste worker.js, set BACKUP_URL) and add routes `babsonradio.com/*` and `www.babsonradio.com/*`.
7. Test: temporarily set TIMEOUT_MS to 1 (forces the backup page), open the site, then set it back to 6000.

Known limits
- No sign-ins or member pages while the backup shows.
- Needs the stream to be https (AzuraCast's port 8000 stream is; if a browser blocks it as mixed content, use AzuraCast's https listen URL).
- The "coming up" list shows AzuraCast playlist names, not the show titles from the site.
- Putting Cloudflare in front adds a small extra hop for normal visits and a second place to manage DNS.
