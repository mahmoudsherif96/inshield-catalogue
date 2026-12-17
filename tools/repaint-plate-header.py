#!/usr/bin/env python3
"""Repaint ONLY the printed header of a kit plate, so a plate prints what its row says.

Usage:
  python3 tools/repaint-plate-header.py --handle HANDLE --text "Abarth 600e 2024-2027" [--apply]

Rules this tool enforces, by construction:
  * It writes only inside a rectangle that covers the old header text, padded by PAD px.
    The rectangle is computed from the old ink, so it cannot reach the drawing.
  * The old text is erased with the plate's own background colour, sampled from the
    header band, not painted over with a flat guess.
  * The new text is drawn centred on the plate's horizontal centre, with its ink
    bottom on the old ink bottom, in IBM Plex Sans SemiBold at the size that matches
    the old ink height. That is the same family the site already serves.
  * Before anything is written it prints a pixel diff: every changed pixel must be
    inside the band rectangle. If any pixel outside changes, it exits non-zero and
    writes nothing.
  * The old file is kept as <handle>.webp.orig-header until --apply swaps it in.

Without --apply it only reports what it would do and leaves the file untouched.
"""
import argparse
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'assets/fonts/plex-la-600.woff2'
FONT_TTF = Path('/tmp/plexla-600.ttf')
PAD = 8
INK = 170          # near-white threshold for the header text
SEARCH = (200, 850)  # x range that holds the header text but not the logo


def load_font(size):
    if not FONT_TTF.exists():
        from fontTools.ttLib import TTFont
        f = TTFont(str(FONT)); f.flavor = None; f.save(str(FONT_TTF))
    return ImageFont.truetype(str(FONT_TTF), size)


def header_ink(img):
    a = np.array(img).astype(int)
    h = img.height
    band = a[0:min(160, h), SEARCH[0]:SEARCH[1]]
    mask = band.mean(axis=2) > INK
    rows = np.where(mask.any(axis=1))[0]
    if not len(rows):
        raise SystemExit('no header text found')
    # keep the lowest contiguous group: the title sits under any drawn disc markers
    groups, cur = [], rows[0]
    for i in range(1, len(rows)):
        if rows[i] != rows[i - 1] + 1:
            groups.append((cur, rows[i - 1])); cur = rows[i]
    groups.append((cur, rows[-1]))
    # the title is the group carrying the most ink; discs and the logo edge carry far less
    top, bottom = max(groups, key=lambda g: int(mask[g[0]:g[1] + 1].sum()))
    sub = mask[top:bottom + 1]
    cols = np.where(sub.any(axis=0))[0]
    return top, bottom, cols.min() + SEARCH[0], cols.max() + SEARCH[0]


def background(img, box):
    a = np.array(img).astype(int)
    x0, y0, x1, y1 = box
    ring = np.concatenate([
        a[max(0, y0 - 6):y0, x0:x1].reshape(-1, 3),
        a[y1:y1 + 6, x0:x1].reshape(-1, 3),
    ])
    return tuple(int(v) for v in np.median(ring, axis=0))


def text_colour(img, box):
    a = np.array(img).astype(int)
    x0, y0, x1, y1 = box
    reg = a[y0:y1 + 1, x0:x1 + 1]
    mask = reg.mean(axis=2) > INK
    return tuple(int(v) for v in reg[mask].mean(axis=0))


def fit_font(text, ink_h, target_w):
    best = None
    for size in range(max(8, ink_h - 12), ink_h + 14):
        f = load_font(size)
        im = Image.new('L', (target_w * 2, ink_h * 3), 0)
        d = ImageDraw.Draw(im)
        d.text((10, 10), text, font=f, fill=255)
        arr = np.array(im)
        ys, xs = np.where(arr > 60)
        if not len(ys):
            continue
        h = ys.max() - ys.min() + 1
        score = abs(h - ink_h)
        if best is None or score < best[0]:
            best = (score, size, f)
    if best is None:
        raise SystemExit('could not fit a font')
    return best[1], best[2]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--handle', required=True)
    ap.add_argument('--text', required=True)
    ap.add_argument('--apply', action='store_true')
    args = ap.parse_args()

    page = ROOT / 'assets/img/pages' / (args.handle + '.webp')
    if not page.exists():
        raise SystemExit('no plate at %s' % page)
    img = Image.open(page).convert('RGB')
    top, bottom, left, right = header_ink(img)
    box = (left - PAD, top - PAD, right + PAD, bottom + PAD)
    band = (max(0, box[0]), max(0, box[1]), min(img.width - 1, box[2]), min(img.height - 1, box[3]))
    bg = background(img, band)
    fg = text_colour(img, (left, top, right, bottom))
    size, font = fit_font(args.text, bottom - top + 1, right - left + 1)
    print('old ink rows %d-%d cols %d-%d' % (top, bottom, left, right))
    print('band %s  bg %s  text colour %s  font size %d' % (band, bg, fg, size))

    out = img.copy()
    d = ImageDraw.Draw(out)
    d.rectangle(band, fill=bg)
    bbox = d.textbbox((0, 0), args.text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    cx = img.width // 2
    x = cx - tw // 2 - bbox[0]
    y = bottom - bbox[3] + 1          # ink bottom lands on the old ink bottom
    d.text((x, y), args.text, font=font, fill=fg)

    a0 = np.array(img).astype(int)
    a1 = np.array(out).astype(int)
    changed = (np.abs(a0 - a1).sum(axis=2) > 0)
    ys, xs = np.where(changed)
    inside = ((ys >= band[1]) & (ys <= band[3]) & (xs >= band[0]) & (xs <= band[2]))
    outside = int((~inside).sum())
    print('changed pixels %d, inside band %d, outside band %d' % (int(changed.sum()), int(inside.sum()), outside))
    print('new text box x %d..%d  ink height %d' % (x + bbox[0], x + bbox[2], th))
    if outside:
        print('REFUSING: %d changed pixels fall outside the header band' % outside)
        return 2

    tmp = page.with_suffix('.webp.new')
    out.save(tmp, 'WEBP', lossless=True, quality=100, method=6)
    if not args.apply:
        print('dry run: wrote %s only' % tmp)
        return 0
    shutil.copy2(page, page.with_suffix('.webp.orig-header'))
    tmp.replace(page)
    print('applied: %s swapped, old kept as %s' % (page.name, page.with_suffix('.webp.orig-header').name))

    # the card is a 558x370 centre crop of the page plate; rebuild it so they cannot drift
    card = ROOT / 'assets/img/cards' / (args.handle + '.webp')
    p2 = out.resize((558, 558), Image.LANCZOS)
    p2.crop((0, (558 - 370) // 2, 558, (558 - 370) // 2 + 370)).save(card, 'WEBP', lossless=True, quality=100, method=6)
    print('card rebuilt: %s' % card.name)
    return 0


if __name__ == '__main__':
    sys.exit(main())
