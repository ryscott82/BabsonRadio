#!/usr/bin/env python3
"""Babson Sound / Babson Radio poster and post generator.

    python3 make_poster.py spec.json [more.json ...] --out OUTDIR

Each spec is a JSON object (see README.md for every option). Output per spec:
  <name>.png          post/story: 1080 px wide; print: 2550x3300 (8.5x11 at 300 dpi)
  <name>.pdf          print only, 8.5x11 in
  <name>.report.json  the spec as rendered, the rules that were applied, and any warnings
                      (text overflow, title too small, brand-rule corrections)

The brand rules from the Babson Sound Brand Kit are enforced here, not left to the user:
  * the Sound logo sits bottom right on everything; Radio and Studio add "Babson / Radio" stacked
  * Instagram (post, story): no QR code, "Link in bio" + "learn more at belong.babson.edu/bcr"
  * print: tilted QR sticker + "visit belong.babson.edu/bcr for more"
  * the beaver appears only on Radio and Studio pieces, as a tilted sticker over the title's top left
  * Sound titles: Casey Neistat, lowercase, white with a black outline and a hard green (black in mono) shadow
  * Radio and Studio titles: Barlow Semi Condensed Bold, as typed (use Title Case)
  * the training line is added when the piece is a studio night or a public physical event
  * minimum sizes, safe zones (story top 250 / bottom 340 px), On Air color #E8462B only for live things
  * optional effects (blur / compress / noise, 0-1 each) roughen the finished image so it looks less refined
Requires: python3, Pillow, numpy, playwright (with Chrome or Chromium), qrcode (for print QR codes).
"""
import argparse, base64, hashlib, html, io, json, math, os, shutil, sys, tempfile

KIT = os.path.dirname(os.path.abspath(__file__))
AS = os.path.join(KIT, 'assets')

# ---------------------------------------------------------------- palette (brand kit, Nov 2026)
BLACK, IVORY, DKGREEN, NEON, LTGREEN, MUTED = '#121211', '#f7f4ed', '#173d1c', '#2fa36f', '#c4fc9c', '#b4b0a3'
INK, ONAIR, LCDG = '#141513', '#e8462b', '#70ee86'
TRAIN = 'Training is required before using the studio equipment. Sign up on Instagram or the Radio App.'
BAR = "'Barlow Semi Condensed', 'Arial Narrow', Arial, sans-serif"
CASEY = "'Casey Neistat', 'Barlow Semi Condensed', Arial, sans-serif"
VT = "'VT323', 'Courier New', monospace"

FORMATS = {   # w, h, scale, side, top, bottom
    'post':  (1080, 1350, 1.00, 88, 80, 72),
    'story': (1080, 1920, 1.15, 88, 270, 350),
    'print': (816, 1056, 0.74, 60, 56, 50),
}
LOOKS = ('sound', 'radio', 'studio')
COLORWAYS = ('dark', 'white', 'mono')
LAYOUTS = ('stack', 'centered', 'bottom', 'corners')
EFFECT_PRESETS = {'rough': {'blur': 0.3, 'compress': 0.55, 'noise': 0.4}, 'photocopy': {'blur': 0.2, 'compress': 0.8, 'noise': 0.7},
                  'screenshot': {'blur': 0.15, 'compress': 0.35, 'noise': 0.1}}
BLOCKS = ('none', 'info', 'list', 'steps', 'roles')
TEXTURES = ('auto', 'leather', 'leather-green', 'oak-dark', 'oak-light', 'metal-night', 'metal-day', 'ceramic', 'paper')
TINTS = ('none', 'green', 'dark-green', 'black', 'neon', 'mono')
TEXTURE_FILES = {'leather': 'leather-black.jpg', 'leather-green': 'leather-green.jpg', 'oak-dark': 'oak-dark.jpg',
                 'oak-light': 'oak-light.jpg', 'metal-night': 'metal-night.png', 'metal-day': 'metal-day.png', 'ceramic': 'cface.jpg'}
LIGHT_TEXTURES = ('oak-light', 'metal-day', 'ceramic', 'paper')

DEFAULTS = {
    'name': None, 'look': 'sound', 'format': 'post', 'colorway': 'dark', 'layout': 'stack',
    'kicker': '', 'title': 'Title', 'subtitle': '', 'body': '',
    'block': {'type': 'none', 'items': []},
    'cta': None,                    # {"text": "Join us on Belong", "sub": "belong.babson.edu/bcr"}
    'background': {'type': 'texture', 'name': 'auto'},
    'image': None,                  # {"path": "...", "tint": "green", "strength": 0.8}: a framed photo card
    'training_line': False,         # true for studio nights and public physical events (required there)
    'beaver': True,                 # Radio and Studio only
    'eq': True,                     # Radio only: LED level meter along the bottom of the panel
    'lcd': None,                    # Studio only: {"big", "big_live", "top_left", "top_right", "bottom_left", "bottom_right", "side_label", "side_value"}
    'corners': None,                # layout 'corners' only: {date, time, bottom_left, bottom_right, color}; title/subtitle are the big title and the small tagline
    'effects': None,                # {"blur":0-1, "compress":0-1, "noise":0-1} or a preset name: rough, photocopy, screenshot
    'tilt': True,                   # slight rotation on cards, bands and stickers
    'qr_url': None,                 # print only; default babsonradio.com for Radio/Studio, belong.babson.edu/bcr for Sound
    'qr_label': None,               # print only; default "Scan to listen" / "Scan to join"
}

# ---------------------------------------------------------------- helpers
def esc(t):
    return html.escape(str(t), quote=True).replace('\n', '<br>')

def uri(path):
    return 'file://' + os.path.abspath(path)

def merge(spec):
    s = json.loads(json.dumps(DEFAULTS))
    for k, v in spec.items():
        if isinstance(v, dict) and isinstance(s.get(k), dict):
            s[k].update(v)
        else:
            s[k] = v
    return s

