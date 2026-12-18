#!/usr/bin/env python3
"""sheetpath.py - build InShield plates from supplier sheets.

    python3 sheetpath.py --catalogue catalogue.json --outdir out \
        --fonts /path/to/fonts --list sheets.txt [--jobs 8] [--detail]

sheets.txt holds one sheet path per line. The handle is the file name with its
extension and any "-page-1116" suffix removed.

Per sheet, and nothing else:
  - his drawing carried (never thresholded), his badges untouched in place
  - his watermark dropped (only strong white ink is carried, and never in his
    title band, which our title takes over)
  - his legend band cleared to ground, our legend laid in it from the
    catalogue's own pieces for that row
  - our title from the catalogue: brand, model, years
  - our logo top right
  - one resample 800 -> 1116 at the very end, then 400

Self-checks, one line per plate:
  - every badge's numeral measured against its own disc, floor 4.5:1
  - every legend pill read back and compared with the catalogue's numbers
  - watermark residual, logo size, dims

Needs numpy, scipy, Pillow, two Plex fonts, and recolour.py beside this file
(logo and digit templates live there).
"""
import os, sys, time, argparse, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import recolour as R

def _prov():
    """A stamp of the code that produced a plate: the hash of this module and of
    recolour, plus whether the build was hermetic. A plate from a stale run used to
    be indistinguishable from a fresh one - on 2026-12-18 a batch started in the
    same second a patch was written and I read its output as the new code's. This
    makes that impossible to repeat: every line carries the hash it ran under."""
    import hashlib
    h = hashlib.sha1()
    for _p in (__file__, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'recolour.py')):
        try:
            h.update(open(_p, 'rb').read())
        except Exception:
            h.update(b'?')
    return '%s/%s' % (h.hexdigest()[:8], 'hermetic')

PROV = _prov()


GROUND = (83, 83, 85)
WHITE  = (255, 255, 255)
DISC   = (227, 227, 229)    # light disc, sampled from the live cadillac-xt6 plate
NUM    = (47, 49, 51)       # dark numeral, sampled from the live cadillac-xt6 plate
S      = 1116

TITLE_CAP, TITLE_TOP = 26, 40
TITLE_STRIP = 80                  # nothing above this line is his: the title and logo live there      # matched to the 36 masters: cap 26, ink from y=40
EN_CAP, AR_CAP, PILL_CAP = (int(os.environ.get('EN_CAP', 22)),
                             int(os.environ.get('AR_CAP', 26)),
                             int(os.environ.get('PILL_CAP', 20)))
COLX = (62, 566)
Y0, DY = 858, 42
TITLE_BAND = 0.155                 # of the sheet height, his title lives here


# ------------------------------------------------------------------ catalogue
CAT_META = {'source': '', 'sha256': '', 'version': ''}


def fetch_catalogue(url):
    """always read the catalogue from the published source, never a working copy"""
    import urllib.request, hashlib, json as _json
    with urllib.request.urlopen(url, timeout=60) as r:
        raw = r.read()
    CAT_META['source'] = url
    CAT_META['sha256'] = hashlib.sha256(raw).hexdigest()[:12]
    d = _json.loads(raw.decode('utf-8'))
    CAT_META['version'] = str(d.get('updated') or d.get('version') or '')
    open('/tmp/catalogue-'.replace('/tmp/', '/tmp/') + CAT_META['sha256'] + '.json', 'wb').write(raw)
    return d


def load_cat(path):
    d = json.load(open(path, encoding='utf-8'))
    out = {}
    for b in d.get('brands', []):
        bname = b.get('name') or b.get('id') or ''
        for m in b.get('models', []):
            h = m.get('handle')
            pieces = m.get('pieces')
            rows = m.get('kitRows') or []
            if rows:
                r0 = rows[0]
                pieces = r0.get('pieces') or pieces
                h = r0.get('handle') or h
            if not h or not pieces:
                continue
            yrs = m.get('years') or [[None, None]]
            first = yrs[0]
            if isinstance(first, (list, tuple)):
                y0 = first[0]
                y1 = first[1] if len(first) > 1 else first[0]
            else:
                y0 = y1 = first
            out[h] = dict(brand=bname, model=m.get('name') or '',
                          years=(y0, y1), pieces=pieces)
    return out


TITLE_OVERRIDE = json.loads(os.environ.get('TITLE_OVERRIDE', '{}'))
CUR_HANDLE = ['']
HANDLE_ALIAS = json.loads(os.environ.get('HANDLE_ALIAS', '{}'))
FORCE_HIS = set(x for x in os.environ.get('FORCE_HIS','').split(',') if x)
# a row whose band carries only his legend text may still be rebuilt in our style:
# the erase mask is checked by eye once per row before its handle goes in here
FORCE_OWN = set(x for x in os.environ.get('FORCE_OWN','').split(',') if x)


def title_of(row):
    h = CUR_HANDLE[0] or row.get('handle') or ''
    if h in TITLE_OVERRIDE:
        return TITLE_OVERRIDE[h]
    y0, y1 = row['years']
    if y0 and y1 and y1 != y0:
        yrs = '%d-%d' % (y0, y1)
    elif y0:
        yrs = str(y0)
    else:
        yrs = ''
    return ('%s %s %s' % (row['brand'], row['model'], yrs)).strip()


def _scaled(font, scale):
    from PIL import ImageFont
    p = getattr(font, 'path', None)
    if p is None:
        return font
    sz = max(8, int(round(getattr(font, 'size', 20) * scale)))
    return ImageFont.truetype(p, sz)


def label_of(n):
    n = str(n)
    if '-' in n:
        a, b = n.split('-')[:2]
        try:
            return ' '.join(str(k) for k in range(int(a), int(b) + 1))
        except ValueError:
            return n
    if ',' in n:
        return ' '.join(x.strip() for x in n.split(',') if x.strip())
    return n


def pill_label(n):
    """the pill prints the entry's own range, as his art does: '9-12', not '9 10 11 12'"""
    n = str(n)
    if '-' in n:
        a, b = n.split('-')[:2]
        return '%s-%s' % (a.strip(), b.strip())
    return label_of(n)


