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


# ---------- العلامة ----------
# كل بطاقة بتطلع من الموقع لازم يكون عليها علامة إن شيلد. القاعدة هنا مش
# مكتوبة في دليل، هي في الكود اللي بيكتب البطاقة: مفيش مسار تاني بيكتب بطاقة،
# وبعد الكتابة بنفتح الملف ونتأكد إن العلامة موجودة، ولو مش موجودة الملف بيتشال.
MARK = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets/img/logo-lock.png")
MARK_W = 104          # عرض العلامة على البطاقة
MARK_PAD = 10
MARK_BOX = (MARK_PAD, CH - MARK_PAD - 26, MARK_PAD + MARK_W, CH - MARK_PAD)


def mark(card):
    if not os.path.exists(MARK):
        raise SystemExit("العلامة مش موجودة: " + MARK)
    logo = Image.open(MARK).convert("RGBA")
    w = MARK_W
    h = max(1, round(logo.height * w / logo.width))
    logo = logo.resize((w, h), Image.LANCZOS)
    # خلفية فاتحة تحت العلامة عشان تبان على الأرضية الرمادية الغامقة
    plate = Image.new("RGBA", (w + 12, h + 8), (255, 255, 255, 235))
    plate.alpha_composite(logo, (6, 4))
    box = (MARK_PAD, CH - MARK_PAD - plate.height, MARK_PAD + plate.width, CH - MARK_PAD)
    out = card.convert("RGBA")
    out.alpha_composite(plate, (box[0], box[1]))
    return out.convert("RGB")


def has_mark(card, base):
    """العلامة موجودة لو المنطقة اللي اتحطت فيها اتغيرت عن الأصل بشكل واضح."""
    a = np.asarray(card.crop(MARK_BOX)).astype(np.int16)
    b = np.asarray(base.crop(MARK_BOX)).astype(np.int16)
    diff = np.abs(a - b).mean()
    return diff > 8


def find_legend_top(mask):
    """أول صف من الليجند (الكلام اللي تحت). بنمشي من تحت لفوق: بنتخطى الهامش
    الفاضي، وأول بلوك متصل فيه حبر هو الليجند."""
    rows = mask.mean(axis=1) * 100
    h = len(rows)
    i = h - 1
    while i > 0 and rows[i] < 0.15:
        i -= 1
    if i <= 0:
        return None
    gap = 0
    start = i
    while i > 0:
        if rows[i] < 0.15:
            gap += 1
            if gap > 14:
                break
        else:
            gap = 0
            start = i
        i -= 1
    # الليجند لازم يبقى في التلت التحتاني، وإلا يبقى ده حبر الرسمة نفسه
    if start < h * 0.55:
        return None
    return start


def card(plate_path, outdir):
    handle = os.path.basename(plate_path).replace("-plate-1116.png", "").replace("-plate-1116.webp", "")
    for ext in (".png", ".webp", ".jpg", ".jpeg"):
        if handle.lower().endswith(ext):
            handle = handle[: -len(ext)]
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
    # الليجند: البطاقة ما ينفعش تنتهي في نص كلمة ولا في نص قرص. بنلاقي أول سطر
    # من الليجند من تحت، والبطاقة بتقف قبله بـ٢٤ بكسل، فالبطاقة بتنتهي على
    # أرضية نضيفة بدل ما تقطع الكلام.
    legend_top = find_legend_top(mask)
    if legend_top is not None:
        top = max(0, min(top, legend_top - 24 - BAND))
    # الحافة اللي فوق: لو الشريط بيبدأ في نص شريط العنوان بتاع البلاطة، بننزّل
    # بدايته لحد ما أول صف يبقى أرضية نضيفة - مفيش خيط أخضر مقصوص في أول الصورة.
    guard = 0
    while top < PLATE - BAND and guard < 40 and mask[top:top + 4].mean() * 100 > 0.8:
        top += 8
        guard += 1
    # الحافة اللي تحت: آخر ١٢ صف من البطاقة لازم يكونوا أرضية نضيفة. لو فيهم حبر
    # (سطر ليجند بدأ جوّه الشريط) بنرفع الشريط لحد ما ينضفوا - عشان مفيش بطاقة
    # تنتهي في نص كلمة، حتى لو الليجند طالع فوق شوية.
    # الحافة اللي تحت: البطاقة لازم تنتهي على أرضية نضيفة. بنشترط إن آخر ٢٤ صف
    # جوّه الشريط يكونوا نضيفين، وإن أول ١٢ صف بعد نهاية الشريط برضه نضيفين -
    # عشان سطر ليجند يبدأ بالظبط عند الحافة ما يتقصّش.
    guard = 0
    while top > 0 and guard < 80:
        tail = mask[top + BAND - 24:top + BAND].mean() * 100
        after = mask[top + BAND:min(PLATE, top + BAND + 12)].mean() * 100 if top + BAND < PLATE else 0
        if tail < 0.01 and after < 0.01:
            break
        top -= 6
        guard += 1
    base = im.crop((0, top, PLATE, top + BAND)).resize((CW, CH), Image.LANCZOS)
    card = mark(base)
    out_path = os.path.join(outdir, handle + ".webp")
    card.save(out_path, "WEBP", quality=80, method=6)
    # بوابة: البطاقة اللي اتكتبت لازم تكون مختلفة عن اللي من غير علامة، في نفس
    # المكان اللي العلامة اتحطت فيه بالظبط. مش بنقيس لون ولا شكل - بنقيس الفرق.
    if not has_mark(Image.open(out_path).convert("RGB"), base):
        os.remove(out_path)
        return handle, round(float(band_ink), 1), "العلامة مش على البطاقة — البطاقة اتشالت"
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