def validate(s, warn):
    for key, allowed in (('look', LOOKS), ('format', FORMATS), ('colorway', COLORWAYS), ('layout', LAYOUTS)):
        if s[key] not in allowed:
            raise SystemExit(f'{key} must be one of {list(allowed)}, got {s[key]!r}')
    if s['block']['type'] not in BLOCKS:
        raise SystemExit(f'block.type must be one of {list(BLOCKS)}')
    bg = s['background']
    if bg.get('type') == 'texture' and bg.get('name', 'auto') not in TEXTURES:
        raise SystemExit(f'background.name must be one of {list(TEXTURES)}')
    for img in (bg if bg.get('type') == 'image' else None, s['image']):
        if img:
            if not os.path.exists(img.get('path', '')):
                raise SystemExit(f'image not found: {img.get("path")}')
            if img.get('tint', 'none') not in TINTS:
                raise SystemExit(f'tint must be one of {list(TINTS)}')
    fx = s['effects']
    if isinstance(fx, str):
        if fx not in EFFECT_PRESETS:
            raise SystemExit(f'effects preset must be one of {list(EFFECT_PRESETS)}')
        s['effects'] = dict(EFFECT_PRESETS[fx])
    elif fx:
        s['effects'] = {k: max(0.0, min(1.0, float(fx.get(k, 0)))) for k in ('blur', 'compress', 'noise')}
    if s['layout'] == 'corners' and s['background'].get('type') != 'image':
        warn.append("layout 'corners' is made for a photo background (background.type 'image'); on a texture it will look plain.")
    if s['look'] == 'sound' and s['beaver']:
        s['beaver'] = False  # the beaver is Radio-only; silently off for Sound
    if len(s['title'].replace('\n', ' ').split()) > 5:
        warn.append('Title is more than 5 words. The hook should read in under 2 seconds: aim for 4 words or fewer.')
    if len(s['body']) > 160:
        warn.append('Body text is long for a poster (over 160 characters). Cut it, or move detail to the caption.')
    if s['format'] != 'print' and s['qr_url']:
        warn.append('QR codes never go on Instagram posts or stories; ignored qr_url.')
    if s['lcd'] and s['look'] != 'studio':
        warn.append('lcd is a Studio-look element; ignored.')

# ---------------------------------------------------------------- image tinting (PIL)
def tint_image(path, tint, strength, mono, out_dir, w, h):
    from PIL import Image, ImageOps, ImageEnhance
    im = Image.open(path).convert('RGB')
    im = ImageOps.fit(im, (w, h), Image.LANCZOS)
    if mono and tint not in ('mono', 'black'):
        tint = 'mono'
    g = ImageOps.grayscale(im)
    def duo(dark, light):
        return ImageOps.colorize(g, dark, light)
    if tint == 'green':
        t = duo('#08140b', NEON)
    elif tint == 'dark-green':
        t = duo('#050b06', '#3f8a55')
    elif tint == 'neon':
        t = duo('#000000', LTGREEN)
    elif tint == 'black':
        t = ImageEnhance.Brightness(ImageEnhance.Color(im).enhance(0.4)).enhance(0.38)
    elif tint == 'mono':
        t = ImageEnhance.Contrast(g).enhance(1.15).convert('RGB')
    else:
        t = im
    out = Image.blend(im, t, max(0.0, min(1.0, strength))) if tint != 'none' else im
    if mono:
        out = ImageOps.grayscale(out).convert('RGB')
    key = hashlib.md5(f'{path}{tint}{strength}{mono}{w}{h}'.encode()).hexdigest()[:10]
    p = os.path.join(out_dir, f'img-{key}.jpg')
    out.save(p, quality=90)
    return p

def make_qr(url, out_dir, mono):
    import qrcode
    q = qrcode.QRCode(border=2, box_size=20, error_correction=qrcode.constants.ERROR_CORRECT_M)
    q.add_data(url); q.make()
    p = os.path.join(out_dir, 'qr-' + hashlib.md5(url.encode()).hexdigest()[:8] + '.png')
    q.make_image(fill_color='#000000' if mono else INK, back_color='#ffffff').convert('RGB').save(p)
    return p

# ---------------------------------------------------------------- theme
def theme(look, cw):
    """Colors for one look in one colorway."""
    dark = cw == 'dark'
    mono = cw == 'mono'
    T = dict(mono=mono, dark=dark)
    if dark:
        T.update(ink=IVORY, muted=MUTED, card=IVORY, cardink=INK, border=None, label=DKGREEN, shadow=NEON,
                 band=NEON, bandink=INK, bandshadow='#000000', kicker=NEON, logo='sound-logo.png', beaver='beaver-sticker.png')
        if look == 'studio':
            T.update(ink='#e3e7ec', muted='#a7aeb8', kicker=LCDG)
    elif mono:
        T.update(ink='#000000', muted='#333333', card='#ffffff', cardink='#000000', border='#000000', label='#000000', shadow='#000000',
                 band='#000000', bandink='#ffffff', bandshadow='#777777', kicker='#000000', logo='sound-logo-mono.png', beaver='beaver-sticker-mono.png')
    else:
        T.update(ink=INK, muted='#55534c', card='#ffffff', cardink=INK, border=INK, label=DKGREEN, shadow=NEON,
                 band=NEON, bandink=INK, bandshadow=INK, kicker=DKGREEN, logo='sound-logo.png', beaver='beaver-sticker.png')
    return T

# ---------------------------------------------------------------- building blocks
def r(v, s):
    return round(v * s)

