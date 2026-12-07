# Babson Poster Kit

Makes on-brand Babson Sound, Babson Radio and Studio posters and posts from a small JSON spec. The brand rules live in the script, so every variation stays on brand.

    pip install pillow numpy playwright qrcode     # once; Chrome or Chromium must be installed
    python3 make_poster.py examples/*.json --out out/

Each spec renders `<name>.png` (post and story: 1080 px wide; print: 2550x3300 at 300 dpi), `<name>.pdf` for print, and `<name>.report.json`. The report lists the rules applied and any warnings, such as text that is too tall for the frame or a title that had to shrink.

## Options

| Option | Values | Notes |
|---|---|---|
| `look` | `sound` · `radio` · `studio` | Sound: the club (leather, Casey titles). Radio: the station (oak, leather panel, beaver, EQ). Studio: the gear (metal, LCD, keys) for trainings, studio access and going on air. |
| `format` | `post` · `story` · `print` | 1080x1350 · 1080x1920 · 8.5x11 (PNG at 300 dpi + PDF) |
| `colorway` | `dark` · `white` · `mono` | Dark is the standard. White uses far less ink. Mono is black on white for the copier. |
| `layout` | `stack` · `centered` · `bottom` · `corners` | corners: for a tinted full-bleed photo. Big title top left, small tagline (`subtitle`) under it, date and time top right, small lines bottom left and right (see `corners`). stack: the title at the top and the details in the middle. centered: everything centered. bottom: the title sits low, leaving the top of a photo clear. |
| `kicker` | text | Small all-caps line above the title ("Babson Sound presents", "Applications open") |
| `title` | text, `\n` for a line break | The hook. Four words or fewer. It is sized to fill the width automatically. Sound: lowercase Casey. Radio and Studio: type it in Title Case. |
| `subtitle` | text | One line: what it is. |
| `body` | text | Optional, 160 characters at most. |
| `block.type` | `none` · `info` · `list` · `steps` · `roles` | info: `[{label, value}]` (When/Time/Where); list: `["...", ...]` (2-6 cards); steps: `[{title, text}]` (2-4, the last is the live key in Studio); roles: `[{name, text}]` (2-4) |
| `cta` | `{text, sub}` or `null` | The action band ("Join us on Belong" / "belong.babson.edu/bcr") |
| `background` | `{"type":"texture","name":…}` | `auto` (the look's own), `leather`, `leather-green`, `oak-dark`, `oak-light`, `metal-night`, `metal-day`, `ceramic`, `paper` |
| `background` | `{"type":"image","path":…,"tint":…,"strength":0-1,"scrim":true}` | Your photo as the full background. `tint`: `none` · `green` (green duotone) · `dark-green` · `black` (dark and muted) · `neon` (black to light green) · `mono`. With a dark colorway a soft shadow is added top and bottom so text stays readable. With white or mono the photo sits behind a paper wash. |
| `image` | `{"path":…,"tint":…,"strength":0-1}` | Your photo as a framed, tilted photo card in the middle (taped on Sound). |
| `corners` | `{date, time, bottom_left, bottom_right, color}` | Layout `corners` only. `date` and `time` are the big top-right lines (use `\n` to break), the bottom two are small lines. `color` overrides the text color (default brand neon on dark). `title` and `subtitle` are the big title and the small tagline. Best with `background` image, tint `green`. |
| `effects` | `{"blur":0-1,"compress":0-1,"noise":0-1}` or `"rough"` · `"photocopy"` · `"screenshot"` | Makes the finished poster look less refined. `blur` softens, `compress` adds low-res and JPEG block artifacts, `noise` adds grain. Strength is 0 (off) to 1 (heavy); about 0.3-0.5 reads as a screenshot, 0.8+ as a bad photocopy. Applies to PNG and the print PDF (which becomes an image). Needs numpy. |
| `training_line` | `true`/`false` | **Required for studio nights and any public physical event.** |
| `beaver` | `true`/`false` | Radio and Studio only (always off on Sound). A sticker over the top left of the title. |
| `eq` | `true`/`false` | Radio only: the LED level meter along the bottom of the panel. |
| `lcd` | `{big, big_live, top_left, top_right, bottom_left, bottom_right, side_label, side_value}` or `false` | Studio only: the display at the top. `big_live:true` lights `big` in On Air orange; use it only for live things. |
| `tilt` | `true`/`false` | Slight rotation on cards, bands, stickers and the QR |
| `qr_url`, `qr_label` | text | Print only. Defaults: babsonradio.com / "Scan to listen" (Radio, Studio); belong.babson.edu/bcr / "Scan to join" (Sound). |
| `name` | text | Output file name |

The main options alone give 3 looks x 3 formats x 3 colorways x 3 layouts x 5 blocks x 15 backgrounds (9 textures + a photo in 6 tints) = 6,075 combinations, before any text.

## Rules the script enforces
- The Sound logo sits bottom right on everything. Radio and Studio add "Babson / Radio" stacked beside it.
- Instagram (post, story) never has a QR code: it says "Link in bio" and "learn more at belong.babson.edu/bcr". Print gets a tilted QR sticker and "visit belong.babson.edu/bcr for more".
- The beaver appears only on Radio and Studio pieces.
- Story content stays out of the top 250 px and bottom 340 px. Nothing is smaller than 30 px on social or about 13 pt in print.
- On Air orange (#E8462B) is used only for live elements.
- Mono turns the logo, beaver, photos and textures to grayscale, and all accents to black.

## Assets
`assets/` holds the brand fonts (Barlow Semi Condensed, VT323, Casey Neistat), the Sound logo (color and mono), the beaver sticker (color and mono), and the textures (black and green leather, dark and light oak, ivory ceramic, and brushed metal for day and night, made with the booth's `make_assets.py`).
