#!/usr/bin/env python3
"""بطاقات الصفحات من البلاطات: ٥٥٨×٣٧٠، مقصوصة على حبر الرسمة نفسها.

الصفحة بتعرض البطاقة مش البلاطة، والبطاقة القديمة كانت مقصوصة على صندوق
`ab` في المانيفست — وصندوق `ab` ده بيوصف رسمة قديمة، فبلاطة جديدة حبرها في
مكان تاني تطلع بطاقة فاضية (حصلت مع aion i60 في أول نشر للـ٦٣).
القص هنا على حبر البلاطة نفسها: بنقيس البكسل اللي لونه مختلف عن لون
الأرضية اللي على الحواف، ونوسّط عليه الشريط.

    python3 tools/make-plate-cards.py <plate.png> [more.png ...] --out assets/img/cards

كل ملف: <handle>-plate-1116.png → <out>/<handle>.webp
"""
import sys, os, numpy as np
from PIL import Image

CW, CH = 558, 370
PLATE = 1116
BAND = int(round(CH * PLATE / CW))  # ٧٤٠ بكسل: ارتفاع الشريط على مقاس البلاطة


def card(plate_path, outdir):
    handle = os.path.basename(plate_path).replace("-plate-1116.png", "").replace(".png", "")
    im = Image.open(plate_path).convert("RGB")
    a = np.asarray(im).astype(np.int16)
    edge = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3),
                           a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
    vals, counts = np.unique(edge, axis=0, return_counts=True)
    bg = vals[counts.argmax()]
    mask = np.abs(a - bg).max(axis=2) > 14
    ys, _ = np.where(mask)
    if len(ys) == 0:
        return handle, None, "مفيش حبر — البطاقة متكتبتش"
    top = max(0, min(PLATE - BAND, (ys.min() + ys.max()) // 2 - BAND // 2))
    band_ink = mask[top:top + BAND].mean() * 100
    if band_ink < 0.5:
        # بلاطة حبرها خفيف ومتفرّق: الشريط الموسّط بيقع في فراغ. نقلّب الشريط
        # على مدى الحبر وبناخد أكتر موضع فيه حبر، بدل ما نرفض البطاقة.
        rows = mask.mean(axis=1) * 100
        cands = range(max(0, ys.min() - 40), min(PLATE - BAND, ys.max() - 40) + 1, 20)
        best = max(cands, key=lambda t: rows[t:t + BAND].mean(), default=None)
        if best is None:
            return handle, band_ink, "الحبر بره الشريط — البطاقة متكتبتش"
        alt = mask[best:best + BAND].mean() * 100
        if alt < 0.5:
            return handle, alt, "الحبر بره الشريط — البطاقة متكتبتش"
        top, band_ink = best, alt
    im.crop((0, top, PLATE, top + BAND)).resize((CW, CH), Image.LANCZOS).save(
        os.path.join(outdir, handle + ".webp"), "WEBP", quality=80, method=6)
    return handle, round(float(band_ink), 1), None


def main(argv):
    outdir = "assets/img/cards"
    files = []
    i = 0
    while i < len(argv):
        if argv[i] == "--out":
            outdir = argv[i + 1]; i += 2; continue
        files.append(argv[i]); i += 1
    if not files:
        print("لازم ملف بلاطة واحد على الأقل"); return 2
    os.makedirs(outdir, exist_ok=True)
    made = refused = 0
    for f in files:
        handle, ink, err = card(f, outdir)
        if err:
            refused += 1
            print("SKIP", handle, err)
        else:
            made += 1
            print("OK  ", handle, "حبر الشريط", ink, "%")
    print(f"\n{len(files)} بلاطة: {made} بطاقة، {refused} مرفوضة")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