def title_html(sp, s, T, maxpx):
    text = sp['title']
    lines = [esc(l) for l in text.split('\n')]
    if sp['look'] == 'sound':
        size = maxpx
        o = max(3, round(size * 0.03))
        outl = ','.join(f'{round(o*math.cos(a*math.pi/8))}px {round(o*math.sin(a*math.pi/8))}px 0 #000000' for a in range(16))
        sty = (f"font-family:{CASEY};font-weight:400;line-height:0.95;text-transform:lowercase;color:#ffffff;"
               f"text-shadow:{outl},{{D}}px {{D}}px 0 {T['shadow']};")
        return (f'<h1 class="fit" data-max="{maxpx}" data-casey="1" data-shadow="{T["shadow"]}" style="{sty.replace("{D}", str(round(size*0.055)))}'
                f'font-size:{size}px;white-space:nowrap;margin:0;padding-top:{r(10, s)}px">{"<br>".join(lines)}</h1>')
    ink = T['ink']
    if sp['look'] == 'radio' and sp['colorway'] == 'dark':
        ink = IVORY
    return (f'<h1 class="fit" data-max="{maxpx}" style="font-family:{BAR};font-weight:700;line-height:1.0;color:{ink};'
            f'font-size:{maxpx}px;white-space:nowrap;margin:0">{"<br>".join(lines)}</h1>')

def with_beaver(inner, sp, s, T, A):
    if not (sp['beaver'] and sp['look'] in ('radio', 'studio')):
        return inner
    rot = -12 if sp['tilt'] else 0
    return (f'<div style="position:relative;padding-left:{r(96, s)}px">'
            f'<img src="{A(T["beaver"])}" alt="" style="position:absolute;left:{-r(18, s)}px;top:{-r(14, s)}px;width:{r(124, s)}px;'
            f'height:{r(148, s)}px;object-fit:contain;transform:rotate({rot}deg);z-index:2">{inner}</div>')

def kicker_html(sp, s, T):
    if not sp['kicker']:
        return ''
    return (f'<p style="font-size:{r(32, s)}px;font-weight:700;letter-spacing:{r(3, s)}px;text-transform:uppercase;'
            f'color:{T["kicker"]}">{esc(sp["kicker"])}</p>')

def sub_html(sp, s, T):
    out = ''
    if sp['subtitle']:
        out += f'<p style="font-size:{r(46, s)}px;font-weight:600;line-height:1.15">{esc(sp["subtitle"])}</p>'
    if sp['body']:
        out += f'<p style="font-size:{r(34, s)}px;font-weight:400;line-height:1.35;color:{T["muted"] if T["dark"] else T["ink"]}">{esc(sp["body"])}</p>'
    return out

def boxstyle(s, T, look, tilt_deg=0):
    border = f'border:{max(3, r(4, s))}px solid {T["border"]};' if T['border'] else ''
    if look == 'studio' and T['dark']:
        return (f'background:linear-gradient(#4a4e55,#3a3d43);color:#e3e7ec;border-radius:{r(12, s)}px;'
                f'box-shadow:{r(6, s)}px {r(8, s)}px {r(14, s)}px rgba(0,0,0,0.45), inset 0 {max(1, r(2, s))}px 0 rgba(255,255,255,0.12);')
    if look == 'studio' and not T['mono']:
        return (f'background:linear-gradient(#eef0f2,#cfd3d8);color:{INK};border-radius:{r(12, s)}px;border:{max(1, r(2, s))}px solid #a6abb2;'
                f'box-shadow:{r(6, s)}px {r(8, s)}px {r(12, s)}px rgba(0,0,0,0.22), inset 0 {max(1, r(2, s))}px 0 #ffffff;')
    if look == 'studio':
        return f'background:#ffffff;color:#000000;border:{max(3, r(4, s))}px solid #000000;border-radius:{r(12, s)}px;'
    if look == 'radio' and T['dark']:
        return (f'background:{IVORY};color:{INK};border-radius:{r(10, s)}px;box-shadow:0 {r(8, s)}px {r(16, s)}px rgba(0,0,0,0.5);'
                f'transform:rotate({tilt_deg}deg);')
    if look == 'radio':
        return f'background:#ffffff;color:{T["cardink"]};{border}border-radius:{r(10, s)}px;transform:rotate({tilt_deg}deg);'
    return (f'background:{T["card"]};color:{T["cardink"]};{border}box-shadow:{r(12, s)}px {r(12, s)}px 0 {T["shadow"]};'
            f'transform:rotate({tilt_deg}deg);')

def label_color(sp, T):
    if sp['look'] == 'studio' and T['dark']:
        return LCDG
    return T['label']

