#!/usr/bin/env python3
"""Builds design-shots/gallery.html: every page at desktop, tablet and mobile (light and dark), grouped by page, with the report flags under each page.
One self-contained file (pictures shrunk and embedded). Run after scripts/screenshots.mjs:  python3 scripts/build-gallery.py
Pictures that are the same on three or more pages at the same width (the 'Verify your email' screen) are shown as 'not captured'."""
import base64, hashlib, io, os, re, html, sys
from collections import defaultdict
from PIL import Image
ROOT = sys.argv[1] if len(sys.argv) > 1 else 'design-shots'
WIDTHS = [('desktop', 640), ('tablet', 400), ('mobile', 250)]
MODES = ['light', 'dark']
pages = sorted(d for d in os.listdir(ROOT) if os.path.isdir(os.path.join(ROOT, d)))
digest = {}
groups = defaultdict(list)
for p in pages:
    for w, _ in WIDTHS:
        for m in MODES:
            f = f'{ROOT}/{p}/{w}-{m}.png'
            if os.path.exists(f):
                h = hashlib.md5(open(f, 'rb').read()).hexdigest(); digest[f] = h; groups[(w, m, h)].append(p)
dupe = {f for f, h in digest.items() if len(groups[(os.path.basename(f).split('-')[0], os.path.basename(f).split('-')[1][:-4], h)]) >= 3}
flags = defaultdict(list)
if os.path.exists(f'{ROOT}/report.md'):
    for l in open(f'{ROOT}/report.md', encoding='utf8'):
        m = re.match(r'- (/\S*) (desktop|tablet|mobile) (light|dark): (.*)', l.strip())
        if m: flags['home' if m[1] == '/' else m[1][1:].replace('/', '-').replace('?', '-')].append(f'{m[2]} {m[3]}: {m[4]}')
def img(f, width):
    im = Image.open(f).convert('RGB'); im.thumbnail((width, 6000))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=58, optimize=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()
out = ['<!doctype html><meta charset=utf-8><title>Design review gallery</title><style>body{font:15px system-ui;background:#1c1c1a;color:#eee;margin:0 auto;max-width:1500px;padding:16px}h1{margin:0 0 6px}nav a{color:#9fd;margin-right:10px;font-size:13px}section{border-top:1px solid #444;margin-top:22px;padding-top:12px}h2{margin:0 0 8px;font-size:18px}.row{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;margin-bottom:10px}figure{margin:0}figcaption{font-size:12px;color:#bbb;margin-bottom:3px}img{display:block;border:1px solid #555}.no{border:1px dashed #777;color:#aaa;padding:20px;font-size:12px;box-sizing:border-box}.flag{color:#f5c26b;font-size:13px;margin:2px 0}</style>']
out.append(f'<h1>Design review gallery</h1><p>{len(pages)} pages. Desktop 1440, tablet 820, mobile 390; light and dark. "Not captured" means no picture, or the picture only showed the verify-email screen.</p><nav>' + ''.join(f'<a href="#{p}">{p}</a>' for p in pages) + '</nav>')
for p in pages:
    out.append(f'<section id="{html.escape(p)}"><h2>/{html.escape(p.replace("-", "/") if p != "home" else "")}</h2>')
    for m in MODES:
        row = []
        for w, px in WIDTHS:
            f = f'{ROOT}/{p}/{w}-{m}.png'
            if os.path.exists(f) and f not in dupe: row.append(f'<figure><figcaption>{w} {m}</figcaption><img src="{img(f, px)}" width="{px}" alt=""></figure>')
            else: row.append(f'<figure><figcaption>{w} {m}</figcaption><div class=no style="width:{px}px">Not captured</div></figure>')
        if any('<img' in r for r in row): out.append('<div class=row>' + ''.join(row) + '</div>')
    for fl in flags.get(p, []): out.append(f'<div class=flag>Flag: {html.escape(fl)}</div>')
    out.append('</section>')
open(f'{ROOT}/gallery.html', 'w', encoding='utf8').write('\n'.join(out))
print('wrote', f'{ROOT}/gallery.html', round(os.path.getsize(f'{ROOT}/gallery.html') / 1e6, 1), 'MB;', len(dupe), 'pictures treated as not captured')
