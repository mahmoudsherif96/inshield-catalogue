#!/usr/bin/env python3
"""Pack the wired page images into sprite sheets for the file-capped preview host.

The deploy cap counts FILES, not bytes, so a sprite carries many drawings in one
file and the app picks a cell with CSS background-position.

Writes assets/img/pages/sprite-N.webp and adds the cell geometry to each entry in
assets/data/pages-manifest.json (sprite, cx, cy, cols, rows). The local `png`
path stays in the manifest for the GitHub Pages launch.
"""
import json, os, math, sys

SITE = '/downloads/inshield-site'
MANIFEST = os.path.join(SITE, 'assets/data/pages-manifest.json')
SRCDIR = os.path.join(SITE, 'assets/img/pages')
CELL = 340          # px per cell: a phone shows a kit page at ~350 px wide
COLS = 12           # cells across; 12 x 12 = 144 cells per sprite
QUALITY = 62

from PIL import Image


def art_box(path):
    """Bounding box of the drawing itself: the printed title band on top and the
    legend rows at the bottom are stripped, so a card can frame the art only.
    The legend is found by its white text (the drawing is green line + orange
    dots, so a row of white pixels below the title is legend)."""
    import numpy as np
    im = Image.open(path).convert('RGB')
    a = np.asarray(im.resize((279, 279), Image.BILINEAR), dtype=np.uint8)
    mx = a.max(axis=2).astype(int)
    mn = a.min(axis=2).astype(int)
    content = mx > 90
    # أبيض محايد بس: الخطوط الخضرا الفاتحة كانت بتعدّي كأبيض قبل كده
    white = (mn > 120) & ((mx - mn) < 45)
    rows_c = content.sum(axis=1)
    rows_w = white.sum(axis=1)

    def groups(arr):
        g, st = [], None
        for y in range(len(arr)):
            if arr[y] > 0 and st is None:
                st = y
            elif arr[y] == 0 and st is not None:
                g.append((st, y - 1)); st = None
        if st is not None:
            g.append((st, len(arr) - 1))
        return g

    gs = groups(rows_c)
    if not gs:
        return None
    title_end = gs[0][1]
    # أول صف أبيض تحت شريط العنوان = أول صف لِيجند
    legend_start = None
    for y in range(title_end + 4, 279):
        if rows_w[y] >= 3:
            legend_start = y
            break
    art_top = title_end + 1
    art_bot = (legend_start - 1) if legend_start else 278
    # ارجع لآخر صف فيه محتوى فعلي قبل اللِيجند
    while art_bot > art_top and rows_c[art_bot] == 0:
        art_bot -= 1
    while art_top < art_bot and rows_c[art_top] == 0:
        art_top += 1
    band = content[art_top:art_bot + 1, :]
    cols = band.sum(axis=0)
    xs = np.nonzero(cols)[0]
    if len(xs) == 0:
        return None
    x0, x1 = int(xs[0]), int(xs[-1])
    n = 279.0
    pad = 0.02
    bx0 = max(0.0, x0 / n - 0.03); bx1 = min(1.0, (x1 + 1) / n + 0.03)
    # فوق: ممنوع يلمس شريط العنوان. تحت: ممنوع يلمس أول صف لِيجند.
    top_limit = title_end / n + 0.004
    by0 = max(art_top / n - pad, top_limit)
    bot_limit = (legend_start / n - 0.012) if legend_start else 1.0
    # صفوف اللِيجند بتبدأ بشرائح برتقالي، والرسم كله فوق آخر صف فيه محتوى
    r_, g_, b_ = a[:, :, 0].astype(int), a[:, :, 1].astype(int), a[:, :, 2].astype(int)
    orange = (r_ > 150) & (g_ > 80) & (g_ < 195) & (b_ < 130)
    orows = orange.sum(axis=1)
    chip_top = None
    for y in range(art_bot + 2, 279):
        if orows[y] >= 3:
            chip_top = y
            break
    lim = 1.0
    if legend_start:
        lim = min(lim, legend_start / n - 0.034)
    if chip_top:
        lim = min(lim, chip_top / n - 0.012)
    # قص آمن لصفوف اللِيجند اللي دخلت جوه الرسم: صف فيه شرائح برتقالي
    # ومفيش فيه ولا بكسل خط رسم. مش بيلمس أي صف فيه رسم.
    r2 = a[:, :, 0].astype(int); g2 = a[:, :, 1].astype(int); b2 = a[:, :, 2].astype(int)
    draw = (g2 > 90) & (g2 > b2 + 25)
    orow = (r2 > 150) & (g2 > 80) & (g2 < 195) & (b2 < 130)
    y = art_bot
    while y > art_top and (draw[y].sum() == 0) and (orow[y].sum() > 0 or rows_c[y] == 0):
        y -= 1
    if y < art_bot:
        art_bot = y
    by1 = min(1.0, (art_bot + 1) / n + pad, lim)
    floor = 0.62
    if (by1 - by0) < floor:
        by1 = max(by1, min(by0 + floor, lim))
    if (bx1 - bx0) < floor:
        a2 = max(0.0, min(1.0 - floor, (bx0 + bx1) / 2 - floor / 2)); bx0, bx1 = a2, a2 + floor
    return [round(bx0, 4), round(by0, 4), round(bx1 - bx0, 4), round(by1 - by0, 4)]


def main():
    man = json.load(open(MANIFEST))
    pages = man['pages']
    per = COLS * COLS
    nspr = max(1, math.ceil(len(pages) / per))
    # trim the grid to what each sprite actually needs so no huge empty area
    counts = [min(per, len(pages) - i * per) for i in range(nspr)]

    out = []
    for si, n in enumerate(counts):
        rows = math.ceil(n / COLS)
        sheet = Image.new('RGB', (COLS * CELL, rows * CELL), 'white')
        for k in range(n):
            p = pages[si * per + k]
            src = os.path.join(SRCDIR, p['png'])
            if not os.path.exists(src):
                print('missing source for', p['handle'], file=sys.stderr)
                continue
            im = Image.open(src).convert('RGB')
            im.thumbnail((CELL, CELL), Image.LANCZOS)
            cx = (k % COLS) * CELL + (CELL - im.width) // 2
            cy = (k // COLS) * CELL + (CELL - im.height) // 2
            sheet.paste(im, (cx, cy))
            p['sprite'] = 'sprite-%d.webp' % (si + 1)
            p['cx'] = k % COLS
            p['cy'] = k // COLS
            p['cols'] = COLS
            p['rows'] = rows
            p['cell'] = CELL
            ab = art_box(src)
            if ab:
                p['ab'] = ab
        dst = os.path.join(SRCDIR, 'sprite-%d.webp' % (si + 1))
        sheet.save(dst, 'WEBP', quality=QUALITY, method=5)
        out.append((os.path.basename(dst), n, rows, os.path.getsize(dst)))

    man['sprite_note'] = ('each page also carries a cell in a sprite sheet: sprite, cx, cy, '
                          'cols, rows, cell. The preview host caps a deploy at ~100 files, so it '
                          'ships sprites; the launch host ships the full-size png.')
    json.dump(man, open(MANIFEST, 'w'), ensure_ascii=False, indent=1)
    total = 0
    for name, n, rows, size in out:
        total += size
        print('%s: %d cells, %d rows, %d x %d px, %.1f KB' % (name, n, rows, COLS * CELL, rows * CELL, size / 1024))
    print('sprites: %d, cells per file: %d, cell px: %d, total sprite bytes: %.1f KB, pages: %d'
          % (len(out), per, CELL, total / 1024, len(pages)))


if __name__ == '__main__':
    main()