def block_html(sp, s, T):
    b = sp['block']; items = b.get('items') or []; typ = b['type']; look = sp['look']
    tl = sp['tilt'] and look == 'sound'
    rots = [-1.5, 1.2, 1, -1.2, 0.8, -0.8]
    if typ == 'none' or not items:
        return ''
    if typ == 'info':     # [{"label":"When","value":"[Thu, Month 00]"}, ...] (2-4 items; the longest value gets a full row)
        rows, row = [], []
        for it in items:
            wide = len(str(it.get('value', ''))) > 18
            if wide:
                if row: rows.append(row); row = []
                rows.append([it])
            else:
                row.append(it)
                if len(row) == 2: rows.append(row); row = []
        if row: rows.append(row)
        out = ''
        for rw in rows:
            cells = ''.join(
                f'<div style="flex:1;{boxstyle(s, T, look)}padding:{r(18, s)}px {r(24, s)}px;display:flex;flex-direction:column;gap:{r(4, s)}px">'
                f'<p style="font-size:{r(26, s)}px;font-weight:700;letter-spacing:{r(2, s)}px;text-transform:uppercase;color:{label_color(sp, T) if not (look == "studio" and not T["dark"]) else DKGREEN if not T["mono"] else "#000000"}">{esc(it.get("label", ""))}</p>'
                f'<p style="font-size:{r(42, s)}px;font-weight:700;line-height:1.1">{esc(it.get("value", ""))}</p></div>' for it in rw)
            out += f'<div style="display:flex;gap:{r(22, s)}px">{cells}</div>'
        return f'<div style="display:flex;flex-direction:column;gap:{r(22, s)}px">{out}</div>'
    if typ == 'list':     # ["Stream live music", ...] (2-6 short items)
        cells = ''.join(f'<div style="{boxstyle(s, T, look, rots[i % 6] if tl else 0)}padding:{r(24, s)}px">'
                        f'<p style="font-size:{r(42, s)}px;font-weight:700;line-height:1.1">{esc(t)}</p></div>' for i, t in enumerate(items))
        return f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:{r(30, s)}px">{cells}</div>'
    if typ == 'steps':    # [{"title":"Get trained","text":"..."}, ...] (2-4); the last step is the live one in Studio
        cols = ''
        n = len(items)
        for i, it in enumerate(items):
            live = (i == n - 1) and look == 'studio'
            if live and not T['mono']:
                key = (f'background:linear-gradient(#f66242,#d4381f);color:#2b0c05;border-radius:{r(12, s)}px;'
                       f'box-shadow:0 0 {r(18, s)}px rgba(232,70,43,0.45), {r(6, s)}px {r(8, s)}px {r(14, s)}px rgba(0,0,0,0.35);')
            elif live:
                key = f'background:#000000;color:#ffffff;border-radius:{r(12, s)}px;'
            else:
                key = boxstyle(s, T, look, 0)
            num_c = T['ink'] if not (look == 'studio' and T['dark']) else '#e3e7ec'
            txt = f'<p style="font-size:{r(30, s)}px;line-height:1.25;color:{T["muted"] if T["dark"] else T["ink"]}">{esc(it.get("text", ""))}</p>' if it.get('text') else ''
            cols += (f'<div style="flex:1;display:flex;flex-direction:column;gap:{r(12, s)}px">'
                     f'<p style="font-size:{r(28, s)}px;font-weight:700;color:{num_c}">{i + 1:02d}</p>'
                     f'<div style="{key}padding:{r(16, s)}px {r(10, s)}px;display:flex;justify-content:center;text-align:center">'
                     f'<p style="font-size:{r(36, s)}px;font-weight:700;line-height:1.1">{esc(it.get("title", ""))}</p></div>{txt}</div>')
        return f'<div style="display:flex;gap:{r(26, s)}px">{cols}</div>'
    if typ == 'roles':    # [{"name":"[Role 1]","text":"[What they do]"}, ...] (2-4)
        sep = '#cfc9b8' if T['dark'] else '#999999'
        rows = ''.join(
            f'<div style="display:flex;gap:{r(18, s)}px;align-items:baseline;padding:{r(12, s)}px 0;'
            f'{"border-top:%dpx solid %s;" % (max(1, r(2, s)), sep) if i else ""}">'
            f'<p style="font-size:{r(44, s)}px;font-weight:700;line-height:1.1;flex:none">{esc(it.get("name", ""))}</p>'
            f'<p style="font-size:{r(32, s)}px;line-height:1.2">{esc(it.get("text", ""))}</p></div>' for i, it in enumerate(items))
        return f'<div style="{boxstyle(s, T, look, -1 if tl else 0)}padding:{r(28, s)}px {r(32, s)}px">{rows}</div>'
    return ''

def cta_html(sp, s, T):
    c = sp['cta']
    if not c or not c.get('text'):
        return ''
    rot = -1 if sp['tilt'] else 0
    band, bink = T['band'], T['bandink']
    if sp['look'] == 'studio' and not T['mono']:
        band, bink = (LCDG if T['dark'] else NEON), INK
    sub = f'<p style="font-size:{r(30, s)}px;font-weight:600;color:{bink}">{esc(c["sub"])}</p>' if c.get('sub') else ''
    radius = f'border-radius:{r(12, s)}px;' if sp['look'] != 'sound' else ''
    return (f'<div style="background:{band};{radius}padding:{r(22, s)}px {r(30, s)}px;display:flex;flex-direction:column;gap:{r(4, s)}px;'
            f'box-shadow:{r(10, s)}px {r(10, s)}px 0 {T["bandshadow"]};transform:rotate({rot}deg)">'
            f'<p style="font-size:{r(50, s)}px;font-weight:700;line-height:1.05;text-transform:uppercase;color:{bink}">{esc(c["text"])}</p>{sub}</div>')

def photo_html(sp, s, T, imgpath, A):
    if not imgpath:
        return ''
    rot = 2 if sp['tilt'] else 0
    frame = '#ffffff' if not T['mono'] else '#ffffff'
    border = f'border:{max(2, r(3, s))}px solid #000000;' if not T['dark'] else ''
    tape = (f'<div style="position:absolute;left:50%;top:{-r(18, s)}px;width:{r(140, s)}px;height:{r(36, s)}px;margin-left:-{r(70, s)}px;'
            f'background:rgba(247,244,237,0.6);transform:rotate(-3deg)"></div>') if sp['look'] == 'sound' and T['dark'] else ''
    return (f'<div style="position:relative;align-self:center;background:{frame};{border}padding:{r(14, s)}px;transform:rotate({rot}deg);'
            f'box-shadow:{r(10, s)}px {r(10, s)}px 0 {T["shadow"] if sp["look"] == "sound" else "rgba(0,0,0,0.35)"}">{tape}'
            f'<img src="{uri(imgpath)}" alt="" style="display:block;width:{r(620, s)}px;height:{r(400, s)}px;object-fit:cover"></div>')

def training_html(sp, s, T):
    if not sp['training_line']:
        return ''
    return f'<p style="font-size:{r(30, s)}px;line-height:1.3;color:{T["muted"] if T["dark"] else T["ink"]}">{TRAIN}</p>'

def eq_html(s, T, width):
    """Radio LED level meter: green lamps behind dark glass (one along the bottom of the panel)."""
    n = 24
    import random
    rnd = random.Random(7)
    levels = [max(2, min(9, int(5 + 3.5 * math.sin(i * 0.7) + rnd.randint(-1, 2)))) for i in range(n)]
    on = LCDG if not T['mono'] else '#ffffff'
    off = '#16261a' if not T['mono'] else '#3a3a3a'
    cols = ''
    for lv in levels:
        cells = ''.join(f'<div style="height:{r(7, s)}px;border-radius:{max(1, r(2, s))}px;background:{(ONAIR if (i == 8 and not T["mono"]) else on) if i < lv else off};'
                        f'{"box-shadow:0 0 %dpx %s;" % (r(6, s), on) if i < lv and not T["mono"] else ""}"></div>' for i in range(9))
        cols += f'<div style="flex:1;display:flex;flex-direction:column-reverse;gap:{max(1, r(3, s))}px">{cells}</div>'
    return (f'<div style="background:#050a06;border-radius:{r(10, s)}px;padding:{r(12, s)}px {r(14, s)}px;display:flex;gap:{r(5, s)}px;'
            f'box-shadow:inset 0 {r(3, s)}px {r(8, s)}px rgba(0,0,0,0.8)">{cols}</div>')

