#!/usr/bin/env python3
"""قياس استخدام الإطار: قد إيه من الصورة مش خلفية، أفقي ورأسي.

بيتطبّق على البلاطة القديمة والجديدة بنفس الطريقة، والفرق بينهم هو اللي بيقول
هل الرسمة اتقلّصت جوه الإطار (مساحة رمادية ميتة تحت) ولا لأ.

الاستخدام:  plate-frame.py <image> [<image> ...]
الخرج: JSON لكل صورة {file, w, h, ink_w, ink_h, used_w, used_h}
  used_w/used_h = نسبة العرض/الطول اللي فيها أي حاجة غير الخلفية.
"""
import json
import sys

from PIL import Image


def measure(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    # الخلفية = لون البكسل عند الركن العلوي الأيسر، وهو لون البلاطة نفسها.
    bg = im.getpixel((0, 0))
    px = im.load()
    tol = 12
    min_x, min_y, max_x, max_y = w, h, -1, -1
    step = max(1, min(w, h) // 700)  # عيّنة كافية على بلاطة كبيرة، وأسرع
    for y in range(0, h, step):
        for x in range(0, w, step):
            r, g, b = px[x, y]
            if abs(r - bg[0]) > tol or abs(g - bg[1]) > tol or abs(b - bg[2]) > tol:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y
    if max_x < 0:
        return {"file": path, "w": w, "h": h, "ink_w": 0, "ink_h": 0, "used_w": 0.0, "used_h": 0.0}
    return {
        "file": path,
        "w": w,
        "h": h,
        "ink_w": max_x - min_x + step,
        "ink_h": max_y - min_y + step,
        "used_w": round((max_x - min_x + step) / w * 100, 1),
        "used_h": round((max_y - min_y + step) / h * 100, 1),
    }


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print(json.dumps({"error": "usage: plate-frame.py <image> ..."}))
        sys.exit(2)
    print(json.dumps([measure(a) for a in args], ensure_ascii=False))
