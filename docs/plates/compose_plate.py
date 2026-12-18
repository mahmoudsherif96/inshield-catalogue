"""Place supplier art on an InShield plate. Constants measured off the live plates."""
from PIL import Image, ImageDraw, ImageFont
import numpy as np, math

GROUND = np.array([84, 83, 86])
DISC = (227, 227, 229)      # badge fill, from the spec sheet
NUM = (47, 49, 51)          # badge numeral, from the spec sheet
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def compose(plate_path, sheet_path, out_path, art_ytop, art_ybot,
            target_h=620, center=(558, 465)):
    """Erase the live art and redraw it from the supplier sheet.

    art_ytop/art_ybot are fractions of the sheet's height that bound the art
    (exclude the sheet's printed title above and its legend below).
    Returns the transform so badge coordinates can be mapped: (ox, oy, scale, bx0, by0).
    """
    base = Image.open(plate_path).convert('RGB')
    a = np.asarray(base).astype(int)

    diff = np.abs(a - GROUND).sum(2) > 18
    band = np.zeros_like(diff)
    band[118:822, :] = True
    diff &= band
    ys, xs = np.where(diff)
    x0, x1, y0, y1 = xs.min() - 6, xs.max() + 6, ys.min() - 6, ys.max() + 6
    a[y0:y1 + 1, x0:x1 + 1] = GROUND
    base = Image.fromarray(a.astype('uint8'))

    sarr = np.asarray(Image.open(sheet_path).convert('RGB')).astype(float)
    H = sarr.shape[0]
    lum = sarr.mean(2)
    bg = np.median(lum[:30, :])
    ink = np.clip((bg - lum) / max(1e-6, (bg - lum.min())), 0, 1)
    ink[lum > bg - 4] = 0
    orange = (sarr[:, :, 0] - sarr[:, :, 2] > 35) & (sarr[:, :, 0] > 110)
    o = orange.copy()
    for _ in range(5):                      # dilate: remove the supplier's own badges
        p = o.copy()
        p[1:, :] |= o[:-1, :]; p[:-1, :] |= o[1:, :]
        p[:, 1:] |= o[:, :-1]; p[:, :-1] |= o[:, 1:]
        o = p
    ink[o] = 0
    ink[:int(H * art_ytop), :] = 0
    ink[int(H * art_ybot):, :] = 0

    ys, xs = np.where(ink > 0.25)
    bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
    art = ink[by0:by1 + 1, bx0:bx1 + 1]
    ah, aw = art.shape
    scale = min(target_h / ah, 900 / aw)
    nw, nh = int(round(aw * scale)), int(round(ah * scale))
    art_img = Image.fromarray((np.clip(art, 0, 1) * 255).astype('uint8')).resize((nw, nh), Image.LANCZOS)
    ox = int(round(center[0] - nw / 2))
    oy = int(round(center[1] - nh / 2))
    base.paste(Image.new('RGB', (nw, nh), (255, 255, 255)), (ox, oy), art_img)
    base.save(out_path)
    return dict(out=out_path, art_box=[ox, oy, ox + nw, oy + nh], scale=scale,
                sheet_origin=(int(bx0), int(by0)))


def place_badges(plate_path, anchors, r=16, clearance=21, step=3, angles=36,
                 min_gap=40, ink_thr=140, bounds=(70, 1046, 132, 806)):
    """Move each badge off the line art.

    anchors: list of (label, x, y) in plate coordinates, the preferred position.
    Returns list of (label, x, y). No disc overlaps ink or another disc.
    """
    ink = (np.asarray(Image.open(plate_path).convert('RGB')).astype(int).mean(2) > ink_thr).astype(np.int32)
    S = np.zeros((ink.shape[0] + 1, ink.shape[1] + 1), np.int32)
    S[1:, 1:] = ink.cumsum(0).cumsum(1)

    def boxsum(x0, y0, x1, y1):
        x0 = max(0, int(x0)); y0 = max(0, int(y0))
        x1 = min(ink.shape[1] - 1, int(x1)); y1 = min(ink.shape[0] - 1, int(y1))
        return int(S[y1 + 1, x1 + 1] - S[y0, x1 + 1] - S[y1 + 1, x0] + S[y0, x0])

    placed, out = [], []
    for label, ax, ay in anchors:
        best = None
        for rad in range(0, 200, step):
            for k in range(angles):
                th = k * 2 * math.pi / angles
                x, y = ax + rad * math.cos(th), ay + rad * math.sin(th)
                if x - clearance < bounds[0] or x + clearance > bounds[1]:
                    continue
                if y - clearance < bounds[2] or y + clearance > bounds[3]:
                    continue
                if boxsum(x - clearance, y - clearance, x + clearance, y + clearance) > 0:
                    continue
                if any((px - x) ** 2 + (py - y) ** 2 < min_gap ** 2 for px, py in placed):
                    continue
                best = (x, y); break
            if best:
                break
        if not best:
            best = (ax, ay)
        placed.append(best)
        out.append((label, best[0], best[1]))
    return out


def draw_badges(img, placed, r=16, size=20):
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, size)
    for label, x, y in placed:
        d.ellipse([x - r, y - r, x + r, y + r], fill=DISC)
        bb = f.getbbox(str(label))
        d.text((x - (bb[2] - bb[0]) / 2 - bb[0], y - (bb[3] - bb[1]) / 2 - bb[1]),
               str(label), font=f, fill=NUM)
    return img


def clear_ghost_title(img, y0=80, y1=150, white_thr=215):
    """Kill a supplier's ghost title that sits under/around our title.

    Everything dimmer than near-white in the band goes back to ground, so the
    real title (white) survives.
    """
    a = np.asarray(img).copy()
    lum = a.astype(int).mean(2)
    g = np.zeros(lum.shape, bool)
    g[y0:y1, :] = True
    a[g & (lum < white_thr)] = GROUND
    return Image.fromarray(a)


def transplant_digit(img, src_img, band=(40, 79, 300, 850)):
    """Replace the last glyph of a title with the last glyph of another plate's title.

    Both plates use the same title face, so this changes a year without re-typing it.
    """
    def last_glyph(arr):
        y0, y1, x0, x1 = band
        m = arr[y0:y1, x0:x1] > 150
        cols = np.where(m.any(0))[0]
        end = int(cols.max()); s = set(cols.tolist()); st = end
        while (st - 1) in s:
            st -= 1
        rows = np.where(m[:, st:end + 1].any(1))[0]
        return x0 + st, y0 + int(rows.min()), x0 + end, y0 + int(rows.max())

    src = np.asarray(src_img.convert('RGB')).astype(int)
    tx0, ty0, tx1, ty1 = last_glyph(np.asarray(img.convert('L')).astype(float))
    ax0, ay0, ax1, ay1 = last_glyph(np.asarray(src_img.convert('L')).astype(float))
    patch = src[ay0 - 1:ay1 + 2, ax0 - 1:ax1 + 2]
    ph, pw = patch.shape[:2]
    a = np.asarray(img).copy()
    a[ty0 - 1:ty1 + 2, tx0 - 1:tx1 + 2] = GROUND
    a[ty0 - 1:ty0 - 1 + ph, tx0 - 1:tx0 - 1 + pw] = patch
    return Image.fromarray(a)