def lcd_html(sp, s, T):
    L = {'big': 'On air', 'big_live': True, 'top_left': 'Studio booth', 'top_right': '[Tue Nov 17]  [7:00 PM]',
         'bottom_left': '[Your show]', 'bottom_right': 'with [you]', 'side_label': 'Time remaining', 'side_value': '[50:00]'}
    L.update(sp['lcd'] or {})
    mono = T['mono']
    txt = '#ffffff' if mono else LCDG
    big = '#ffffff' if mono else (ONAIR if L['big_live'] else LCDG)
    g = '' if mono else f'text-shadow:0 0 {r(10, s)}px rgba(112,238,134,0.45);'
    og = '' if mono else (f'text-shadow:0 0 {r(14, s)}px rgba(232,70,43,0.55);' if L['big_live'] else g)
    bezel = 'transparent' if mono else ('#3a3d42' if T['dark'] else '#b9bdc3')
    side = (f'<div style="display:flex;flex-direction:column;align-items:flex-end"><p style="font-size:{r(32, s)}px;line-height:1;opacity:0.75;{g}">{esc(L["side_label"])}</p>'
            f'<p style="font-size:{r(100, s)}px;line-height:0.85;{g}">{esc(L["side_value"])}</p></div>') if L['side_value'] else ''
    matrix = ('' if mono else f'background-image:repeating-linear-gradient(0deg, rgba(0,0,0,0.25) 0 1px, transparent 1px {r(4, s)}px),'
              f'repeating-linear-gradient(90deg, rgba(0,0,0,0.25) 0 1px, transparent 1px {r(4, s)}px), linear-gradient(#07100b,#0c1911);')
    sheen = '' if mono else (f'<div style="position:absolute;left:0;top:0;right:0;height:45%;border-radius:{r(18, s)}px {r(18, s)}px 0 0;'
                             f'background:linear-gradient(rgba(255,255,255,0.07),rgba(255,255,255,0))"></div>')
    return (f'<div style="position:relative;background:{"#000000" if mono else "#07100b"};{matrix}border-radius:{r(18, s)}px;padding:{r(24, s)}px {r(32, s)}px;'
            f'display:flex;flex-direction:column;gap:{r(16, s)}px;font-family:{VT};color:{txt};'
            f'box-shadow:0 0 0 {r(10, s)}px {bezel}{"" if mono else ", %dpx %dpx %dpx rgba(0,0,0,0.45), inset 0 0 %dpx rgba(0,0,0,0.9)" % (r(12, s), r(16, s), r(28, s), r(18, s))}">'
            f'<div style="display:flex;justify-content:space-between"><p style="font-size:{r(36, s)}px;line-height:1;opacity:0.75;{g}">{esc(L["top_left"])}</p>'
            f'<p style="font-size:{r(36, s)}px;line-height:1;{g}">{esc(L["top_right"])}</p></div>'
            f'<div style="display:flex;justify-content:space-between;align-items:flex-end"><p style="font-size:{r(160, s)}px;line-height:0.8;color:{big};{og}">{esc(L["big"])}</p>{side}</div>'
            f'<div style="display:flex;justify-content:space-between;border-top:{max(1, r(2, s))}px solid {txt}55;padding-top:{r(12, s)}px">'
            f'<p style="font-size:{r(44, s)}px;line-height:1;{g}">{esc(L["bottom_left"])}</p><p style="font-size:{r(44, s)}px;line-height:1;{g}">{esc(L["bottom_right"])}</p></div>'
            f'{sheen}'
            f'</div>')

def corners_html(sp, s, T):
    """Tinted-photo poster: big title top left, date and time top right, small tagline under the title,
    small lines bottom left and bottom right. Barlow caps in the accent color (brand neon on dark)."""
    C = sp['corners'] or {}
    col = C.get('color') or ('#ffffff' if T['mono'] else (NEON if T['dark'] else DKGREEN))
    big = lambda t, px: (f'<p style="font-size:{r(px, s)}px;font-weight:700;line-height:0.9;letter-spacing:-0.02em;text-transform:uppercase;color:{col}">{esc(t)}</p>')
    small = lambda t, al, px=38: (f'<p style="font-size:{max(30, r(px, s))}px;font-weight:500;line-height:1.1;text-transform:uppercase;color:{col};text-align:{al}">{esc(t)}</p>')
    maxpx = r(270 if sp['format'] != 'story' else 250, s)
    title = (f'<h1 class="fit" data-max="{maxpx}" data-maxw="0.5" style="font-family:{BAR};font-weight:700;line-height:0.8;letter-spacing:-0.02em;'
             f'text-transform:uppercase;color:{col};font-size:{maxpx}px;white-space:nowrap;margin:0">{"<br>".join(esc(l) for l in sp["title"].split(chr(10)))}</h1>')
    tag = small(sp['subtitle'], 'left', 32) if sp['subtitle'] else ''
    right = ''.join(big(C[k], 104) for k in ('date', 'time') if C.get(k))
    top = (f'<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:{r(30, s)}px;width:100%">'
           f'<div style="display:flex;flex-direction:column;gap:{r(26, s)}px">{title}{tag}</div>'
           f'<div style="display:flex;flex-direction:column;gap:{r(34, s)}px;text-align:right;align-items:flex-end;padding-top:{r(8, s)}px">{right}</div></div>')
    bot = (f'<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:{r(30, s)}px;width:100%">'
           f'<div>{small(C.get("bottom_left", ""), "left")}</div><div>{small(C.get("bottom_right", ""), "right")}</div></div>')
    return f'{top}<div style="flex:1;min-height:{r(10, s)}px"></div>{bot}'

