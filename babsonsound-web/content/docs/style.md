# Style guide (Nov 2026)

## Feel
Real studio gear sitting on a wooden desk. Each page is one piece of equipment. Controls look and behave like hardware: keys press in,
knobs turn, displays light up. Light mode: oak desk, green tolex, ivory faceplate. Dark mode: dark oak, black leather, the same parts.
The studio PC (booth) uses its own aluminium "Studio" look; the admin panel uses its own Windows look. Neither style leaks into the listener site.

## Fonts
One family everywhere: Barlow Semi Condensed on the web. The iOS app uses Barlow Condensed (titles) and Barlow (body) until it moves to
Barlow Semi Condensed. Bebas Neue, Outfit, Normalidad and the gold accent are gone; don't bring them back.

- **No all caps anywhere.** Titles, buttons and labels are sentence case ("Full screen", "Sign in"). Station names keep their capitals ("On Air", "Babson Radio").
- **No letter spacing** (`tracking-*`, `letter-spacing`, SwiftUI `.kerning`/`.tracking`). The only exception is the wordmark until the new nameplate ships.
- **Weights:** 400 body, 600 labels and keys, 700 titles. No 300, 500 or 800.
- **Sizes (web, Tailwind):** `text-xs` 12 fine print · `text-sm` 14 body, keys, labels · `text-base` 16 list titles · `text-lg` 18 lead lines ·
  `text-2xl` 24 section headings · `text-3xl`/`text-4xl` page titles · display sizes only for now playing and full screen. No `text-[15px]`-style one-offs.
- iOS keys are 14 pt semibold; web keys are 14 px semibold, so both platforms read the same.

## Color
| Token | Light | Dark |
|---|---|---|
| Background `--br-bg` | #F5F0E8 | #14110D |
| Surface `--br-surface` | #FDFAF4 | #1D1D1A |
| Text `--br-text` | #1A1710 | #EFE9D6 |
| Subtext `--br-sub` | #6A6258 | #B1AA94 |
| Accent `--br-accent` (Tailwind `br-gold`, iOS `brAccent`) | #006644 | #2FB67C |
| On Air / errors `br-red` | #C8302A | #C8302A |

- Green is the accent. Red is only On Air and errors. No yellow.
- Category colors (Library: Music, Interview, Podcast, Talk, News) and the avatar colors are allowed, like Apple Music's genre tiles. They stay muted.
- The album-color mode (host or admin turns on "Color-changing background") is the only time the page follows a cover.

## Volume
The volume knob is in dB: -12 dB to +5 dB, 0 dB = the stream at 100%. Above 0 dB is the boost (overdrive). Safari and every iPhone/iPad
browser stop at 0 dB. The far left stop is off. Double-click returns to 0 dB. Logic: `lib/volume.ts`.

## Default cover
When a track has no art, AzuraCast serves its own default image. Set the station's default album art in AzuraCast to
`Claude outputs/sleeve/babson-radio-default-cover.png` (the beaver sleeve) so the website, the app and the lock screen all show it.

## Shape and layout
Desktop pages fit one screen (`.fit` / `.fit-body`); phones scroll. On phones, the Live page keeps play and volume on the first screen.

## Voice
Sentence case, plain verbs, no apologies in errors. Say what happened and what to do, then the code, e.g.
"Can't reach Babson Radio. Check your connection. (BR-CLI-001)". Codes are listed at `/support/errors` (`ERROR_CODES.md`).
Button text names the action: "Unlock", "Approve", "Sign in". Never say "Auto DJ" on the listener site or app; say "Music".

## Coming next (waiting on the mockup)
Header as a leather/steel rail, footer as the device's back plate, amps sitting on the desk, matched knobs with an engraved dB scale,
printed schedule and booking planner, Library record shelf, Members front desk. See the design review doc in the Babson Radio project.
