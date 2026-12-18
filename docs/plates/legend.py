"""Draw the plate legend band: light pills, dark numerals, white English and Arabic."""
from PIL import Image, ImageDraw, ImageFont
import numpy as np

GROUND = (84, 83, 86)
PILL = (227, 227, 229)      # same fill as the badge discs, from the spec sheet
DARK = (47, 49, 51)         # same numeral colour as the badge discs
WHITE = (255, 255, 255)
FEN = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

# Measured off the live plates: first row top y844-846, pitch 36, pill height 30,
# block centred on x~558. Arabic needs raqm or the glyphs will not join:
#   from PIL import features; features.check('raqm')


def pill_w(label, f):
    b = f.getbbox(str(label))
    return max(44, (b[2] - b[0]) + 26)


def entry_w(label, en, ar, en_size=20, ar_size=21, num_size=19):
    fen = ImageFont.truetype(FEN, en_size)
    far = ImageFont.truetype(FAR, ar_size)
    fnum = ImageFont.truetype(FD, num_size)
    return pill_w(label, fnum) + 11 + fen.getbbox(en)[2] + 10 + far.getbbox(ar)[2]


def block_width(entries, col_gap=46, **kw):
    return max(entry_w(*e, **kw) for e in entries) + col_gap


def render(d, entries, x0, y0, pitch=36, pill_h=30, en_size=20, ar_size=21, num_size=19):
    """entries: list of (label, english, arabic). label may be a range such as '3-4'."""
    fen = ImageFont.truetype(FEN, en_size)
    far = ImageFont.truetype(FAR, ar_size)
    fnum = ImageFont.truetype(FD, num_size)
    y = y0
    for label, en, ar in entries:
        label = str(label)
        pw = pill_w(label, fnum)
        d.rounded_rectangle([x0, y, x0 + pw - 1, y + pill_h - 1], radius=pill_h // 2, fill=PILL)
        bb = fnum.getbbox(label)
        d.text((x0 + (pw - (bb[2] - bb[0])) / 2 - bb[0],
                y + pill_h / 2 - (bb[3] - bb[1]) / 2 - bb[1]), label, font=fnum, fill=DARK)
        tx = x0 + pw + 11
        eb = fen.getbbox(en)
        d.text((tx, y + pill_h / 2 - (eb[3] - eb[1]) / 2 - eb[1] - 2), en, font=fen, fill=WHITE)
        tx2 = tx + eb[2] + 10
        ab = far.getbbox(ar)
        d.text((tx2, y + pill_h / 2 - (ab[3] - ab[1]) / 2 - ab[1] - 3), ar, font=far, fill=WHITE)
        y += pitch
    return y


def place(img, left, right, y0=846, centre_x=558, **kw):
    """Wipe the legend band and draw a two-column legend centred on the plate."""
    a = np.asarray(img).copy()
    a[824:1092, 20:1100] = GROUND
    img = Image.fromarray(a)
    d = ImageDraw.Draw(img)
    lw = max(entry_w(*e, **kw) for e in left)
    rw = max(entry_w(*e, **kw) for e in right)
    gap = 46
    x0 = int(round(centre_x - (lw + gap + rw) / 2))
    render(d, left, x0, y0, **kw)
    render(d, right, x0 + lw + gap, y0, **kw)
    return img