def footer_html(sp, s, T, A, qrpath):
    fmt, look = sp['format'], sp['look']
    radio = look in ('radio', 'studio')
    ink = T['ink'] if not (look == 'radio' and T['dark']) else IVORY
    muted = T['muted']
    if fmt == 'print':
        label = sp['qr_label'] or ('Scan to listen' if radio else 'Scan to join')
        rot = -6 if sp['tilt'] else 0
        sh = 'rgba(0,0,0,0.6)' if T['dark'] else ('#000000' if T['mono'] else (ONAIR if look == 'studio' else NEON))
        border = f'border:{max(2, r(3, s))}px solid {"#ffffff" if T["dark"] else "#000000"};'
        left = (f'<div style="display:flex;align-items:center;gap:{r(22, s)}px">'
                f'<div style="background:#ffffff;padding:{r(12, s)}px;{border}box-shadow:{r(8, s)}px {r(8, s)}px 0 {sh};transform:rotate({rot}deg)">'
                f'<img src="{uri(qrpath)}" alt="" style="width:{r(150, s)}px;height:{r(150, s)}px;display:block"></div>'
                f'<p style="font-size:{r(34, s)}px;font-weight:700;line-height:1.25;color:{ink}">{esc(label)}<br>'
                f'<span style="font-weight:400;font-size:{r(28, s)}px;color:{muted}">visit belong.babson.edu/bcr<br>for more</span></p></div>')
    else:
        left = (f'<div style="display:flex;flex-direction:column;gap:{r(4, s)}px"><p style="font-size:{r(44, s)}px;font-weight:700;color:{ink}">Link in bio</p>'
                f'<p style="font-size:{r(30, s)}px;color:{muted}">learn more at belong.babson.edu/bcr</p></div>')
    ls = min(s, 1.0)
    logo = f'<img src="{A(T["logo"])}" alt="Babson Sound logo" style="width:{round((210 if radio else 280) * ls)}px;height:{round((114 if radio else 152) * ls)}px;object-fit:contain">'
    if radio:
        logo = (f'<div style="display:flex;align-items:center;gap:{r(14, s)}px">{logo}'
                f'<p style="font-size:{r(38, s)}px;font-weight:700;line-height:0.95;color:{ink}">Babson<br>Radio</p></div>')
    return f'<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:{r(24, s)}px">{left}{logo}</div>'

# ---------------------------------------------------------------- page
FIT_JS = """
(() => {
  const warn = [];
  const content = document.querySelector('#content'), stack = document.querySelector('#stack');
  const cs = getComputedStyle(content);
  const inner = content.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const el = document.querySelector('.fit');
  let size = el ? +el.dataset.max : 0;
  const setSize = v => { el.style.fontSize = v + 'px';
    if (el.dataset.casey) { const o = Math.max(3, Math.round(v*0.03)), d = Math.round(v*0.055); let sh = [];
      for (let a = 0; a < 16; a++) sh.push(Math.round(o*Math.cos(a*Math.PI/8)) + 'px ' + Math.round(o*Math.sin(a*Math.PI/8)) + 'px 0 #000');
      sh.push(d + 'px ' + d + 'px 0 ' + el.dataset.shadow); el.style.textShadow = sh.join(','); el.style.paddingRight = d + 'px'; } };
  if (el) {
    const wrap = el.parentElement;
    const pad = wrap.classList.contains('hb') ? 0 : parseFloat(getComputedStyle(wrap).paddingLeft);
    const avail = (inner - pad) * (el.dataset.casey ? 0.94 : 0.99) * (el.dataset.maxw ? +el.dataset.maxw : 1);
    setSize(size);
    // measure the natural width of the title, independent of its box
    const natural = () => { el.style.width = 'max-content'; const w = el.getBoundingClientRect().width; el.style.width = ''; return w; };
    while (natural() > avail + 1 && size > 24) { size -= 2; setSize(size); }
    // then shrink a little more (to 55% of the cap) if the whole piece is too tall
    const floor = Math.round(+el.dataset.max * 0.55);
    while (stack.scrollHeight > stack.clientHeight + 1 && size > floor) { size -= 2; setSize(size); }
    el.dataset.final = size;
  }
  if (stack.scrollHeight > stack.clientHeight + 1)
    warn.push('Content is ' + (stack.scrollHeight - stack.clientHeight) + ' px too tall for the frame. Cut text, use fewer block items, or drop the subtitle or body.');
  return {warn, title_px: size};
})()
"""