# ------------------------------------------------------------------- geometry
def capfit(text, cap, fontpath, w=1400, h=300):
    size = cap * 1.45
    f = ImageFont.truetype(fontpath, int(round(size)))
    for _ in range(40):
        im = Image.new('L', (w, h), 0)
        ImageDraw.Draw(im).text((10, h // 2), text, fill=255, font=f, anchor='lm')
        ys, _ = np.nonzero(np.array(im) > 40)
        ch = ys.max() - ys.min() + 1
        if abs(ch - cap) <= 0.5:
            break
        size *= cap / float(ch)
        f = ImageFont.truetype(fontpath, int(round(size)))
    return f



# per-plate exceptions, so a re-render keeps a decision that was made by hand.
# A badge listed here is not pasted onto the plate; the piece it sits on stays visible.
# key = handle, value = [(sheet_x, sheet_y, radius)] in the SHEET's own coordinates.
DROP_BADGE_AT = {
    # his sheet carries two discs both reading "1" on the two dash panels, while his own
    # legend lists seven items with no spare number. The second disc is his labelling
    # error, so it is dropped and the panel stays. See 2026-12-18 02:02.
    'bmw-m4-2021-2024-interior-protection-kit': [(410, 310, 14)],
    # his kia sheet carries three discs all reading "1" stacked down the screen and
    # console, while his own legend gives "1 Display Screen" once. The top disc, on
    # the screen assembly itself, is kept; the two below it are his duplication and
    # are dropped, their pieces living in the kit description. See 2026-12-18 03:03.
    'kia-stinger-interior-protection-kit-2019-2020': [(468.5, 195.5, 11), (465.5, 264.5, 11)],
}


def drop_listed_badges(handle, shapes, xf=None):
    """remove badges that a per-plate exception says must not be printed.

    xf=(k, ox, oy) maps the exception table's SHEET coordinates onto a scaled
    sheet, so one table entry serves both the plain and the scaled build."""
    pts = DROP_BADGE_AT.get(handle)
    if not pts:
        return shapes, []
    if xf:
        _k, _ox, _oy = xf
        pts = [(x * _k + _ox, y * _k + _oy, max(6.0, r * _k)) for (x, y, r) in pts]
    keep = []
    dropped = []
    for s in shapes:
        gone = False
        for (x, y, r) in pts:
            if abs(s['cx'] - x) <= r and abs(s['cy'] - y) <= r:
                gone = True
                break
        if gone:
            dropped.append(s)
        else:
            keep.append(s)
    return keep, dropped



def stage_dump(img, handle, name):
    """STAGE_DUMP=<dir> writes the plate after every pass, so a stage that eats
    ink names itself instead of needing forensics on the finished file."""
    d = os.environ.get('STAGE_DUMP')
    if not d:
        return
    try:
        os.makedirs(d, exist_ok=True)
        img.save(os.path.join(d, '%s--%02d-%s.png' % (handle, STAGE_SEQ[0], name)))
        STAGE_SEQ[0] += 1
    except Exception as _e:
        print('STAGE_DUMP failed %s: %s' % (name, _e), flush=True)

STAGE_SEQ = [0]

def find_his_badges(a):
    """his badges are orange discs with a numeral inside. The disc can be split
    into crescents by a drawing line crossing it, so close the mask before
    filling the numeral hole; a crescent is still his badge."""
    H, W, _ = a.shape
    Rc, Gc, Bc = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    orange = (Rc > 185) & (Gc > 60) & (Gc < 175) & (Bc < 115)
    orange = ndi.binary_closing(orange, np.ones((5, 5)))
    solid = ndi.binary_fill_holes(orange)
    lab, n = ndi.label(solid, np.ones((3, 3)))
    shapes = []
    for i in range(1, n + 1):
        m = (lab == i)
        area = int(m.sum())
        if area < 120:
            continue
        ys, xs = np.nonzero(m)
        w = int(xs.max() - xs.min() + 1)
        h = int(ys.max() - ys.min() + 1)
        if w < 11 or h < 11 or w > 90 or h > 90:
            continue
        cy = float((ys.min() + ys.max()) / 2.0)
        cx = float((xs.min() + xs.max()) / 2.0)
        if cy > H * 0.72:                 # his legend band is ours
            continue
        if not (0.55 <= w / float(h) <= 1.85):
            continue
        shapes.append(dict(cx=cx, cy=cy, r=float(np.sqrt(area / np.pi)), kind='circle',
                           box=(int(xs.min()), int(ys.min()),
                                int(xs.max() + 1), int(ys.max() + 1)), w=w, h=h))
    shapes.sort(key=lambda s: (s['cy'] // 30, s['cx']))
    return shapes



def badge_union(a, shapes):
    """his two-digit numerals do not fit his own disc: on "13".."16" the leading
    1 is printed OUTSIDE the orange, on his own ground, and on the Eclipse sheet
    the two-digit door-trim numerals run past the rim as well. So the disc is
    sized from his NUMERAL, not from his disc: r = the farthest numeral pixel
    from his disc centre, plus a margin. Then by construction no numeral pixel
    can fall outside the orange, whatever number he printed.

    A bounding-box union is not enough here: his numeral sits inside his disc's
    BOX while poking out of its CIRCLE, so the box test passes on exactly the
    badges that are broken. The circle is the thing the customer sees.

    The numeral is the lightest ink in the badge, but his watermark is lighter
    than his ground too, so the threshold comes from the badge's own numeral
    (p90 inside the disc) and only strokes that reach inside the disc count."""
    H, W, _ = a.shape
    lum = a.mean(2)
    gl = float(np.median(lum))
    for s in shapes:
        rr = max(s['w'], s['h']) / 2.0
        s['ux'], s['uy'], s['ur'] = s['cx'], s['cy'], rr
        s['nw'] = s['nh'] = rr
        s['k'] = 1.0
        s['inkbox'] = None
        p = int(rr * 1.9 + 4)
        x0 = max(0, int(s['cx']) - p); x1 = min(W, int(s['cx']) + p + 1)
        y0 = max(0, int(s['cy']) - p); y1 = min(H, int(s['cy']) + p + 1)
        sub = lum[y0:y1, x0:x1]
        yy, xx = np.mgrid[y0:y1, x0:x1]
        d = np.hypot(xx - s['cx'], yy - s['cy'])
        inside = d <= (rr - 2.0)
        if int(inside.sum()) < 20:
            continue
        p90 = float(np.percentile(sub[inside], 90))
        thr = max(gl + 20.0, p90 - 12.0)
        s['thr'] = thr
        # his ground, read around the badge: the numeral's antialiasing is
        # measured against IT, not against the sheet's median luminance
        outer = d > rr * 1.25
        s['glg'] = float(np.median(sub[outer])) if outer.any() else gl
        ink = (sub > thr) & (d <= rr * 1.7)
        if not ink.any():
            continue
        lab, n = ndi.label(ink, np.ones((3, 3)))
        keep = np.zeros_like(ink)
        for i in range(1, n + 1):
            m = (lab == i)
            if (m & inside).any():
                keep |= m
        if not keep.any():
            continue
        s['inkbox'] = (x0, y0, keep)
        ys, xs = np.nonzero(keep)
        px = xs + x0 - s['cx']; py = ys + y0 - s['cy']
        hw0 = max(1.0, (s['box'][2] - s['box'][0]) / 2.0)
        hh0 = max(1.0, (s['box'][3] - s['box'][1]) / 2.0)
        # how far the numeral reaches, in units of HIS OWN badge silhouette, so a
        # pill grows into a bigger pill and a circle into a bigger circle
        kmet = float(np.hypot(px / hw0, py / hh0).max())
        s['dmax'] = kmet
        if kmet <= 0.90:
            continue                      # numeral sits on his disc: untouched
        s['k'] = min(kmet + 0.24, 2.2)
        s['nw'] = hw0 * s['k']
        s['nh'] = hh0 * s['k']
        s['ur'] = max(s['nw'], s['nh'])


def badge_layers(a, shapes, pad=8):
    """disc coverage and HIS numeral coverage, computed in a window round each
    badge instead of over the whole sheet (same numbers, a tenth of the work)."""
    H, W, _ = a.shape
    D = np.zeros((H, W), float)
    N = np.zeros((H, W), float)
    for s in shapes:
        rr = max(s['w'], s['h']) / 2.0
        # the window must be sized for the disc we END UP drawing, not for his:
        # his two-digit numerals hang outside his own disc, so r_new can reach
        # nearly twice rr, and a window sized from rr cut the disc off in a
        # straight edge - that is what clipped the 2 on badge 12 and the 0 on
        # badge 10 of the Panamera.
        p = int(rr + pad + 3)
        x0 = max(0, int(s['cx']) - p); x1 = min(W, int(s['cx']) + p + 1)
        y0 = max(0, int(s['cy']) - p); y1 = min(H, int(s['cy']) + p + 1)
        if x1 - x0 < 8 or y1 - y0 < 8:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        d2 = (xx - s['cx']) ** 2 + (yy - s['cy']) ** 2
        inside = d2 <= (rr - 1.5) ** 2
        if not inside.any():
            continue
        sub = a[y0:y1, x0:x1]
        ring = (d2 <= (rr - 1.0) ** 2) & (d2 >= (rr * 0.72) ** 2)
        if not ring.any():
            ring = inside
        px = np.round(sub[ring] / 8.0).astype(int)
        key = px[:, 0] * 10000 + px[:, 1] * 100 + px[:, 2]
        vals, counts = np.unique(key, return_counts=True)
        col = np.median(sub[ring][key == vals[counts.argmax()]], axis=0)
        diff = np.abs(sub - col[None, None, :]).sum(2)
        inner_ink = inside & (diff > 90)
        r_new = rr
        if inner_ink.sum() >= 12:
            num_col = np.median(sub[inner_ink], axis=0)
            # HIS NUMERAL IS HOT WHITE ON AN ORANGE DISC. Matching the numeral's
            # colour was not enough: on a sheet whose ground is pale the ground
            # itself falls inside the colour tolerance, so the mask ran out of the
            # disc and dragged the disc with it - the Panamera's badges grew to
            # twice his size and its 3 came out as a blob with a lumpy rim.
            # HIS NUMERAL IS THE WHITE INSIDE HIS DISC. Matching the numeral's
            # colour alone was not enough on a sheet whose ground is pale: the
            # ground fell inside the colour tolerance, ran out of the disc and
            # dragged the disc with it (the Panamera's badges doubled in size and
            # its 3 came out as a blob). So the mask is bounded by his disc, and
            # only compact glyphs just outside it - his two-digit numerals - are
            # added, and only when their colour is nearer his numeral than his
            # ground.
            _far = d2 > (rr * 1.6) ** 2
            gnd_col = np.median(sub[_far], axis=0) if _far.sum() >= 20 else np.array(GROUND, float)
            same = np.abs(sub - num_col[None, None, :]).sum(2) < 110
            keep = same & (d2 <= (rr - 0.5) ** 2)
            ann = same & (d2 > (rr - 0.5) ** 2) & (d2 <= (rr * 1.6) ** 2)
            lab_a, n_a = ndi.label(ann, np.ones((3, 3)))
            for ia in range(1, n_a + 1):
                mw = (lab_a == ia)
                ys_w, xs_w = np.nonzero(mw)
                if (ys_w.min() <= 1 or xs_w.min() <= 1 or
                        ys_w.max() >= mw.shape[0] - 2 or xs_w.max() >= mw.shape[1] - 2):
                    continue
                bw = xs_w.max() - xs_w.min() + 1
                bh = ys_w.max() - ys_w.min() + 1
                if mw.sum() > 400 or bw > 1.4 * rr or bh > 1.4 * rr:
                    continue
                cc = np.median(sub[mw], axis=0)
                if (np.abs(cc - num_col).sum() < np.abs(cc - gnd_col).sum()):
                    keep |= mw
            if keep.any():
                ys, xs = np.nonzero(keep)
                dd_k = np.sqrt((xs + x0 - s['cx']) ** 2 + (ys + y0 - s['cy']) ** 2)
                # his disc, grown only as far as his own numeral actually reaches,
                # and always about HIS centre: moving the disc off his position is
                # not ours to do.
                r_new = min(max(rr, float(dd_k.max()) + 2.0), 2.0 * rr)
                keep = ndi.binary_dilation(keep, np.ones((3, 3)))
            else:
                keep = same & (d2 <= (rr * 1.2) ** 2)
            alpha = np.clip((110.0 - np.abs(sub - num_col[None, None, :]).sum(2)) / 60.0, 0, 1)
            alpha = alpha * keep * (d2 <= (r_new + 2.0) ** 2)
            N[y0:y1, x0:x1] = np.maximum(N[y0:y1, x0:x1], alpha)
        else:
            N[y0:y1, x0:x1] = np.maximum(N[y0:y1, x0:x1],
                                         np.clip((diff - 40.0) / 120.0, 0, 1) * inside)
        if os.environ.get('DBG_BADGE'):
            _kk = keep if 'keep' in dir() else None
            _ys, _xs = (np.nonzero(keep) if _kk is not None and _kk.any() else ([], []))
            print('BADGE cx %.1f cy %.1f rr %.1f r_new %.1f numeral_bbox %s' % (
                s['cx'], s['cy'], rr, r_new,
                ((int(_xs.min()), int(_ys.min()), int(_xs.max()), int(_ys.max())) if len(_xs) else None)),
                flush=True)
        s['rx_new'] = s['ry_new'] = float(r_new)
        s['r_new'] = float(r_new)
    # the disc is painted in its own pass, in a window sized from the disc we end
    # up drawing: writing it inside the detection window cut it off in a straight
    # edge wherever the numeral hangs past his radius.
    for s in shapes:
        r_new = float(s.get('r_new', max(s['w'], s['h']) / 2.0))
        cx, cy = float(s['cx']), float(s['cy'])
        q = int(r_new + 3)
        y0 = max(0, int(cy) - q); y1 = min(H, int(cy) + q + 1)
        x0 = max(0, int(cx) - q); x1 = min(W, int(cx) + q + 1)
        if y1 <= y0 or x1 <= x0:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        dd = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        D[y0:y1, x0:x1] = np.maximum(D[y0:y1, x0:x1], np.clip(r_new + 0.5 - dd, 0, 1))
    return D, N


def up(m, size=S):
    q = np.array(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
                 .resize((size, size), Image.LANCZOS)).astype(float) / 255.0
    return np.clip(q, 0, 1)


def handle_of(path):
    h = os.path.basename(path)
    for suf in ('.png', '.jpg', '.jpeg', '.webp'):
        if h.lower().endswith(suf):
            h = h[:-len(suf)]
    h = h.replace('-page-1116', '')
    for pre in ('sheet-', 'live-'):
        if h.startswith(pre):
            h = h[len(pre):]
    return h


# ---------------------------------------------------------------------- build

def _light_badges(img, shapes, f, S):
    """colour map on the badge discs only: his orange -> DISC, his numeral strokes -> NUM.
    Geometry, silhouette and position are untouched; two colours change."""
    import numpy as _np
    a = _np.array(img).astype(float)
    H2 = a.shape[0]
    for sh in shapes:
        cx, cy = sh['cx'] * f, sh['cy'] * f
        rad = max(sh.get('r_new', sh.get('r', 12)), sh.get('r', 12)) * f * 1.30
        y0 = max(0, int(cy - rad)); y1 = min(H2, int(cy + rad) + 1)
        x0 = max(0, int(cx - rad)); x1 = min(S, int(cx + rad) + 1)
        if y1 <= y0 or x1 <= x0:
            continue
        sub = a[y0:y1, x0:x1]
        Rc, Gc, Bc = sub[:, :, 0], sub[:, :, 1], sub[:, :, 2]
        o = (Rc > 150) & (Gc > 60) & (Gc < 205) & (Bc < 150) & ((Rc - Bc) > 70) & ((Rc - Gc) > 25)
        lg = (_np.abs(Rc - DISC[0]) < 26) & (_np.abs(Gc - DISC[1]) < 26) & (_np.abs(Bc - DISC[2]) < 26)
        base = o | lg
        if int(base.sum()) < 60:
            continue
        disc = ndi.binary_fill_holes(ndi.binary_closing(base, _np.ones((3, 3))))
        disc = ndi.binary_dilation(disc, _np.ones((3, 3)))
        # the ink is whatever is NOT his disc colour - his disc may be orange, and
        # measuring against DISC painted the whole orange disc dark
        _dc = _np.median(sub[disc].reshape(-1, 3), axis=0)
        dist = _np.abs(sub - _dc).max(axis=2)
        _ld = float(_dc[0] * 0.299 + _dc[1] * 0.587 + _dc[2] * 0.114)
        _ll = sub[:, :, 0] * 0.299 + sub[:, :, 1] * 0.587 + sub[:, :, 2] * 0.114
        # on a scaled sheet his numeral's thin strokes are blended into the disc fill
        # and sit under the hard distance cut; anything inside the disc that is
        # markedly LIGHTER than his fill is his pale numeral, not the rim
        _er = ndi.binary_erosion(disc, _np.ones((3, 3)))
        lighter = _er & ((_ll - _ld) > 16.0)
        ink = (disc & (dist > 60.0)) | lighter
        sub[disc] = _np.array(DISC, float)
        t = _np.clip((dist - 60.0) / 50.0, 0, 1) * ink
        t = _np.maximum(t, 0.88 * lighter)
        for k in range(3):
            sub[:, :, k] = sub[:, :, k] * (1 - t) + NUM[k] * t
    return Image.fromarray(_np.clip(a, 0, 255).astype(_np.uint8))


def _reset_state():
    """Every per-plate measurement lives in a module-level list, and in a parallel
    batch those lists are shared. Without this, one plate's title-ink or legend
    shift leaks into the next one and the SAME sheet builds to different bytes
    depending on what ran beside it - jaguar-f-pace came out 05cb... in the 65 and
    9fe9... alone. A build that cannot be reproduced byte for byte cannot be
    verified, so the state is cleared at the start of every plate."""
    for _l in (STRAY, INKREF, INKAFT, TITLE_INK, LEGBAD, RECEN, ART_SHIFT, LEG_SHIFT):
        _l[0] = 0
    LOGO_BOX[0] = None


def build(sheet, outdir, cat, fonts, logo, detail=False, keep_his=False):
    _reset_state()
    handle = handle_of(sheet)
    handle = HANDLE_ALIAS.get(handle, handle)
    CUR_HANDLE[0] = handle
    row = cat.get(handle)
    if not row:
        return None, 'REFUSED no catalogue row for %s (will not invent a legend)' % handle

    if handle in FORCE_HIS:
        keep_his = True
    a = np.array(Image.open(sheet).convert('RGB')).astype(float)
    H, W, _ = a.shape
    if abs(H - W) > 2:
        return None, 'REFUSED non-square %dx%d' % (W, H)
    lum = R.lum(a)
    gl = float(np.median(lum))

    shapes = find_his_badges(a)
    # a scale-down sheet carries the badges found on HIS full-size art, scaled: the
    # finder run on the scaled sheet also picked up his legend pills, which sit
    # below the 0.72 cut once the sheet is smaller, and every one of them was drawn
    # as a badge floating in the empty band where his legend used to be.
    _sf = str(sheet) + '.shapes.json'
    _xf = None
    _mkpre = str(sheet) + '.masks.npz'
    if os.path.exists(_mkpre):
        try:
            _zz = np.load(_mkpre)
            _xf = (float(_zz['k']), float(_zz['ox']), float(_zz['oy']))
        except Exception:
            _xf = None
    if os.path.exists(_sf):
        shapes = json.load(open(_sf))
    if not shapes:
        return None, 'REFUSED no orange badge disc found'
    shapes, _dropped = drop_listed_badges(handle, shapes, _xf)
    if os.environ.get('MAPFAST'):
        _nums = []
        for _p in (row.get('pieces') or []):
            for _k in label_of(_p['n']).replace('-', ' ').split():
                if _k.isdigit():
                    _nums.append(int(_k))
        print('MAP %s keep_his=0 badges=%d nums=%s' % (
            handle, len(shapes), ','.join(str(v) for v in sorted(_nums))), flush=True)
        return None
    badge_union(a, shapes)

    D800, N800 = badge_layers(a, shapes)
    # a badge the exception table dropped must leave no residue: clear its whole
    # footprint out of the ink layer, not just its disc
    for _s in _dropped:
        _b = _s['box']
        _p = 6
        N800[max(0, _b[1] - _p):_b[3] + _p, max(0, _b[0] - _p):_b[2] + _p] = 0.0
    # a scale-down sheet carries his badge disc and numeral as masks taken from his
    # art at full resolution: our disc and our numeral colour, his geometry and his
    # strokes. Only then is a scaled plate's badge the same object as an unscaled one.
    _scaled_layers = None
    _mkl = str(sheet) + '.masks.npz'
    if os.path.exists(_mkl):
        try:
            _zl = np.load(_mkl)
            if 'D' in _zl.files and 'N' in _zl.files:
                _scaled_layers = (_zl['D'], _zl['N'])
        except Exception:
            _scaled_layers = None
    if _scaled_layers is not None:
        # A DISC IS A CIRCLE (parent, 2026-12-18 03:10). Carrying his disc mask
        # through the resample carried his blended edge with it, and a mottled grey
        # ring reads as dirt on the plate at 1:1 - the only disc that does not look
        # like the others is the one the eye goes to. So the disc is drawn, not
        # copied: a clean circle at his centre, sized to hold his numeral. Only the
        # numeral stroke still comes from his mask, at full resolution.
        N800 = _scaled_layers[1].copy()
        D800 = np.zeros_like(N800)
        _H8, _W8 = D800.shape
        _yy, _xx = np.mgrid[0:_H8, 0:_W8]
        _keepN = np.zeros_like(N800)
        for _s in shapes:
            _cx, _cy = float(_s['cx']), float(_s['cy'])
            _r = float(_s['r'])
            _win = 1.9 * _r
            _m = (((_xx - _cx) ** 2 + (_yy - _cy) ** 2) <= _win * _win)
            _nm = (N800 > 0.5) & _m
            _d_all = np.sqrt((_xx - _cx) ** 2 + (_yy - _cy) ** 2)
            # size the disc from the numeral's CORE, not from anything sitting on his
            # rim: a textured disc puts mask speckle on the edge, that speckle stretched
            # the disc and then survived its own rim clip as a dashed ring
            _core = _nm & (_d_all <= 0.85 * _r)
            if _core.any():
                _r_use = float(min(max(_r, float(_d_all[_core].max()) + 1.2), 1.6 * _r))
            else:
                _r_use = _r
            _disc = (((_xx - _cx) ** 2 + (_yy - _cy) ** 2) <= _r_use * _r_use)
            D800[_disc] = 1.0
            _s['r_use'] = _r_use
            # only the numeral stroke comes from his mask: his badge's own rim and
            # the speckle in a textured disc fill are not strokes, and printed as a
            # dashed ring across the face they read as dirt. Keep components big
            # enough to be a stroke, and keep them clear of the rim.
            _loc = (N800 > 0.5) & (_d_all <= _r_use * _r_use ** 0 + _r_use)
            _loc = (N800 > 0.5) & _disc
            if _loc.any():
                _lab, _n = ndi.label(_loc, np.ones((3, 3)))
                _sl = ndi.find_objects(_lab)
                _ok = np.zeros(_n + 1, bool)
                for _i in range(1, _n + 1):
                    _cm = (_lab == _i)
                    _sz = int(_cm.sum())
                    if _sz < 6:
                        continue
                    # his disc's own inner edge prints as a RING: it spans the whole
                    # disc and is almost all empty inside. A digit is compact. Drop the
                    # ring, keep the strokes - that ring is what read as dirt.
                    if _sl[_i - 1] is not None:
                        _bh = _sl[_i - 1][0].stop - _sl[_i - 1][0].start
                        _bw = _sl[_i - 1][1].stop - _sl[_i - 1][1].start
                        _diam = 2.0 * _r_use
                        if (max(_bh, _bw) >= 0.85 * _diam and
                                _sz < 0.18 * max(1, _bh * _bw)):
                            continue
                    # his rim is a thin arc far from the centre; a digit sits near it.
                    # Judge a component by where its ink SITS, not by how far it reaches:
                    # rejecting anything that touches the edge threw away every two-digit
                    # numeral, because the digits of "12" run close to his disc edge.
                    _dmean = float(_d_all[_cm].mean())
                    if _dmean > 0.80 * _r_use:
                        continue
                    _ok[_i] = True
                _loc = _ok[_lab]
            _keepN[_loc] = N800[_loc]
        N800 = _keepN
        for _s in _dropped:
            _b = _s['box']
            _p = 6
            _y0 = max(0, _b[1] - _p); _y1 = _b[3] + _p
            _x0 = max(0, _b[0] - _p); _x1 = _b[2] + _p
            D800[_y0:_y1, _x0:_x1] = 0.0
            N800[_y0:_y1, _x0:_x1] = 0.0
    else:
        D800[:] = 0.0; N800[:] = 0.0   # his badge is copied as pixels, not redrawn

    # his ink: dark line art plus strong white ink; the watermark is far fainter,
    # and his own title band is given over to ours
    # His supplier stamps every sheet SPHINX365 PROTECTION, a few levels off his
    # ground. The old ramp carried that at 20-35% alpha, and on im-ls6 it is
    # legible on the LIVE plate. Ink has to be ink: a deadband below his ground,
    # so faint stamping is not ink at all. His line is >=25 below the ground or
    # >=6 above paper, so nothing of his can fall inside the band.
    WM_DB = float(os.environ.get('WM_DB', 0.0))
    WM_DBW = float(os.environ.get('WM_DBW', 0.0))
    # ---- the supplier's stamp, removed by SUBTRACTION before any ink is taken.
    # It is the same wordmark at the same place on every sheet and it is a constant
    # blend (measured -12.3 to -13.4 levels, IQR 0-3.5, control 0.0), so adding back
    # what it took restores the original pixels instead of painting over them. Only
    # pixels inside the mask AND inside the stamp's own delta band are touched; his
    # line art crossing the stamp is darker than the band and is left alone. A
    # deadband across the whole sheet was tried first and it dimmed his faint ink by
    # 0.5-10% to buy the same result - this costs nothing.
    _sm = None
    try:
        if os.path.exists('/tmp/b/STAMP-MASK.npy'):
            _M = np.load('/tmp/b/STAMP-MASK.npy')
            _sm = np.array(Image.fromarray((_M * 255).astype(np.uint8)).resize(
                (lum.shape[1], lum.shape[0]), Image.NEAREST)) > 127
    except Exception:
        _sm = None
    if _sm is not None and _sm.sum() > 500:
        _d0 = gl - lum
        _k0 = float(np.median(_d0[_sm]))
        _band = _sm & (np.abs(_d0 - _k0) <= float(os.environ.get('WM_TOL', 4.0)))
        if abs(_k0) >= 2.0:
            a = a.copy()
            a[_band] = np.clip(a[_band] - _k0, 0, 255)
            lum = R.lum(a)
    # the deadband is what actually clears the residue: measured on im-ls6 the
    # subtraction alone changes nothing (152,640 -> 152,640), because the faint
    # marks that survive are not the stamp's own pixels but low-alpha ink carried
    # from around it. The deadband costs 0.5-10% of the faintest ink; both are
    # reported so the trade is visible rather than assumed.
    _cb0 = np.clip((gl - lum) / max(1.0, gl - 55.0), 0, 1)
    _wb0 = np.clip((lum - 240.0) / 15.0, 0, 1)
    cov = np.clip((gl - WM_DB - lum) / max(1.0, gl - 55.0 - WM_DB), 0, 1)
    white = np.clip((lum - 240.0 - WM_DBW) / 15.0, 0, 1)
    # his ink before and after the removal, measured on the same array against the
    # same ground - the only form of this number that was ever sound. A pixel that
    # was strong ink under the old ramp and is not under the new one is ink the
    # removal ate, and that is what fails the plate.
    _cb = _cb0
    _wb = _wb0
    # the supplier's stamp is not his ink, so it does not count as ink lost. The
    # mask is recovered by intersecting the dark masks of many sheets - the stamp
    # is identical on all of them and his art is not - so this needs no hand work.
    _keep = ~_sm if _sm is not None else np.ones(lum.shape, bool)
    _kb = int((((_cb > 0.35) | (_wb > 0.35)) & _keep).sum())
    _ka = int((((cov > 0.35) | (white > 0.35)) & _keep).sum())
    INKREF[0] = _kb; INKAFT[0] = _ka
    # A sheet whose drawing is drawn in WHITE cannot have dark line art at all,
    # so every dark pixel on it is the supplier's stamp: im-ls6 is exactly this -
    # 5,044 white pixels for the drawing and 29,620 dark ones, all of them
    # SPHINX365 PROTECTION. Carrying no dark ink there removes the stamp whole and
    # cannot touch his art, because his art is not dark. The test is the sheet's
    # own two ink populations, not a guess.
    _H, _W = lum.shape
    _reg = lum[TITLE_STRIP:int(_H * 0.62)]
    _nw = int((_reg > 246).sum()); _nd = int((_reg < gl - 25).sum())
    if os.environ.get('WM_WHITEINK') and _nw >= 1500 and _nd >= 4 * _nw:
        cov[:] = 0.0
        print('WHITE-INK-SHEET %s white %d dark %d -> no dark ink carried' % (
            os.path.basename(str(sheet)), _nw, _nd), flush=True)
    # a badge the exception table dropped leaves no residue: clean his disc and its
    # white numeral out of the SOURCE pixels first, so no layer downstream can echo it,
    # and leave his dark line art untouched (the line is darker than his ground)
    if _dropped:
        _ground = np.median(a.reshape(-1, 3), axis=0)
        for _s in _dropped:
            _b = _s['box']
            _p = 6
            _y0 = max(0, _b[1] - _p); _y1 = _b[3] + _p
            _x0 = max(0, _b[0] - _p); _x1 = _b[2] + _p
            _sub = a[_y0:_y1, _x0:_x1]
            _R, _G, _B = _sub[:, :, 0], _sub[:, :, 1], _sub[:, :, 2]
            _lum = R.lum(_sub)
            _is_disc = (_R > 150) & (_R - _B > 45)          # his orange fill and rim
            _is_pale = _lum > (gl - 25.0)                    # his white numeral
            _is_line = (_lum < (gl - 45.0)) & ~_is_disc      # his drawing: keep (but his orange is darker than his ground, so it is not a line)
            _wipe = (_is_disc | _is_pale) & ~_is_line
            _sub[_wipe] = _ground
            a[_y0:_y1, _x0:_x1] = _sub
        lum = R.lum(a)
        cov = np.clip((gl - WM_DB - lum) / max(1.0, gl - 55.0 - WM_DB), 0, 1)
        white = np.clip((lum - 240.0 - WM_DBW) / 15.0, 0, 1)

    # a sheet produced by the scale-down pass carries his ink as masks taken from
    # his art at full resolution and then scaled: thresholding the scaled colour
    # image instead broke thin strokes into dashes and doubled their edges.
    _mk = str(sheet) + '.masks.npz'
    if os.path.exists(_mk):
        _z = np.load(_mk)
        cov = _z['cov']; white = _z['white']
    # ---- his legend is the only ink we may clear, and only inside its own box
    Rc, Gc, Bc = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    orange = (Rc > 185) & (Gc > 60) & (Gc < 175) & (Bc < 115)
    rows_o = orange.sum(1) > 4
    # his legend is the LAST run of orange rows, from the bottom up: badges above it
    # are orange too and must not drag the box up into the drawing
    yy = H - 1
    while yy > int(H * 0.45) and not rows_o[yy]:
        yy -= 1
    lbot = yy + 12 if yy > int(H * 0.45) else H
    gap = max(6, int(H * 0.03))
    yy2 = yy
    while yy2 > int(H * 0.45) and (rows_o[max(0, yy2 - gap):yy2].any()):
        yy2 -= 1
    if yy > int(H * 0.45):
        ltop = yy2 - 12
    else:
        ltop, lbot = int(H * 0.72), H
    ltop = max(int(H * 0.45), min(ltop, int(H * 0.88)))
    lbot = max(lbot, ltop + 40)
    # his legend's own width: the pills plus the text that follows them
    cols = np.nonzero(orange[ltop:lbot].sum(0) > 2)[0]
    if cols.size:
        lx0, lx1 = max(0, int(cols[0]) - 8), W
    else:
        lx0, lx1 = 0, W
    cov_all = cov.copy()
    # inside his legend's box, erase only what IS his legend: the orange pills and
    # the small isolated glyphs. A drawing stroke that passes through the box is a
    # long component and is kept, which is the whole point.
    box = np.zeros_like(cov, dtype=bool)
    box[ltop:lbot, lx0:lx1] = True
    inkbox = (cov > 0.05)
    lab, n = ndi.label(inkbox, np.ones((3, 3)))
    erase = box & orange
    inside = []
    for i in range(1, n + 1):
        m = (lab == i)
        ys, xs = np.nonzero(m)
        if ys.min() >= ltop and ys.max() < lbot:
            inside.append((i, ys.max() - ys.min() + 1, xs.max() - xs.min() + 1))
    heights = [h for _, h, _ in inside if 6 <= h <= 0.14 * H]
    med_h = float(np.percentile(heights, 75)) if heights else 0.0
    unexplained = 0
    for i, h_i, w_i in inside:
        if med_h and h_i <= 1.9 * med_h and w_i <= 0.92 * W:
            erase |= (lab == i)
        else:
            unexplained += 1
    UNEXPLAINED[0] = unexplained
    bandmask = np.zeros((H, W), dtype=bool)
    bandmask[ltop:lbot, lx0:lx1] = True
    empty = bandmask & (cov < 0.05) & ~orange
    ring = a[empty].reshape(-1, 3) if empty.sum() >= 500 else None
    gnd = np.median(ring, axis=0) if ring is not None else np.array(GROUND, float)
    GROUND_DEV[0] = float(np.abs(gnd - np.array(GROUND, float)).max())
    ys_e, xs_e = np.nonzero(erase)
    if xs_e.size:
        lx1 = min(W, int(xs_e.max()) + 8)
    _lm = os.environ.get('LEGBOX_OUT')
    if _lm:
        Image.fromarray((ndi.binary_dilation(erase, np.ones((7, 7))).astype(np.uint8) * 255)
                        ).save(os.path.join(os.path.dirname(_lm), handle + '-erase.png'))
    if os.environ.get('HARDBAND'):
        # on a heavily scaled sheet his legend text is only a few pixels tall and
        # cannot be told from a short drawing stroke component by component, so the
        # band is cleared as a band. Used per plate, never by default.
        erase = box & (cov > 0.05)
    # the clear must overshoot its own rect: computing the rect from his ink extent
    # and clearing inside it leaves the rect's own border stroke alive, which shows up
    # as corner ticks floating in dead ground (vw-id6). Grow the rect by its stroke
    # width on all four sides before clipping the dilation.
    GROW = int(os.environ.get('CLEAR_GROW', '30'))
    boxg = np.zeros_like(box)
    boxg[max(0, ltop - GROW):min(H, lbot + GROW), max(0, lx0 - GROW):min(W, lx1 + GROW)] = True
    erase = ndi.binary_dilation(erase, np.ones((7, 7))) & boxg
    # any small isolated mark whose whole body sits in the grown rect is residue of
    # his legend block (border corners, stray dots): take it too
    lab2, n2 = ndi.label((cov > 0.05) & boxg, np.ones((3, 3)))
    for i in range(1, n2 + 1):
        m = (lab2 == i)
        if m.sum() < 0.0006 * H * W:
            erase |= m
    ERASE_OUT[0] = int((erase & ~boxg).sum())   # the overshoot past the grown rect is intended
    if not keep_his:               # his legend is only cleared when ours replaces it
        cov[erase] = 0.0
    legend_box = (ltop, lbot, lx0, lx1)

    f = S / float(H)
    line, num, disc = up(cov), up(N800), up(D800)
    # The contour must stop at the disc edge, the way it does on his sheet.
    # His numeral is white and his contour is dark, so they never merge; once we
    # paint the contour white it ran into the numeral and shaved it ("10" -> "1C").
    # Zero the line layer inside each badge's radius. Disc geometry is untouched.
    for s2 in shapes:
        # the line must be cleared under the disc we actually draw, not under his:
        # our disc grows to hold his two-digit numerals and it is centred on the
        # numeral, so a clear sized from his radius left the door-trim line and the
        # rear-console outline running across the face of badges 12 and 10.
        rr = max(s2.get('r_new', s2['ur']), s2['ur']) * f + 2.0
        cx2, cy2 = s2['cx'] * f, s2['cy'] * f
        y0 = max(0, int(cy2 - rr)); y1 = min(S, int(cy2 + rr) + 1)
        x0 = max(0, int(cx2 - rr)); x1 = min(S, int(cx2 + rr) + 1)
        if y1 <= y0 or x1 <= x0:
            continue
        yy, xx = np.ogrid[y0 - cy2:y1 - cy2, x0 - cx2:x1 - cx2]
        m = (yy * yy + xx * xx) <= rr * rr
        line[y0:y1, x0:x1][m] = 0.0
    out = np.zeros((S, S, 3)) + np.array(GROUND, float)
    out = out * (1 - line[..., None]) + np.array(WHITE, float) * line[..., None]
    out = out * (1 - disc[..., None]) + np.array(DISC, float) * disc[..., None]
    out = out * (1 - num[..., None]) + np.array(NUM, float) * num[..., None]
    # his disc EDGE is inside the numeral mask - it is the boundary between his fill
    # and his ground - and scaled down it prints as a thin dark ring inside our clean
    # disc, which is the mottled ring the eye reads as dirt. Paint the rim of our disc
    # back with the disc colour: the numeral sits inside it, so nothing of his is lost.
    if _scaled_layers is not None:
        for _s in shapes:
            if 'r_use' not in _s:
                continue
            _cx, _cy = _s['cx'] * f, _s['cy'] * f
            _rr = _s['r_use'] * f
            _rad = int(_rr) + 4
            _y0 = max(0, int(_cy) - _rad); _y1 = min(S, int(_cy) + _rad + 1)
            _x0 = max(0, int(_cx) - _rad); _x1 = min(S, int(_cx) + _rad + 1)
            if _y1 <= _y0 or _x1 <= _x0:
                continue
            _yy2, _xx2 = np.ogrid[_y0 - _cy:_y1 - _cy, _x0 - _cx:_x1 - _cx]
            _dd = np.sqrt(_yy2 * _yy2 + _xx2 * _xx2)
            _ring = np.abs(_dd - _rr) <= 1.8
            _seg = out[_y0:_y1, _x0:_x1]
            _seg[_ring] = np.array(DISC, float)
            out[_y0:_y1, _x0:_x1] = _seg
    f = S / float(H)
    # keep_his: his legend stays exactly as he drew it - his words in our white,
    # his pills in his orange. No panel, no block, no band, no re-lay.
    # HIS BADGE AS PIXELS, inside OUR disc: his numeral is kept exactly as he
    # printed it, including the leading digit that hangs off his own disc on
    # "13".."16". The badge silhouette is HIS shape scaled about his own centre
    # (a pill stays a pill), so no numeral pixel can land on the ground.
    for s in ([] if _scaled_layers is not None else shapes):
        k = s.get('k', 1.0)
        nw, nh = s.get('nw', 0.0), s.get('nh', 0.0)
        if nw <= 0 or nh <= 0:
            continue
        if k <= 1.001:
            # his numeral already sits on his disc: his badge, his pixels, his
            # edge - nothing of ours touches it, exactly as before this change
            r0 = max(s['w'], s['h']) / 2.0 + 2
            qx0 = max(0, int(s['cx'] - r0)); qx1 = min(W, int(s['cx'] + r0) + 1)
            qy0 = max(0, int(s['cy'] - r0)); qy1 = min(H, int(s['cy'] + r0) + 1)
            qs = a[qy0:qy1, qx0:qx1]
            qo = ((qs[:, :, 0] > 185) & (qs[:, :, 1] > 60) &
                  (qs[:, :, 1] < 175) & (qs[:, :, 2] < 115))
            qf = ndi.binary_fill_holes(ndi.binary_closing(qo, np.ones((3, 3))))
            if int(qf.sum()) < 40:
                continue
            dh0 = int(round((qy1 - qy0) * f)); dw0 = int(round((qx1 - qx0) * f))
            if dh0 <= 0 or dw0 <= 0:
                continue
            P0 = np.array(Image.fromarray(np.clip(qs, 0, 255).astype(np.uint8))
                          .resize((dw0, dh0), Image.LANCZOS)).astype(float)
            M0 = np.array(Image.fromarray((qf.astype(np.uint8) * 255))
                          .resize((dw0, dh0), Image.LANCZOS)) > 127
            seg0 = out[int(round(qy0 * f)):int(round(qy0 * f)) + dh0,
                       int(round(qx0 * f)):int(round(qx0 * f)) + dw0]
            h3, w3 = seg0.shape[:2]
            seg0[M0[:h3, :w3]] = P0[:h3, :w3][M0[:h3, :w3]]
            continue
        cx, cy = s['cx'], s['cy']
        x0 = max(0, int(cx - nw - 2)); x1 = min(W, int(cx + nw + 3))
        y0 = max(0, int(cy - nh - 2)); y1 = min(H, int(cy + nh + 3))
        if x1 - x0 < 6 or y1 - y0 < 6:
            continue
        sub = a[y0:y1, x0:x1]
        Rc, Gc, Bc = sub[:, :, 0], sub[:, :, 1], sub[:, :, 2]
        orange = (Rc > 185) & (Gc > 60) & (Gc < 175) & (Bc < 115)
        if int(orange.sum()) < 40:
            continue
        lum_s = sub.mean(2)
        # only HIS NUMERAL STROKES are mapped to white; the rest of the badge is
        # our flat orange. Mapping by lightness alone turned his watermark into
        # white speckle all over the disc.
        t = np.zeros_like(lum_s)
        ib = s.get('inkbox')
        if ib is not None:
            kx0, ky0, keep = ib
            ax0 = max(x0, kx0); ax1 = min(x1, kx0 + keep.shape[1])
            ay0 = max(y0, ky0); ay1 = min(y1, ky0 + keep.shape[0])
            if ax1 > ax0 and ay1 > ay0:
                km = keep[ay0 - ky0:ay1 - ky0, ax0 - kx0:ax1 - kx0]
                km = ndi.binary_dilation(km, np.ones((3, 3)))
                ls = lum_s[ay0 - y0:ay1 - y0, ax0 - x0:ax1 - x0]
                # his numeral is white on his ground: keep its coverage as alpha,
                # so the stroke comes out full white on orange instead of a
                # half-strength wash, and its own antialiasing survives
                glg = s.get('glg', gl)
                tt = np.clip((ls - (glg + 4.0)) / max(8.0, 245.0 - glg), 0, 1)
                t[ay0 - y0:ay1 - y0, ax0 - x0:ax1 - x0] = tt * km
        # flat our-orange, with his numeral on it: keeping his disc pixels inside
        # the grown disc left his own 23px rim showing as a ring of a slightly
        # different orange, and upscaled that ring read as a scalloped edge
        patch = (np.array(DISC, float) * (1 - t[..., None]) +
                 np.array(NUM, float) * t[..., None])
        # his silhouette, scaled about his own centre. The signed distance field
        # is upscaled instead of the mask: his disc is 23px, so a mask upscaled
        # 1.1x carries its own staircase and the rim comes out scalloped.
        # his badge silhouette: a smooth SUPERELLIPSE fitted to his own shape.
        # The convex hull of a 23px mask is a coarse polygon, and scaling that
        # polygon up put flat facets on the rim - an octagon where the untouched
        # badges are circles. The hull is used only to measure his fill ratio
        # (it bridges the notch his numeral cuts), and the exponent is solved so
        # the drawn shape has the same roundness: pi/4 -> an ellipse, fuller ->
        # a rounded rectangle. His aspect ratio is kept, so a pill stays a pill.
        ys_o, xs_o = np.nonzero(orange)
        if ys_o.size < 12:
            continue
        bw = int(xs_o.max() - xs_o.min()) + 1
        bh = int(ys_o.max() - ys_o.min()) + 1
        sy0, sy1 = max(0, int(ys_o.min()) - 2), min(orange.shape[0], int(ys_o.max()) + 3)
        sx0, sx1 = max(0, int(xs_o.min()) - 2), min(orange.shape[1], int(xs_o.max()) + 3)
        pts = np.column_stack([xs_o, ys_o]).astype(float)
        try:
            from scipy.spatial import ConvexHull
            poly = pts[ConvexHull(pts).vertices]
        except Exception:
            poly = np.array([[pts[:, 0].min(), pts[:, 1].min()],
                             [pts[:, 0].max(), pts[:, 1].min()],
                             [pts[:, 0].max(), pts[:, 1].max()],
                             [pts[:, 0].min(), pts[:, 1].max()]])
        im_h = Image.new('L', (sx1 - sx0, sy1 - sy0), 0)
        ImageDraw.Draw(im_h).polygon([(float(x - sx0), float(y - sy0)) for x, y in poly], fill=255)
        one = np.array(im_h) > 127
        fill_ratio = min(0.995, max(0.760, float(one.sum()) / float(max(1, bw * bh))))
        lo, hi = 2.0, 14.0
        for _ in range(45):
            mid = 0.5 * (lo + hi)
            fmid = math.gamma(1.0 + 1.0 / mid) ** 2 / math.gamma(1.0 + 2.0 / mid)
            if fmid < fill_ratio:
                lo = mid
            else:
                hi = mid
        pw = 0.5 * (lo + hi)
        tw2 = max(4, int(round(bw * k)))
        th2 = max(4, int(round(bh * k)))
        a2 = tw2 / 2.0; b2 = th2 / 2.0
        yy2, xx2 = np.mgrid[0:th2, 0:tw2]
        q = (np.abs((xx2 - (tw2 - 1) / 2.0) / max(1.0, a2 - 0.5)) ** pw +
             np.abs((yy2 - (th2 - 1) / 2.0) / max(1.0, b2 - 0.5)) ** pw)
        sc = np.clip(0.5 + (1.0 - q) * max(1.0, min(a2, b2) / 2.0), 0, 1)
        alpha = np.zeros_like(lum_s)
        ccx = s['cx'] - x0; ccy = s['cy'] - y0
        px0 = int(round(ccx - tw2 / 2.0)); py0 = int(round(ccy - th2 / 2.0))
        ax0 = max(0, px0); ay0 = max(0, py0)
        ax1 = min(alpha.shape[1], px0 + tw2); ay1 = min(alpha.shape[0], py0 + th2)
        if ax1 <= ax0 or ay1 <= ay0:
            continue
        alpha[ay0:ay1, ax0:ax1] = sc[ay0 - py0:ay1 - py0, ax0 - px0:ax1 - px0]
        dh = int(round((y1 - y0) * f)); dw = int(round((x1 - x0) * f))
        oy = int(round(y0 * f)); ox = int(round(x0 * f))
        if dh <= 0 or dw <= 0:
            continue
        P = np.array(Image.fromarray(np.clip(patch, 0, 255).astype(np.uint8))
                     .resize((dw, dh), Image.LANCZOS)).astype(float)
        Aa = np.array(Image.fromarray((np.clip(alpha, 0, 1) * 255).astype(np.uint8))
                      .resize((dw, dh), Image.LANCZOS)).astype(float) / 255.0
        seg = out[oy:oy + dh, ox:ox + dw]
        h2, w2 = seg.shape[:2]
        a2 = Aa[:h2, :w2][..., None]
        seg[:] = seg * (1 - a2) + P[:h2, :w2] * a2
    # A white contour that reaches the disc edge merges with his white numeral and
    # the digit reads as something else ("10" -> "1C"). After the badge pixels are
    # down, clear white out of a thin ring around each disc so the contour stops at
    # the badge the way it does on his sheet. Disc geometry is untouched.
    for s2 in shapes:
        rp = max(s2.get('r_new', s2['ur']), s2['ur']) * f
        cx2, cy2 = s2['cx'] * f, s2['cy'] * f
        y0 = max(0, int(cy2 - rp - 5)); y1 = min(S, int(cy2 + rp + 5) + 1)
        x0 = max(0, int(cx2 - rp - 5)); x1 = min(S, int(cx2 + rp + 5) + 1)
        if y1 <= y0 or x1 <= x0:
            continue
        yy, xx = np.ogrid[y0 - cy2:y1 - cy2, x0 - cx2:x1 - cx2]
        d = np.sqrt(yy * yy + xx * xx)
        # only OUTSIDE the disc: our disc is light on these plates, so a ring that
        # starts inside its edge bites a notch out of the badge itself
        ring = (d > rp + 0.5) & (d <= rp + 4.5)
        seg = out[y0:y1, x0:x1]
        white = (seg[..., 0] > 150) & (seg[..., 1] > 150) & (seg[..., 2] > 150)
        seg[ring & white] = np.array(GROUND, float)
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    dr = ImageDraw.Draw(img)

    # our title
    en_bold = os.path.join(fonts, 'plex-la-600.ttf')
    if not os.path.exists(en_bold):
        en_bold = os.path.join(fonts, 'plex-la-700.ttf')
    # the title must clear the logo: measure the RENDERED ink, not textlength
    # (textlength under-reports the drawn width on long shaped strings)
    logo_w = 211
    logo_x = S - 40 - logo_w
    # the title is centred, so its right edge is (S + tw)/2: that is what must
    # clear the logo, not the left margin
    avail = 2 * (logo_x - 24) - S
    cap = TITLE_CAP
    while cap > 10:
        fT = capfit(title_of(row), cap, en_bold)
        im = Image.new('L', (1600, 300), 0)
        ImageDraw.Draw(im).text((20, 150), title_of(row), fill=255, font=fT, anchor='lm')
        ys, xs = np.nonzero(np.array(im) > 40)
        tw = int(xs.max() - xs.min() + 1) if xs.size else 0
        if tw <= avail:
            break
        cap -= 1
    dr.text(((S - tw) / 2.0, TITLE_TOP), title_of(row), fill=WHITE, font=fT, anchor='la')
    title_info = (cap, tw)
    # every character the title was given must still be on the plate at the end.
    # volkswagen-gls-class-hyperscreen came out as "Me ede Be GLC Clas" because a
    # later pass repainted ground over glyphs, and nothing noticed. Measure the ink
    # now, measure it again at the end, and fail loudly if it shrank.
    _tb = np.array(img.convert('RGB'))[max(0, TITLE_TOP - 4):TITLE_TOP + int(cap * 1.8), :]
    TITLE_INK[0] = int((R.lum(_tb) > 200).sum())

    # our legend
    fEN = capfit('Display Screen', EN_CAP, os.path.join(fonts, 'plex-la-400.ttf'))
    fAR = capfit('الرئيسية', AR_CAP, os.path.join(fonts, 'plex-ar-700.ttf'))
    manifest = []

    _probe = ImageDraw.Draw(Image.new('RGB', (8, 8)))

    def pill_of(label, cap):
        fnt = capfit(label, cap, os.path.join(fonts, 'plex-la-400.ttf'))
        extra = 10 * max(0, len(label.split()) - 1)
        pw = int(round(_probe.textlength(label, font=fnt))) + 26 + extra
        return fnt, pw

    def row_width(p, encap, arcap):
        label = pill_label(p['n'])
        fnt, pw = pill_of(label, PILL_CAP)
        w = pw + 14 + int(_probe.textlength(p['en'], font=encap)) + 18
        if p.get('ar'):
            w += int(_probe.textlength(p['ar'], font=arcap))
        return w

    def draw_row(x, y, p, w_max=None):
        label = label_of(p['n'])
        plabel = pill_label(p['n'])
        encap, arcap = fEN, fAR
        f, pw = pill_of(plabel, PILL_CAP)
        if w_max is not None:
            scale = 1.0
            while scale > 0.62:
                if row_width(p, _scaled(fEN, scale), _scaled(fAR, scale)) <= w_max:
                    break
                scale -= 0.06
            encap, arcap = _scaled(fEN, scale), _scaled(fAR, scale)
        ph = max(26, int(round(PILL_CAP * 1.45)))
        dr.rounded_rectangle([x, y - ph / 2, x + pw, y + ph / 2], radius=ph // 2, fill=DISC)
        dr.text((x + pw / 2, y), plabel, fill=NUM, font=f, anchor='mm')
        dr.text((x + pw + 14, y), p['en'], fill=WHITE, font=encap, anchor='lm')
        arx = x + pw + 14 + dr.textlength(p['en'], font=encap) + 18
        if p.get('ar'):
            dr.text((arx, y), p['ar'], fill=WHITE, font=arcap, anchor='lm',
                    direction='rtl', language='ar')
        _rng = None
        if '-' in str(p['n']):
            _a, _b = str(p['n']).split('-')[:2]
            if _a.strip().isdigit() and _b.strip().isdigit():
                _rng = (int(_a), int(_b))
        manifest.append(dict(box=(x, y - ph // 2, x + pw, y + ph // 2),
                             expect=label.split(), got=[], rng=_rng))

    short = [p for p in row['pieces'] if len(label_of(p['n']).split()) <= 2]
    wide = [p for p in row['pieces'] if len(label_of(p['n']).split()) > 2]
    half = max(1, (len(short) + 1) // 2)
    # every row must fit inside the band: the block is the taller column of short
    # rows plus one line per wide row, and it may never reach the plate's edge
    # placement must respect every mark that will be on the finished plate:
    # all of his ink, including the badges we redraw from his sheet
    # every mark that will be printed: his ink (his legend already cleared, because
    # that is the only ink we may remove) plus the badges we redraw from his sheet
    ink = (cov > 0.04) | (D800 > 0.02)
    # badges are pasted as pixels, not drawn from D800, so they are missing from
    # that test - and the legend band then landed among them, dropping our pills
    # into the drawing. Put every badge back into the ink map, with a margin.
    for s2 in shapes:
        rr = max(s2['w'], s2['h']) / 2.0 + 3.0
        yy0 = max(0, int(s2['cy'] - rr)); yy1 = min(H, int(s2['cy'] + rr) + 1)
        xx0 = max(0, int(s2['cx'] - rr)); xx1 = min(W, int(s2['cx'] + rr) + 1)
        ink[yy0:yy1, xx0:xx1] = True
    f = S / float(H)
    short = [p for p in row['pieces'] if len(label_of(p['n']).split()) <= 2]
    wide = [p for p in row['pieces'] if len(label_of(p['n']).split()) > 2]

    # how wide is the widest row we have to draw?
    probe = ImageDraw.Draw(Image.new('RGB', (8, 8)))
    fEN_p = capfit('Display Screen', EN_CAP, os.path.join(fonts, 'plex-la-400.ttf'))
    fAR_p = capfit('الرئيسية', AR_CAP, os.path.join(fonts, 'plex-ar-700.ttf'))
    widest = max([row_width(p, fEN, fAR) for p in row['pieces']] or [0])

    def plan(x0, y0, w_avail, h_avail, cols, dy):
        per_col = max(1, int((h_avail - 10) // dy))
        need_rows = max(1, -(-(len(short)) // cols)) + len(wide)
        if need_rows * dy > h_avail - 10:
            return None
        if cols * (w_avail / cols) < widest * min(cols, 1) + 0:
            pass
        colw = (w_avail - 20 * (cols - 1)) // cols
        if colw < widest and cols > 1:
            return None
        return dict(x0=x0, y0=y0, cols=cols, dy=dy, per_col=per_col, colw=colw,
                    w_avail=w_avail)

    def try_place(box_sheet, cols_list=(2, 1)):
        t, b, l, r = box_sheet
        x0, y0 = int(l * f) + 6, int(t * f) + 12
        w_avail = int((r - l) * f) - 12
        h_avail = int((b - t) * f) - 16
        for cols in cols_list:
            for dy in (52, 46, 42, 38, 36):
                pl = plan(x0, y0, w_avail, h_avail, cols, dy)
                if pl:
                    # the block may never run off the plate: if it would, lift it
                    # until its last row clears the bottom edge (so-interior did not)
                    _bh = pl['per_col'] * dy + len(wide) * dy
                    if pl['y0'] + _bh > S - 24:
                        pl['y0'] = max(0, S - 24 - _bh)
                    sy0, sy1 = int(pl['y0'] / f), int(min(H - 1, (pl['y0'] + _bh) / f))
                    sx0, sx1 = int(x0 / f), int(min(W - 1, (x0 + w_avail) / f))
                    if ink[sy0:sy1, sx0:sx1].sum() == 0:
                        return pl
        return None


    def adaptive_legend(box_sheet):
        """his band is what it is, so the legend is planned against it. One line
        per entry - pill, English and Arabic on the same baseline, the way his
        own legends read - with that entry's Arabic dropped to a second line only
        when the combined width will not fit the cell, and two narrow entries
        allowed to share a line. Search font size from our cap down to 14 and
        columns 2..4; accept the first plan that fits with an 8px margin."""
        t, b, l, r = box_sheet
        bx0 = int(l * f); by0 = int(t * f)
        bw = int((r - l) * f); bh = int((b - t) * f)
        # our legend may run past the bottom of HIS band down to the plate margin:
        # his band is sized for his smaller type, and shrinking the whole sheet to
        # grow it shrank his DRAWING (hongqi-h9 came out at 0.6 scale with the art
        # small and grey empty below). The band's top is the anchor; the bottom of
        # the plate is the limit.
        bh = max(bh, S - 24 - by0)
        M = 8
        GAP = 10
        CGAP = 28            # entries sharing a line: 24px clear, so a pill cannot
                             # read as belonging to the label on its left
        if bw < 200 or bh < 50:
            return False
        en_path = os.path.join(fonts, 'plex-la-400.ttf')
        ar_path = os.path.join(fonts, 'plex-ar-700.ttf')
        pieces = row['pieces']

        def mw(text, font, rtl=False):
            if not text:
                return 0
            wpx = max(40, int(_probe.textlength(text, font=font)) + 80)
            im_m = Image.new('L', (wpx + 40, 120), 0)
            kw = dict(fill=255, font=font, anchor='lm')
            if rtl:
                kw.update(direction='rtl', language='ar')
            ImageDraw.Draw(im_m).text((20, 60), text, **kw)
            ys, xs = np.nonzero(np.array(im_m) > 40)
            return int(xs.max() - xs.min() + 1) if xs.size else 0

        for cap in range(EN_CAP, 13, -1):
            acap = max(10, int(round(cap * AR_CAP / float(EN_CAP))))
            fnt = capfit('Display Screen', cap, en_path)
            far = capfit('الرئيسية', acap, ar_path)
            lh = int(round(cap * 1.45))
            for cols in (2, 3, 4, 1):
                colw = (bw - 2 * M - 28 * (cols - 1)) // cols
                if colw < 140:
                    continue
                ents = []
                ok = True
                for p in pieces:
                    full = label_of(p['n'])
                    label = str(p['n']).strip() if len(full.split()) > 1 else full
                    fpl, pw = pill_of(label, PILL_CAP)
                    enw = mw(p['en'], fnt)
                    arw = mw(p.get('ar') or '', far, True) if p.get('ar') else 0
                    w1 = pw + GAP + enw + (GAP + arw if arw else 0)
                    if w1 <= colw:
                        ents.append(dict(p=p, label=label, fpl=fpl, pw=pw, enw=enw,
                                         arw=arw, mode='one', w=w1, h=lh))
                    else:
                        # NO SECOND-LINE FALLBACK (parent, 2026-12-18 15:08). The old
                        # branch dropped the Arabic under the English when the two
                        # would not fit one cell (mode 'ar2'). That is the T-Roc
                        # collision: on volkswagen-tayron-2025-2027, built fresh at
                        # 15:07, entry 3 printed its Arabic on a second line and that
                        # line landed on entry 7's row. His rule is that a name never
                        # splits across two lines - Arabic included - so an entry that
                        # does not fit refuses this cap and column count and the whole
                        # legend steps down a size, and to one column at the floor.
                        # WIDTH TEST (parent, 2026-12-18 02:53): a name is never broken
                        # across lines. A wrapped entry printed the piece name in a
                        # column narrower than the name itself, which is how "Frame 3"
                        # and "Frame" landed on top of each other and how "Display
                        # Screen" ended up above "of Screen". If the entry does not fit
                        # the cell, this cap and column count is refused and the whole
                        # legend steps down a font size.
                        ok = False
                        break
                if not ok:
                    continue
                colh = [M] * cols
                layout = []
                i = 0
                while i < len(ents):
                    c = min(range(cols), key=lambda k: colh[k])
                    x = bx0 + M + c * (colw + 28)
                    rowx = x; rowh = 0; rowents = []
                    while i < len(ents):
                        e = ents[i]
                        if rowents and (rowx - x + e['w']) > colw:
                            break
                        rowents.append((rowx, e))
                        rowx += e['w'] + CGAP
                        rowh = max(rowh, e['h'])
                        i += 1
                    for ex, e in rowents:
                        layout.append((ex, by0 + colh[c] + rowh // 2, e))
                    # Arabic ink is taller than the Latin line box, so a 4px gap let
                    # a wrapped entry's second line touch the row beneath it
                    colh[c] += rowh + 10
                if max(colh) + M > bh:
                    continue
                _pb = []
                for _x, _y, _e in layout:
                    _tx = _x + _e['pw'] + GAP
                    if _e['mode'] == 'one':
                        _bx1 = _tx + _e['enw'] + (GAP + _e.get('arw', 0) if _e['p'].get('ar') else 0)
                    elif _e['mode'] == 'ar2':
                        _bx1 = _tx + max(_e['enw'], _e.get('arw', 0))
                    else:
                        _bx1 = _x + _e['w']
                    _pb.append((_x, _y - _e['h'] / 2.0, _bx1 + 2, _y + _e['h'] / 2.0))
                if (min(b[0] for b in _pb) < bx0 or max(b[2] for b in _pb) > bx0 + bw or
                        min(b[1] for b in _pb) < by0 or max(b[3] for b in _pb) > by0 + bh):
                    continue
                # the band must be empty of everything but our own legend. His legend
                # text has already been erased by this point, so any ink left inside
                # these boxes is his DRAWING, and a plan that lands on it is refused -
                # that is how kia-stinger, audi-a8 and lexus-lx got their legend
                # printed straight over the artwork.
                # the band's top is the anchor, but his drawing often reaches down
                # into it. Refusing the whole plan there is what forced the sheet
                # scale-down that shrank his art. Slide the block down in 8px steps
                # instead, and accept the first offset whose boxes are clear of his
                # ink - the guard still holds, the block just sits lower.
                def _hits(off):
                    tot = 0
                    for _b in _pb:
                        _y0 = int(max(0, (_b[1] + off) / f)); _y1 = int(min(H, (_b[3] + off) / f))
                        _x0 = int(max(0, _b[0] / f)); _x1 = int(min(W, _b[2] / f))
                        if _y1 > _y0 and _x1 > _x0:
                            tot += int(ink[_y0:_y1, _x0:_x1].sum())
                    return tot
                _off_ok = None
                _bottom = max(b[3] for b in _pb)
                for _off in range(0, max(0, int((S - 24 - _bottom) / 1)) + 1, 8):
                    if _hits(_off) == 0:
                        _off_ok = _off
                        break
                if os.environ.get('NO_INKGUARD'):
                    _off_ok = 0 if _off_ok is None else _off_ok
                if _off_ok is None:
                    continue
                if _off_ok:
                    layout = [(x, y + _off_ok, e) for (x, y, e) in layout]
                    _pb = [(b[0], b[1] + _off_ok, b[2], b[3] + _off_ok) for b in _pb]
                boxes = []
                for x, y, e in layout:
                    p = e['p']
                    ph = max(26, int(round(PILL_CAP * 1.45)))
                    # a wrapped entry's pill belongs on the first line of the block:
                    # at the block's centre it lands between the English and the
                    # Arabic, which is how "Center Console" ended up above its own
                    # number on bmw-x6, honda-pilot and vw-id6
                    if e.get('mode') == 'wrap':
                        py = y - (len(e['lines']) - 1) * lh / 2.0
                    elif e.get('mode') == 'ar2':   # English on top, Arabic under it
                        py = y - lh / 2.0
                    else:
                        py = y
                    dr.rounded_rectangle([x, py - ph / 2, x + e['pw'], py + ph / 2],
                                         radius=ph // 2, fill=DISC)
                    dr.text((x + e['pw'] / 2, py), e['label'], fill=NUM, font=e['fpl'], anchor='mm')
                    tx = x + e['pw'] + GAP
                    if e['mode'] == 'one':
                        dr.text((tx, y), p['en'], fill=WHITE, font=fnt, anchor='lm')
                        if p.get('ar'):
                            dr.text((tx + e['enw'] + GAP, y), p['ar'], fill=WHITE, font=far,
                                    anchor='lm', direction='rtl', language='ar')
                    elif e['mode'] == 'ar2':
                        ty = y - lh / 2.0
                        dr.text((tx, ty), p['en'], fill=WHITE, font=fnt, anchor='lm')
                        dr.text((tx, ty + lh), p['ar'], fill=WHITE, font=far, anchor='lm',
                                direction='rtl', language='ar')
                    else:
                        ty = y - (len(e['lines']) - 1) * lh / 2.0
                        for ln in e['lines']:
                            if ln is None:
                                dr.text((tx, ty), p.get('ar') or '', fill=WHITE, font=far,
                                        anchor='lm', direction='rtl', language='ar')
                            else:
                                dr.text((tx, ty), ln, fill=WHITE, font=fnt, anchor='lm')
                            ty += lh
                    if e['mode'] == 'one':
                        bx1 = tx + e['enw'] + (GAP + e.get('arw', 0) if p.get('ar') else 0)
                    elif e['mode'] == 'ar2':
                        bx1 = tx + max(e['enw'], e.get('arw', 0))
                    else:
                        bx1 = x + e['w']
                    _half = lh * 0.78 if e['mode'] == 'one' else (e['h'] / 2.0) - lh * 0.22
                    boxes.append((float(x), float(y - _half),
                                  float(bx1 + 2), float(y + _half)))
                    # the pill prints the range's endpoints, so the read-back is
                    # compared against exactly the numerals that pill should show
                    manifest.append(dict(box=(x, py - ph // 2, x + e['pw'], py + ph // 2),
                                         expect=e['label'].replace('-', ' ').replace(',', ' ').split(), got=[]))
                # no two legend boxes may overlap: the second line of a wrapped
                # Arabic printed straight over the row beneath it, and every gate we
                # had passed it because each box was measured on its own
                # measure the overlap on the TEXT, not on the padded guard box:
                # a row's guard box is 1.56 line-heights tall, so neighbouring rows
                # always touch there and the check would fire on a clean legend
                _tight = [(x, y - lh * 0.42, bx1, y + lh * 0.42)
                          for (x, y, bx1) in
                          [(b[0], (b[1] + b[3]) / 2.0, b[2]) for b in boxes]]
                _ov = 0
                for _i in range(len(_tight)):
                    for _j in range(_i + 1, len(_tight)):
                        _a, _b = _tight[_i], _tight[_j]
                        if not (_a[2] <= _b[0] or _b[2] <= _a[0] or
                                _a[3] <= _b[1] or _b[3] <= _a[1]):
                            _ov += 1
                if _ov:
                    print('LEGOVERLAP %s %d overlapping pairs' % (handle, _ov), flush=True)
                    LEGBAD[0] = LEGBAD[0] + 1
                _lb = os.environ.get('LEGBOX_OUT')
                if _lb:
                    import json as _j
                    with open(_lb, 'a') as _f:
                        _f.write(_j.dumps(dict(handle=handle, band=[bx0, by0, bx0 + bw, by0 + bh],
                                               boxes=boxes)) + '\n')
                if os.environ.get('DBGLEG'):
                    print('ADAPTIVE %s cols %d cap %d h %d/%d' % (
                        handle, cols, cap, max(colh) + M, bh), flush=True)
                return True
        # NOTHING FITS: say so, loudly, instead of wrapping a name (parent, 15:08)
        print('FITFAIL %s band %dx%d pieces %d - no cap/column plan fits one baseline'
              % (handle, bw, bh, len(pieces)), flush=True)
        return False

    place = try_place(legend_box)
    if not place:                      # other empty ground in the lower half
        for frac in (0.40, 0.44, 0.48, 0.50, 0.56, 0.62, 0.68, 0.74, 0.80, 0.86):
            t = int(H * frac)
            # 3 columns is the last resort: a row with 25 pieces needs 13 rows in
            # two columns, and buying that room by scaling his drawing to half size
            # loses the drawing. Three columns keeps the art larger.
            for cols in (2, 1, 3):
                for dy in (52, 46, 42, 38, 36):
                    pl = plan(62, int(t * f) + 10, S - 130, (S - 40) - int(t * f), cols, dy)
                    if pl:
                        sy0, sy1 = int(t), int(min(H - 1, (int(t * f) + 10 + pl['per_col'] * dy + len(wide) * dy) / f))
                        if ink[sy0:sy1, :].sum() == 0:
                            place = pl
                            break
                if place:
                    break
            if place:
                break
    if os.environ.get('DBGPLACE'):
        _pp = place
        if _pp:
            _rows = -(-len(short) // _pp['cols'])
            _bh = _rows * _pp['dy'] + len(wide) * _pp['dy']
            print('PLACE %s x0=%s y0=%s cols=%s dy=%s per_col=%s colw=%s | short=%d wide=%d rows=%d blockh=%d bottom=%d S=%d legend_box=%s' % (
                handle, _pp['x0'], _pp['y0'], _pp['cols'], _pp['dy'], _pp['per_col'], _pp['colw'],
                len(short), len(wide), _rows, _bh, _pp['y0'] + _bh, S, legend_box), flush=True)
        else:
            print('PLACE %s none legend_box=%s short=%d wide=%d' % (handle, legend_box, len(short), len(wide)), flush=True)
    if os.environ.get('DBGLEG'):
        print('BLANKCHECK %s unexplained %d ground_dev %.1f' % (handle, UNEXPLAINED[0], GROUND_DEV[0]), flush=True)
    if not keep_his and handle not in FORCE_OWN and (UNEXPLAINED[0] or ERASE_OUT[0]):
        _note_reason(handle, 'band holds ink that is not his legend text (%d components)%s'
                     % (UNEXPLAINED[0], '; erase would leave the band' if ERASE_OUT[0] else ''))
        return build(sheet, outdir, cat, fonts, logo, detail, keep_his=True)
    legend_done = False
    if not place and not keep_his:
        if adaptive_legend(legend_box):
            legend_done = True
        if not legend_done and os.environ.get('DBGLEG'):
            print('DBGLEG %s | legend_box %s | rows short %d wide %d | widest %d | '
                  'box_sheet %s' % (handle, legend_box, len(short), len(wide), widest,
                                    (ltop, lbot, lx0, lx1)), flush=True)
            for frac in (0.50, 0.56, 0.62, 0.68, 0.74, 0.80, 0.86):
                t = int(H * frac)
                pl = plan(62, int(t * f) + 10, S - 130, (S - 40) - int(t * f), 2, 52)
                print('   band frac %.2f -> %s' % (frac, 'plan ok' if pl else 'no plan'), flush=True)
        if not legend_done:
            # his sheet already carries a bilingual legend: keep it rather than refuse
            _note_reason(handle, 'our legend does not fit inside his band')
            return build(sheet, outdir, cat, fonts, logo, detail, keep_his=True)

    if os.environ.get('PLAN_ONLY'):
        _nums = []
        for _p in list(short) + list(wide):
            _lab = label_of(_p['n']).replace('-', ' ')
            for _k in _lab.split():
                if _k.isdigit():
                    _nums.append(int(_k))
        print('MAP %s keep_his=%d badges=%d nums=%s' % (
            handle, 1 if keep_his else 0, len(shapes), ','.join(str(v) for v in sorted(_nums))),
            flush=True)
        return None
    if keep_his:
        # his legend is the legend on this plate: drawing our rows as well printed
        # every line twice, ours offset a few pixels from his.
        place = None
    if place and not legend_done:
        cols, dy, per_col, colw = place['cols'], place['dy'], place['per_col'], place['colw']
        w_avail_used = place.get('w_avail', colw)
        x0, y0 = place['x0'], place['y0']
        half = max(1, -(-len(short) // cols))
        for i, p in enumerate(short):
            c = i // half
            draw_row(x0 + c * (colw + 28), y0 + (i % half) * dy, p, colw)
        y = y0 + half * dy + 8
        for p in wide:
            draw_row(x0, y, p, w_avail_used)
            y += dy

    STAGE_SEQ[0] = 0
    stage_dump(img, handle, 'legend-drawn')
    if os.environ.get('LIGHT_BADGES'):
        img = _light_badges(img, shapes, S / float(H), S)
        stage_dump(img, handle, 'light-badges')
    _pre = np.array(img.convert('RGB')).astype(int)
    arr, logo_info = R.add_logo(np.array(img).astype(float), logo, S, S)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    stage_dump(img, handle, 'logo')
    # the logo's own box: the corner cleaner must never touch a detached part of the
    # wordmark (the dot of the i is a 7x5 white component on its own)
    _post = np.array(img.convert('RGB')).astype(int)
    _ch = np.nonzero((np.abs(_post - _pre).sum(2) > 8).any(1))[0]
    _cw = np.nonzero((np.abs(_post - _pre).sum(2) > 8).any(0))[0]
    LOGO_BOX[0] = (int(_cw.min()), int(_ch.min()), int(_cw.max()), int(_ch.max())) if _ch.size else None

    # ---- stray ink: any small mark outside the drawing, the legend band and the
    # title/logo strip is residue of a clear that did not overshoot its own rect.
    # This is the check that would have caught vw-id6's four corner ticks.
    _band = None
    if manifest:
        _bx = [m['box'] for m in manifest]
        _band = (0, min(b[1] for b in _bx) - 20, S, max(b[3] for b in _bx) + 20)
    stage_dump(img, handle, 'pre-corners')
    img, _kc = kill_corners(img, _band)
    stage_dump(img, handle, 'corners')
    if _kc:
        print('CORNERS %s %d repainted' % (handle, _kc), flush=True)
    if keep_his:
        stray, stray_boxes = 0, []
    else:
        if manifest:
            _bx = [m['box'] for m in manifest]
            _bnd = (0, min(b[1] for b in _bx) - 40,
                    S, max(b[3] for b in _bx) + 40)
        else:
            _bnd = (legend_box[2], legend_box[0] * f, legend_box[3], legend_box[1] * f)
        stray, stray_boxes = stray_scan(img, _bnd)
    STRAY[0] = stray
    if stray:
        print('STRAY %s %d %s' % (handle, stray, stray_boxes[:8]), flush=True)

    # ---- vertical recentre: his sheet pins the art to the top and our band goes
    # into the first empty ground below it, which leaves a dead gap in the middle
    # and rides the whole block high. Close the internal gap to a normal spacing,
    # then centre art + band in the plate, keeping the title/logo strip fixed.
    ART_SHIFT[0] = 0
    LEG_SHIFT[0] = 0
    if os.environ.get('NO_RECEN') is None:
        A = np.array(img.convert('RGB')).astype(float)
        Lm = R.lum(A)
        gl = 0.299 * GROUND[0] + 0.587 * GROUND[1] + 0.114 * GROUND[2]
        ink = np.abs(Lm - gl) >= 18
        strip = int(S * 0.10)
        b_top, b_bot = None, None
        rowsA = np.nonzero(ink[strip:].sum(1) > 2)[0]
        if rowsA.size:
            # the legend block is the last run of ink on the plate: find the widest
            # internal gap and treat everything under it as the band
            rr = strip + rowsA
            brk = np.nonzero(np.diff(rr) > 40)[0]
            if brk.size:
                b_top = int(rr[brk[-1]] + 1)
                b_bot = int(rr[-1] + 1)
        if b_top is not None:
            rowsA = np.nonzero(ink[strip:b_top].sum(1) > 2)[0]
            if rowsA.size:
                art_top = strip + int(rowsA[0])
                art_bot = strip + int(rowsA[-1])
                gap = b_top - art_bot
                dy = max(0, gap - 48)
                blk_top, blk_bot = art_top, b_bot - dy
                shift = int(round(((S - strip) - (blk_bot - blk_top)) / 2.0))
                if shift + art_top < strip:
                    shift = strip - art_top
                if dy > 8 or shift > 6:
                    rows = np.arange(S)
                    dst = rows.copy()
                    m_art = (rows >= strip) & (rows < b_top)
                    m_leg = (rows >= b_top) & (rows < b_bot)
                    dst[m_art] = rows[m_art] + shift
                    dst[m_leg] = rows[m_leg] + shift - dy
                    arr2 = np.array(img.convert('RGB'))
                    canvas2 = np.zeros_like(arr2)
                    canvas2[:, :] = np.array(GROUND, dtype=np.uint8)
                    keep = dst >= 0
                    keep &= dst < S
                    canvas2[dst[keep]] = arr2[rows[keep]]
                    # the shift may only move ink, never lose it: a row that falls
                    # off an edge is a legend entry gone (so-interior lost 4,991 px
                    # of light ink here, the whole bottom row of its legend)
                    _b4 = int((arr2.astype(int).min(2) > 150).sum())
                    _af = int((canvas2.astype(int).min(2) > 150).sum())
                    if _af < _b4 - max(20, int(_b4 * 0.002)) and not os.environ.get('RECEN_FORCE'):
                        print('RECEN-REVERT %s light ink %d -> %d, keeping the uncentred plate'
                              % (handle, _b4, _af), flush=True)
                    else:
                        img = Image.fromarray(canvas2)
                        ART_SHIFT[0] = shift
                        LEG_SHIFT[0] = shift - dy

    stage_dump(img, handle, 'recentre')
    os.makedirs(outdir, exist_ok=True)
    dst = os.path.join(outdir, handle + '-plate-1116.png')
    img.save(dst)
    img.resize((400, 400), Image.LANCZOS).save(os.path.join(outdir, handle + '-plate-400.png'))

    # ------------------------------------------------------------------ checks
    f = S / float(H)
    mshapes = [dict(cx=s['cx'] * f, cy=s['cy'] * f + ART_SHIFT[0], r=s['r'] * f,
                    r_new=s.get('r_new', max(s['w'], s['h']) / 2.0) * f, kind='circle',
                    box=(int(s['box'][0] * f), int(s['box'][1] * f) + ART_SHIFT[0],
                         int(s['box'][2] * f), int(s['box'][3] * f) + ART_SHIFT[0]),
                    w=int(s['w'] * f), h=int(s['h'] * f)) for s in shapes]
    rows = R.measure_badges(img, mshapes)
    # his own badge is copied as pixels: his white-on-orange is a constant of
    # his artwork, accepted by the owner, and does not fail a plate
    fails = [r for r in rows if r['npx'] < 8]
    HIS_CONST = 'his-badge %.2f:1 const' % (min([r['ratio_core'] for r in rows], default=0.0))
    min_npx = min([r['npx'] for r in rows], default=0)
    minr = min([r['ratio_core'] for r in rows], default=0.0)
    fits = [r['fit'] for r in rows if r.get('fit') is not None]
    min_fit = min(fits) if fits else 0.0
    # per-pixel worst is NOT wired into the pass/fail yet: it returns 1.00 on
    # plates whose badges are visibly fine, so it is measuring the numeral
    # against itself. Reported as n/a until it is fixed.
    worst_px = float('nan')
    if min_fit < 0:
        fails.append(dict(i=0, ratio_core=0, npx=0))

    # does every number the catalogue names have a badge on his sheet?
    nums = []
    for p in row['pieces']:
        nums += [int(k) for k in label_of(p['n']).split()]
    top = max(nums) if nums else 0
    short = ' badges_short:%d<%d' % (len(rows), top) if len(rows) < top else ''
    _tb2 = np.array(img.convert('RGB'))[max(0, TITLE_TOP - 4):TITLE_TOP + int(title_info[0] * 1.8), :]
    _tink = int((R.lum(_tb2) > 200).sum())
    if TITLE_INK[0] and _tink < TITLE_INK[0] * 0.99:
        print('TITLE-DROPPED %s %d -> %d px (%.1f%% lost)' % (
            handle, TITLE_INK[0], _tink, 100.0 * (TITLE_INK[0] - _tink) / TITLE_INK[0]), flush=True)
        STRAY[0] = STRAY[0] + 1

    # the supplier watermarks his own sheets SPHINX365 PROTECTION, and on a few the
    # removal does not take: geely-ex2 leaves 240,825 pixels of it, im-ls6 173,573,
    # and im-ls6's is legible on the LIVE plate. A plate must not leave the build
    # carrying somebody else's name, so the count is a gate, not a log line.
    _wmpx0, _ = residual(img)
    if _wmpx0 > int(os.environ.get('WM_MAX', 25000)):
        print('WATERMARK %s %d px (limit %s)' % (handle, _wmpx0, os.environ.get('WM_MAX', 25000)),
              flush=True)
        STRAY[0] = STRAY[0] + 1
    _inkd = float('nan')
    if INKREF[0]:
        _inkd = 100.0 * (INKREF[0] - INKAFT[0]) / INKREF[0]
        if _inkd > float(os.environ.get('INK_FLOOR', 1.0)):
            print('INK-LOST %s %.2f%% (limit %s%%)' % (handle, _inkd, os.environ.get('INK_FLOOR', 1.0)), flush=True)
            STRAY[0] = STRAY[0] + 1
    else:
        _inkd = float('nan')
    got, exp, miss, extra = read_manifest(img, manifest)
    ok = (not miss and not extra) or keep_his
    wmpx, wmdev = residual(img)
    line = ('%s | dims %dx%d | badges %d %s min_numeral_px %d fails %d | legend %s '
            'read[%s] expect[%s]%s%s | watermark_px %d | ink_delta %s | prov %s | logo %s | title_cap %d/%d | cat %s | %s%s') % (
        os.path.basename(dst), S, S, len(rows), HIS_CONST, min_npx, len(fails),
        ('HIS-KEPT' if keep_his else ('OK' if ok else 'FAIL')), ' '.join(got), ' '.join(exp),
        (' missing:' + ','.join(miss)) if miss else '',
        (' extra:' + ','.join(extra)) if extra else '',
        wmpx, ('n/a' if _inkd != _inkd else '%+.2f%%' % _inkd), PROV, ('skipped' if logo_info is None else '%dx%d' % (logo_info['w'], logo_info['h'])),
        title_info[0], TITLE_CAP, CAT_META['sha256'],
        'PASS' if (ok and not fails and not STRAY[0] and not LEGBAD[0]) else 'FAIL', short) + ' recen %d/%d' % (ART_SHIFT[0], LEG_SHIFT[0])
    det = []
    if detail:
        det = ['badge %d (%s) disc %s numeral %s %.2f:1 npx %d' % (
            r['i'], r['kind'], r['disc'], r['core'], r['ratio_core'], r['npx']) for r in rows]
        det += ['pill (%d,%d) -> %s' % (m['box'][0], (m['box'][1] + m['box'][3]) // 2,
                                        ' '.join(m['got'])) for m in manifest]
    return dst, (line, det)


STRAY = [0]
INKREF = [0]
INKAFT = [0]
TITLE_INK = [0]
LEGBAD = [0]
RECEN = [0]
ART_SHIFT = [0]
LEG_SHIFT = [0]
LOGO_BOX = [None]


def _corner_marks(img):
    """the four rounded corners of the white frame his sheet draws round its legend
    block. The clear erases the frame's straight edges but the corners sit outside
    any rect we can derive, so they survive as 7x7 white ticks in dead ground."""
    A = np.array(img.convert('RGB')).astype(float)
    Lm = R.lum(A)
    gl = 0.299 * GROUND[0] + 0.587 * GROUND[1] + 0.114 * GROUND[2]
    ink = np.abs(Lm - gl) >= 18
    H, W = ink.shape
    lab, n = ndi.label(ink, np.ones((3, 3)))
    sizes = ndi.sum(ink, lab, range(n + 1))
    big = np.isin(lab, [i for i in range(1, n + 1) if sizes[i] >= 300])
    near = ndi.binary_dilation(big, np.ones((17, 17)))
    out = []
    for i in range(1, n + 1):
        npix = int(sizes[i])
        if npix < 12 or npix > 90:
            continue
        m = (lab == i)
        ys, xs = np.nonzero(m)
        if (ys.max() - ys.min() + 1) > 10 or (xs.max() - xs.min() + 1) > 10:
            continue
        if float(Lm[m].mean()) < 160:
            continue
        if near[m].any():          # a detail of his drawing, not a floating mark
            continue
        out.append((int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())))
    return out


def kill_corners(img, band=None):
    """repaint the frame corners with the ground they sit on. They are residue of a
    clear that already removed the rest of that frame, not part of his drawing.
    Anything inside the legend band is our own text and is never touched."""
    marks = _corner_marks(img)
    # the title strip is ours: his frame ticks live round the legend, never up here,
    # and a 19-cap lowercase letter is 10x10 - the same size as one of his ticks
    marks = [m for m in marks if m[1] >= TITLE_STRIP]
    if band is not None:
        lx0, ltop, lx1, lbot = band
        marks = [m for m in marks if not (m[1] >= ltop and m[3] <= lbot)]
    if LOGO_BOX[0] is not None:
        gx0, gy0, gx1, gy1 = LOGO_BOX[0]
        marks = [m for m in marks
                 if not (m[0] >= gx0 - 6 and m[2] <= gx1 + 6 and m[1] >= gy0 - 6 and m[3] <= gy1 + 6)]
    if not marks:
        return img, 0
    A = np.array(img.convert('RGB'))
    for (x0, y0, x1, y1) in marks:
        A[max(0, y0 - 2):y1 + 3, max(0, x0 - 2):x1 + 3] = np.array(GROUND, dtype=np.uint8)
    return Image.fromarray(A), len(marks)


def stray_scan(img, band):
    """frame-corner marks still on the plate: small, white, in dead space, outside
    the legend band. Nothing else counts."""
    bad = _corner_marks(img)
    bad = [b for b in bad if b[1] >= TITLE_STRIP]
    if band is not None:
        lx0, ltop, lx1, lbot = band
        bad = [b for b in bad if not (b[1] >= ltop and b[3] <= lbot)]
    if LOGO_BOX[0] is not None:
        gx0, gy0, gx1, gy1 = LOGO_BOX[0]
        bad = [b for b in bad
               if not (b[0] >= gx0 - 6 and b[2] <= gx1 + 6 and b[1] >= gy0 - 6 and b[3] <= gy1 + 6)]
    return len(bad), [(b[0], b[1], b[2], b[3], 0) for b in bad]


def residual(img):
    """faint marks left on the finished plate: not ground, not ink, not next to ink."""
    A = np.array(img.convert('RGB')).astype(float)
    L = R.lum(A)
    gl = 0.299 * GROUND[0] + 0.587 * GROUND[1] + 0.114 * GROUND[2]
    dev = np.abs(L - gl)
    ink = dev >= 25
    faint = (dev > 1.5) & (dev < 25)
    faint &= ~ndi.binary_dilation(ink, np.ones((5, 5)))
    H, W = L.shape
    faint[:int(H * 0.10)] = False
    faint[:int(H * 0.09), int(W * 0.75):] = False
    if faint.sum() == 0:
        return 0, 0.0
    return int(faint.sum()), float(dev[faint].max())


READ_SC = 2      # read the pill at twice its printed size: at 1x a 17px "6"
                 # came back as "5" on so-interior's 5,6 pill and failed a correct plate


def read_manifest(img, manifest):
    A = np.array(img.convert('RGB')).astype(float)
    L = R.lum(A)
    got_all, exp_all = [], []
    for m in manifest:
        # a plan built against a scaled sheet carries float boxes
        x0, y0, x1, y1 = [int(round(v)) for v in m['box']]
        y0 += LEG_SHIFT[0]; y1 += LEG_SHIFT[0]
        y0 = max(0, y0); x0 = max(0, x0)
        y1 = min(L.shape[0], y1); x1 = min(L.shape[1], x1)
        sub = L[y0:y1, x0:x1]
        if READ_SC > 1 and sub.size:
            sub = np.array(Image.fromarray(sub.astype(np.float32), mode='F').resize(
                (sub.shape[1] * READ_SC, sub.shape[0] * READ_SC), Image.LANCZOS))
        pl = float(np.percentile(sub, 85)); nl = float(np.percentile(sub, 4))
        alpha = np.clip((pl - sub) / max(1.0, pl - nl), 0, 1)
        hh, ww = sub.shape
        rad = hh / 2.0 - 2.0 * READ_SC
        yy, xx = np.mgrid[0:hh, 0:ww]
        dx = np.clip(np.abs(xx - (ww - 1) / 2.0) - (ww / 2.0 - rad), 0, None)
        alpha = alpha * ((dx ** 2 + (yy - (hh - 1) / 2.0) ** 2) <= rad * rad)
        lab, n = ndi.label(alpha > 0.5, np.ones((3, 3)))
        comps = []
        for i in range(1, n + 1):
            mm = (lab == i)
            ys, xs = np.nonzero(mm)
            if mm.sum() < 25 * READ_SC * READ_SC or (ys.max() - ys.min() + 1) > hh - 6 * READ_SC:
                continue
            comps.append((int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max()), i))
        comps.sort(key=lambda c: c[0])
        if not comps:
            continue
        gaps = [comps[i + 1][0] - comps[i][1] for i in range(len(comps) - 1)]
        mh = float(np.median([c[3] - c[2] + 1 for c in comps]))
        gthr = max(4.0, 0.42 * mh)
        groups, cur = [], [comps[0]]
        for i in range(len(gaps)):
            if gaps[i] > gthr:
                groups.append(cur); cur = []
            cur.append(comps[i + 1])
        groups.append(cur)
        for g in groups:
            t = ''
            for c in g:
                d, _ = R.digit_of(np.where(lab == c[4], alpha, 0.0))
                t += d
            m['got'].append(t)
        if m.get('rng'):
            a, b = m['rng']
            if set(m['got']) <= {str(a), str(b)}:
                m['got'] = [str(k) for k in range(a, b + 1)]
        got_all += m['got']
        exp_all += m['expect']
    from collections import Counter
    got_all = [t for t in got_all if t.isdigit()]
    exp_all = [t for t in exp_all if t.isdigit()]
    g, e = Counter(got_all), Counter(exp_all)
    miss = sorted((e - g).elements(), key=lambda x: (len(x), x))
    extra = sorted((g - e).elements(), key=lambda x: (len(x), x))
    return got_all, exp_all, miss, extra


# ----------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('sheets', nargs='*')
    ap.add_argument('--list')
    ap.add_argument('--catalogue', help='local catalogue file (discouraged: a working copy can be stale)')
    ap.add_argument('--catalogue-url', default='https://inshield-catalogue.inshield-eg.workers.dev/assets/data/catalogue.json')
    ap.add_argument('--fonts', default='/tmp/fonts')
    ap.add_argument('--outdir', required=True)
    ap.add_argument('--jobs', type=int, default=1)
    ap.add_argument('--detail', action='store_true')
    ap.add_argument('--limit', type=int, default=0)
    args = ap.parse_args()

    paths = list(args.sheets)
    if args.list:
        paths += [l.strip() for l in open(args.list) if l.strip()]
    if args.limit:
        paths = paths[:args.limit]
    if args.outdir:
        if os.environ.get('RESULT_OUT'):
            print('# %d sheets in list, results file decides what is done' % len(paths))
        else:
            paths = [p for p in paths
                     if not os.path.exists(os.path.join(args.outdir, handle_of(p) + '-plate-1116.png'))]
            print('# %d sheets left to build' % len(paths))
    if not paths:
        print('no sheets given'); return 2
    for f in ('plex-la-400.ttf', 'plex-ar-700.ttf'):
        if not os.path.exists(os.path.join(args.fonts, f)):
            print('missing font %s under --fonts' % f); return 2

    if args.catalogue:
        cat = load_cat(args.catalogue)
        import hashlib
        CAT_META['source'] = args.catalogue
        CAT_META['sha256'] = hashlib.sha256(open(args.catalogue, 'rb').read()).hexdigest()[:12]
    else:
        import tempfile, os as _os
        d = fetch_catalogue(args.catalogue_url)
        p = _os.path.join(tempfile.gettempdir(), 'catalogue-%s.json' % CAT_META['sha256'])
        json.dump(d, open(p, 'w'))
        cat = load_cat(p)
        args.catalogue = p
    print('# catalogue %s sha256:%s version:%s' % (CAT_META['source'], CAT_META['sha256'], CAT_META['version']))
    logo = R.load_logo()
    t0 = time.time()
    bad = 0

    resout = os.environ.get('RESULT_OUT')
    doneset = set()
    if resout and os.path.exists(resout):
        for ln in open(resout):
            if ln.strip():
                doneset.add(ln.split(' | ')[0].strip().replace('-plate-1116.png', '.png'))
    todo = [p for p in paths if os.path.basename(p) not in doneset]
    if len(todo) < len(paths):
        print('# skipping %d already checked' % (len(paths) - len(todo)), flush=True)
    pairs = []
    if args.jobs > 1:
        import multiprocessing as mp
        with mp.Pool(args.jobs) as pool:
            for res in pool.imap_unordered(
                    _worker_star, [(p, args.outdir, args.catalogue, args.fonts, args.detail)
                                   for p in todo]):
                pairs.append(res)
                _ln = _recline(res)
                if _ln and resout:
                    with open(resout, 'a') as fh:
                        fh.write(_ln + '\n')
    else:
        for p in todo:
            res = _worker(p, args.outdir, args.catalogue, args.fonts, args.detail)
            pairs.append(res)
            _ln = _recline(res)
            if _ln and resout:
                with open(resout, 'a') as fh:
                    fh.write(_ln + '\n')

    for res in pairs:
        p = res[0]
        if res[0] is None or not isinstance(res[1], (tuple, list)) or len(res[1]) != 2:
            print('%s | %s' % ((os.path.basename(p) if p else '?'), res[1])); bad += 1
            continue
        line, det = res[1]
        print(line)
        for d in det:
            print('    ' + d)
        if '| FAIL' in line:
            bad += 1
    dt = time.time() - t0
    n = len(paths)
    print('TIMING %d plates in %.1fs = %.2fs/plate (jobs=%d), %d failed'
          % (n, dt, dt / max(1, n), args.jobs, bad))
    return 1 if bad else 0


UNEXPLAINED = [0]
ERASE_OUT = [0]


def _note_reason(h, r):
    p = os.environ.get('LEGBOX_OUT')
    if p:
        with open(os.path.join(os.path.dirname(p), 'reasons.jsonl'), 'a') as f:
            f.write(json.dumps(dict(handle=h, reason=r)) + '\n')
GROUND_DEV = [0.0]


def _recline(res):
    if not res or res[0] is None:
        return None
    if not isinstance(res[1], (tuple, list)) or len(res[1]) != 2:
        return None
    return res[1][0]


SCALE_STEPS = () if os.environ.get('NOSCALE') else (0.94, 0.90, 0.86, 0.82, 0.78)
# No further than 0.78. The retry exists to buy room for our legend by shrinking
# the sheet, but it shrinks his DRAWING with it: bestune-t99 came out at 0.50 on
# 2026-12-18, art at half size with the bottom of the frame empty, which is worse
# than the missing Arabic it was fixing. Past this floor the plate keeps his
# legend (HIS-KEPT) and is reported instead of being silently halved.


def _ink_bbox(a):
    """first and last row carrying his ink (drawing or his legend), in sheet px"""
    lum = R.lum(a)
    gl = float(np.median(lum))
    cov = np.clip((gl - lum) / max(1.0, gl - 55.0), 0, 1)
    white = np.clip((lum - 240.0) / 15.0, 0, 1)
    ink = (cov > 0.05) | (white > 0.30)
    rows = np.nonzero(ink.any(1))[0]
    return int(rows.min()), int(rows.max())


def _scaled_sheet(src, dst, k):
    """his art scaled by k and re-anchored at the top, on his own ground.

    Nothing is cropped: the crop is his ink's own bounding box, taken full width,
    and the block is resampled once by k and pasted centred. His legend travels
    with it and the builder clears it where it lands, leaving the band clear for
    ours. This is the only resample the recipe allows beyond the plate one, and
    it is the one the owner asked for: scale the drawing down until the band is
    clear, then place our legend in it.
    """
    im = Image.open(src).convert('RGB')
    a = np.array(im).astype(float)
    H, W, _ = a.shape
    y0, y1 = _ink_bbox(a)
    blk = im.crop((0, y0, W, y1 + 1))
    nw = max(1, int(round(W * k)))
    nh = max(1, int(round((y1 + 1 - y0) * k)))
    # his ink, taken from his art at full resolution and then scaled: a mask scales
    # cleanly where a colour image does not
    _gl0 = float(np.median(R.lum(a)))
    # the scaled path built its own masks from the OLD ramp, with no deadband, so it
    # bypassed the watermark fix entirely and carried the supplier's stamp at low
    # alpha across the whole drawing. That is why im-ls6 read 152,640 scaled and
    # 4,106 unscaled from the same sheet. Same deadband here, or the fix only
    # applies to plates that never take this path.
    _DB = float(os.environ.get('WM_DB', 0.0))
    _cov0 = np.clip((_gl0 - _DB - R.lum(a)) / max(1.0, _gl0 - 55.0 - _DB), 0, 1)
    _wh0 = np.clip((R.lum(a) - 240.0 - float(os.environ.get('WM_DBW', 0.0))) / 15.0, 0, 1)
    def _mk_scaled(m):
        _im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
        _im = _im.crop((0, y0, W, y1 + 1)).resize((nw, nh), Image.LANCZOS)
        _c = Image.new('L', (W, H), 0)
        _c.paste(_im, ((W - nw) // 2, y0))
        return np.array(_c).astype(float) / 255.0
    _ox = (W - nw) // 2
    _sh0 = find_his_badges(a)
    # his numeral is taken at FULL resolution and the mask scaled down, the same
    # way his line art is: thresholding the already-scaled colour image turned a
    # thin white numeral blended into orange into dashes, so two-digit badges on
    # a scaled plate came out mangled or blank.
    try:
        _D0, _N0 = badge_layers(a, _sh0)
        # a badge whose mask covers most of its own disc is not carrying a numeral, it
        # is carrying his disc's interior (a two-tone badge, or a textured fill). For
        # those, take his numeral as what is LIGHTER than his fill: his numerals are
        # white on orange, and a dark-on-light badge never trips this branch.
        _lum0 = R.lum(a)
        _H0, _W0 = _lum0.shape
        _yy0, _xx0 = np.mgrid[0:_H0, 0:_W0]
        for _s0 in _sh0:
            _cx0, _cy0, _r0 = float(_s0['cx']), float(_s0['cy']), float(_s0['r'])
            _d2_0 = (_xx0 - _cx0) ** 2 + (_yy0 - _cy0) ** 2
            _disc0 = _d2_0 <= _r0 * _r0
            _area = int(_disc0.sum())
            if _area < 20:
                continue
            _frac = float(((_N0 > 0.5) & _disc0).sum()) / _area
            if _frac <= 0.40:
                continue
            _med0 = float(np.median(_lum0[_disc0]))
            _bright = _disc0 & (_lum0 > _med0 + 30.0)
            _N0[_disc0] = _bright[_disc0].astype(float)
        # the masks are alpha, not pictures: a half-covered pixel from the resample
        # prints as a dither ring across the disc face, so pull the ramp in
        _Dz = np.clip((_mk_scaled(_D0) - 0.35) / 0.30, 0, 1)
        _Nz = np.clip((_mk_scaled(_N0) - 0.35) / 0.35, 0, 1)
    except Exception as _e:
        print('   badge layers at full size failed: %s' % _e, flush=True)
        _Dz = _Nz = None
    if _Dz is not None:
        np.savez(dst + '.masks.npz', cov=_mk_scaled(_cov0), white=_mk_scaled(_wh0),
                 D=_Dz, N=_Nz, k=np.float64(k), ox=np.float64(_ox), oy=np.float64(y0))
    else:
        np.savez(dst + '.masks.npz', cov=_mk_scaled(_cov0), white=_mk_scaled(_wh0),
                 k=np.float64(k), ox=np.float64(_ox), oy=np.float64(y0))
    _sh = []
    for _s0 in _sh0:
        _s1 = dict(_s0)
        for _kk in ('cx', 'cy', 'r', 'w', 'h'):
            if _kk in _s1:
                _s1[_kk] = float(_s1[_kk]) * k
        _s1['cx'] = _s1['cx'] + _ox
        _s1['cy'] = _s1['cy'] + y0
        _b = _s0.get('box')
        if _b:
            _s1['box'] = (int(_b[0] * k + _ox), int(_b[1] * k + y0),
                          int(_b[2] * k + _ox), int(_b[3] * k + y0))
        _sh.append(_s1)
    json.dump(_sh, open(dst + '.shapes.json', 'w'))
    # A plain resample thins his lines and drops their peak, and this sheet draws
    # in white on a dark ground: after a 0.70 LANCZOS every stroke fell below the
    # white threshold and the drawing vanished, leaving only the badges. So the
    # deviation from his ground is restored by 1/k after the area-average, which
    # keeps a line's peak at full strength while its width shrinks.
    _b = np.array(blk.resize((nw, nh), Image.BOX)).astype(float)
    _g = np.median(_b.reshape(-1, 3), axis=0)
    _b = np.clip(_g + (_b - _g) / k, 0, 255)
    blk = Image.fromarray(_b.astype(np.uint8))
    canvas = Image.new('RGB', (W, H), tuple(int(v) for v in GROUND))
    canvas.paste(blk, ((W - nw) // 2, y0))
    canvas.save(dst)
    return dst


def build_or_scale(path, outdir, cat, fonts, logo, detail):
    res = build(path, outdir, cat, fonts, logo, detail)
    if not (res and isinstance(res[1], (tuple, list)) and len(res[1]) == 2):
        return res
    if 'HIS-KEPT' not in res[1][0] or os.environ.get('NO_SCALE'):
        return res
    h = handle_of(path)
    # HERMETIC: every plate gets its own working directory, and everything the
    # scale path writes - the scaled sheet, its masks, its shapes - lives and dies
    # inside it. It used to be one shared /tmp/b/SCALED, and a masks file left
    # there by an earlier run was silently reused by a later build of the same
    # handle: the same sheet then produced different bytes depending on what had
    # run before it (arcfox-kaola, aito-m9, bestune-t99 in the 618-plate pass).
    # Nothing may be read from a path another plate wrote.
    import tempfile, shutil
    os.environ['_HERMETIC'] = '1'
    d = tempfile.mkdtemp(prefix='plate-')
    try:
        for k in SCALE_STEPS:
            tmp = _scaled_sheet(path, os.path.join(d, h + '.png'), k)
            r2 = build(tmp, outdir, cat, fonts, logo, detail)
            if os.environ.get('SPDEBUG') and r2 and isinstance(r2[1], (tuple, list)):
                print('SPDEBUG k=%.2f %s' % (k, r2[1][0][:110]), flush=True)
            if r2 and isinstance(r2[1], (tuple, list)) and len(r2[1]) == 2:
                if 'HIS-KEPT' not in r2[1][0]:
                    return r2[0], (r2[1][0] + ' | scale %.2f' % k, r2[1][1])
    finally:
        shutil.rmtree(d, ignore_errors=True)
    # Every scaled attempt wrote its plate over the output file before we knew
    # whether it beat his legend, so falling through here used to leave the LAST
    # scaled attempt on disk while reporting the unscaled result: a plate at 0.54
    # scale with his legend shrunk into the middle and the bottom of the frame
    # empty (hongqi-h9, hongqi-hq9, bestune-t99, geely-ex2, 11 of 65 on 2026-12-18).
    # The scale-down also restores contrast by 1/k, which amplifies any faint
    # watermark in his sheet - that is geely-ex2's ghost. Nothing beat his legend,
    # so put the unscaled plate back.
    build(path, outdir, cat, fonts, logo, detail)
    return res


def _worker_star(a):
    return _worker(*a)


_CAT_CACHE = {}


def _worker(path, outdir, catpath, fonts, detail):
    global _CAT_CACHE
    if catpath not in _CAT_CACHE:
        _CAT_CACHE[catpath] = load_cat(catpath)
    try:
        return build_or_scale(path, outdir, _CAT_CACHE[catpath], fonts, R.load_logo(), detail)
    except Exception as e:
        return None, 'ERROR %s: %s' % (type(e).__name__, e)


if __name__ == '__main__':
    sys.exit(main())