def build_html(sp, workdir):
    w, h, s, side, top, bot = FORMATS[sp['format']]
    look, cw = sp['look'], sp['colorway']
    T = theme(look, cw)
    A = lambda f: uri(os.path.join(AS, f))
    fonts = ''.join(f"@font-face{{font-family:'Barlow Semi Condensed';font-weight:{x};src:url({A('fonts/barlow-semi-condensed-latin-%d-normal.woff2' % x)})}}" for x in (400, 500, 600, 700))
    fonts += f"@font-face{{font-family:'VT323';src:url({A('fonts/vt323-latin-400-normal.woff2')})}}@font-face{{font-family:'Casey Neistat';src:url({A('fonts/casey-neistat.ttf')})}}"

    # background
    bg = sp['background']; layers = ''; base = BLACK if T['dark'] else '#ffffff'
    if bg.get('type') == 'image':
        p = tint_image(bg['path'], bg.get('tint', 'black'), float(bg.get('strength', 0.85)), T['mono'], workdir, w * 2, h * 2)
        layers = f'<img src="{uri(p)}" alt="" style="position:absolute;left:0;top:0;width:{w}px;height:{h}px;object-fit:cover">'
        light_bg = bg.get('tint', 'black') in ('none',) and False
        if bg.get('scrim', True) and T['dark']:
            layers += (f'<div style="position:absolute;left:0;top:0;width:{w}px;height:{h}px;'
                       f'background:linear-gradient(rgba(0,0,0,0.35),rgba(0,0,0,0.05) 40%,rgba(0,0,0,0.55))"></div>')
        if not T['dark']:
            # white/mono colorways put the photo behind a paper wash so dark text stays readable
            layers += f'<div style="position:absolute;left:0;top:0;width:{w}px;height:{h}px;background:rgba(255,255,255,0.78)"></div>'
    else:
        name = bg.get('name', 'auto')
        if name == 'auto':
            name = {'sound': 'leather', 'radio': 'oak-dark', 'studio': 'metal-night'}[look] if T['dark'] else 'paper'
            if look == 'studio' and cw == 'white':
                name = 'paper'
        if name != 'paper':
            f = TEXTURE_FILES[name]
            src = A(f)
            if T['mono']:
                src = uri(tint_image(os.path.join(AS, f), 'mono', 1.0, True, workdir, w, h))
            layers = f'<img src="{src}" alt="" style="position:absolute;left:0;top:0;width:{w}px;height:{h}px;object-fit:cover{";image-rendering:pixelated" if name.startswith("metal") else ""}">'
            if name == 'leather' and look == 'sound':
                layers += f'<div style="position:absolute;left:0;top:0;width:{w}px;height:{h}px;background:rgba(8,8,8,0.62)"></div>'
            if name in LIGHT_TEXTURES and T['dark']:
                T['ink'], T['muted'] = INK, '#3d3b35'   # dark text on a light texture
                if look == 'studio':
                    T['kicker'] = DKGREEN
        base = '#ffffff' if name == 'paper' else base

    # content
    maxpx = {'sound': 250, 'radio': 150, 'studio': 124}[look]
    if sp['format'] == 'story':
        maxpx = round(maxpx * 1.15)
    elif sp['format'] == 'print':
        maxpx = round(maxpx * 0.74)
    title = title_html(sp, s, T, maxpx)
    head = kicker_html(sp, s, T) + with_beaver(title, sp, s, T, A) + sub_html(sp, s, T)
    photo_path = None
    if sp['image']:
        photo_path = tint_image(sp['image']['path'], sp['image'].get('tint', 'none'), float(sp['image'].get('strength', 0.8)), T['mono'], workdir, 1240, 800)
    mid_parts = [photo_html(sp, s, T, photo_path, A), block_html(sp, s, T), cta_html(sp, s, T), training_html(sp, s, T)]
    mid = ''.join(p for p in mid_parts if p)
    qrpath = None
    if sp['format'] == 'print':
        url = sp['qr_url'] or ('https://babsonradio.com' if look in ('radio', 'studio') else 'https://belong.babson.edu/bcr')
        qrpath = make_qr(url, workdir, T['mono'])
    foot = footer_html(sp, s, T, A, qrpath)
    gap = r(26, s)
    headbox = f'<div class="hb" style="width:100%;display:flex;flex-direction:column;gap:{r(20, s)}px;align-items:{"center" if sp["layout"] == "centered" else "stretch"}">{head}</div>'
    midbox = f'<div style="width:100%;display:flex;flex-direction:column;gap:{r(30, s)}px">{mid}</div>' if mid else ''
    lcd = lcd_html(sp, s, T) if look == 'studio' and sp['lcd'] is not False else ''
    align = 'center' if sp['layout'] == 'centered' else 'stretch'
    talign = 'center' if sp['layout'] == 'centered' else 'left'
    if sp['layout'] == 'corners':
        stackhtml = corners_html(sp, s, T)
    elif sp['layout'] == 'bottom':
        stackhtml = f'{lcd}<div style="flex:1"></div>{headbox}{midbox}'
    elif sp['layout'] == 'centered':
        stackhtml = f'{lcd}<div style="flex:1"></div>{headbox}{midbox}<div style="flex:1"></div>'
    else:
        stackhtml = f'{lcd}{headbox}<div style="flex:1;min-height:{r(10, s)}px"></div>{midbox}<div style="flex:1;min-height:{r(10, s)}px"></div>'
    inner = (f'<div id="content" style="position:absolute;left:0;top:0;width:{w}px;height:{h}px;box-sizing:border-box;padding:{top}px {side}px {bot}px;'
             f'display:flex;flex-direction:column;gap:{gap}px;text-align:{talign}">'
             f'<div id="stack" style="flex:1;display:flex;flex-direction:column;gap:{gap}px;align-items:{align};min-height:0;overflow:hidden;padding:0 {r(14, s)}px {r(16, s)}px 0;margin-right:-{r(14, s)}px">{stackhtml}</div>'
             f'{foot}</div>')
    # Radio: content sits on an inset panel over the wood, with the EQ along the bottom
    if look == 'radio':
        pad = r(36, s)
        if T['dark']:
            panel_bg = f'<img src="{A("leather-black.jpg")}" alt="" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;border-radius:{r(28, s)}px">'
            panel_style = f'box-shadow:0 {r(18, s)}px {r(36, s)}px rgba(20,10,0,0.7), inset 0 0 0 {max(2, r(3, s))}px rgba(255,255,255,0.06);'
            if bg.get('type') == 'image':
                panel_bg = f'<div style="position:absolute;left:0;top:0;width:100%;height:100%;border-radius:{r(28, s)}px;background:rgba(10,10,9,0.72)"></div>'
        else:
            panel_bg = ''
            panel_style = f'border:{max(3, r(5, s))}px solid {"#000000" if T["mono"] else DKGREEN};'
        eq = eq_html(s, T, w) if sp['eq'] else ''
        inner = (f'<div style="position:absolute;left:{pad}px;top:{pad + (top - 80 if sp["format"] == "story" else 0)}px;right:{pad}px;'
                 f'bottom:{pad + (bot - 72 if sp["format"] == "story" else 0)}px;border-radius:{r(28, s)}px;{panel_style}overflow:hidden">{panel_bg}'
                 f'<div id="content" style="position:absolute;left:0;top:0;right:0;bottom:0;box-sizing:border-box;padding:{r(56, s)}px {side - pad}px {r(40, s)}px;'
                 f'display:flex;flex-direction:column;gap:{gap}px;text-align:{talign}">'
                 f'<div id="stack" style="flex:1;display:flex;flex-direction:column;gap:{gap}px;align-items:{align};min-height:0;overflow:hidden;padding:0 {r(14, s)}px {r(16, s)}px 0;margin-right:-{r(14, s)}px">{stackhtml}</div>'
                 f'{eq}{foot}</div></div>')
    body = (f'<div id="poster" style="width:{w}px;height:{h}px;position:relative;overflow:hidden;background:{base};font-family:{BAR};color:{T["ink"]}">'
            f'{layers}{inner}</div>')
    return w, h, (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><style>{fonts} body{{margin:0}} p,h1{{margin:0}}</style></head>'
                  f'<body>{body}</body></html>')

def apply_effects(png, fx, seed=1):
    """Make a rendered PNG look less refined: blur, then lossy-compression artifacts, then sensor noise.
    Each value is 0-1; strengths are relative to the image width, so print and social look alike."""
    import numpy as np
    from PIL import Image, ImageFilter
    im = Image.open(png).convert('RGB'); W, H = im.size; k = W / 1080.0
    blur, comp, noise = fx.get('blur', 0), fx.get('compress', 0), fx.get('noise', 0)
    if blur > 0:
        im = im.filter(ImageFilter.GaussianBlur(radius=blur * 4.0 * k))
    if comp > 0:
        f = 1 - 0.6 * comp                       # soften and blockify by resampling down then up
        small = im.resize((max(8, int(W * f)), max(8, int(H * f))), Image.BILINEAR)
        im = small.resize((W, H), Image.BICUBIC)
        q = max(4, int(90 - 84 * comp))          # JPEG round trips: 90 (barely) down to 6 (crunchy)
        for _ in range(1 + (comp > 0.6) + (comp > 0.85)):
            b = io.BytesIO(); im.save(b, 'JPEG', quality=q, subsampling=2 if comp > 0.4 else 0); b.seek(0); im = Image.open(b).convert('RGB')
    if noise > 0:
        rng = np.random.default_rng(seed)
        a = np.asarray(im).astype(np.float32)
        lum = rng.normal(0, noise * 38, (H, W, 1)).astype(np.float32)
        col = rng.normal(0, noise * 10, (H, W, 3)).astype(np.float32)
        im = Image.fromarray(np.clip(a + lum + col, 0, 255).astype(np.uint8))
    im.save(png)
    return png

def find_browser():
    for p in (os.environ.get('POSTER_CHROME'), '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
              '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'):
        if p and os.path.exists(p):
            return p
    return None   # fall back to Playwright's bundled Chromium

def render(specs, outdir):
    from playwright.sync_api import sync_playwright
    os.makedirs(outdir, exist_ok=True)
    results = []
    with sync_playwright() as pw:
        exe = find_browser()
        br = pw.chromium.launch(executable_path=exe, args=['--allow-file-access-from-files']) if exe else pw.chromium.launch(args=['--allow-file-access-from-files'])
        for spec in specs:
            sp = merge(spec); warn = []
            validate(sp, warn)
            name = sp['name'] or f"{sp['look']}-{sp['format']}-{sp['colorway']}-{sp['layout']}"
            work = tempfile.mkdtemp(prefix='poster-')
            w, h, doc = build_html(sp, work)
            hp = os.path.join(work, 'poster.html'); open(hp, 'w').write(doc)
            scale = 3.125 if sp['format'] == 'print' else 1
            pg = br.new_page(viewport={'width': w, 'height': h}, device_scale_factor=scale)
            pg.goto(uri(hp)); pg.wait_for_timeout(400)
            info = pg.evaluate(FIT_JS)
            warn += info['warn']
            if sp['look'] == 'sound' and info['title_px'] and info['title_px'] < 130 * FORMATS[sp['format']][2]:
                warn.append(f"Title shrank to {info['title_px']} px to fit. Shorten it or break it onto two lines with \\n.")
            png = os.path.join(outdir, name + '.png')
            pg.locator('#poster').screenshot(path=png)
            files = [png]
            fx = sp['effects']
            if fx and any(fx.values()):
                apply_effects(png, fx)
            if sp['format'] == 'print' and fx and any(fx.values()):
                from PIL import Image   # effects are raster, so the PDF is the processed image
                pdf = os.path.join(outdir, name + '.pdf')
                Image.open(png).convert('RGB').save(pdf, 'PDF', resolution=300.0)
                files.append(pdf)
            elif sp['format'] == 'print':
                pdf = os.path.join(outdir, name + '.pdf')
                pg.pdf(path=pdf, width='8.5in', height='11in', print_background=True, margin={'top': '0', 'right': '0', 'bottom': '0', 'left': '0'})
                files.append(pdf)
            pg.close()
            rep = {'name': name, 'files': files, 'warnings': warn, 'title_px': info['title_px'], 'spec': sp}
            json.dump(rep, open(os.path.join(outdir, name + '.report.json'), 'w'), indent=2)
            shutil.rmtree(work, ignore_errors=True)
            results.append(rep)
            print(('OK   ' if not warn else 'WARN ') + name + ''.join('\n     - ' + x for x in warn))
        br.close()
    return results

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('specs', nargs='+', help='JSON spec files (an object, or a list of objects)')
    ap.add_argument('--out', default='posters-out')
    a = ap.parse_args()
    specs = []
    for f in a.specs:
        d = json.load(open(f))
        for sp in (d if isinstance(d, list) else [d]):
            for k in ('background', 'image'):   # image paths may be relative to the spec file
                v = sp.get(k)
                if isinstance(v, dict) and v.get('path') and not os.path.isabs(v['path']) and not os.path.exists(v['path']):
                    v['path'] = os.path.join(os.path.dirname(os.path.abspath(f)), os.path.basename(v['path']) if v['path'].startswith('examples/') else v['path'])
            specs.append(sp)
    render(specs, a.out)
