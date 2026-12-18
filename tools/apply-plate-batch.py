#!/usr/bin/env python3
"""تطبيق دفعة بلاطات: PNG بمقاس 1116 → webp مخدوم + تحديث المانيفست.

بوابة الدفعة موجودة (tools/plates-batch.mjs) لكنها بتخطّط وبتقرر، مش بتكتب.
والكتابة كانت بتتعمل بالإيد في كل دفعة، وده اللي ضيّع الخطوات. الملف ده هو
الخطوة اللي بتكتب، وبياخد قراره من نفس البوابة:

  SKIP-BLOCKED  الصف في docs/plates/rebuild-blocked.md — متتلمسش
  SKIP-NO-ROW   مفيش صف بالهاندل ده في المانيفست
  APPLY         يتكتب

الـ webp بيتكتب lossless: خط الرسمة هو اللي بيتبني عليه الشكل، وأي ضغط بيفقد
حدّة الطرف. القياس على بلاطة واحدة: PNG 43682 بايت → webp lossless 20960،
والبكسل مطابق. البلاطات المخدومة القديمة متوسطها ~42 كيلو، فالملف الجديد
أصغر من اللي بيشيله ومفيش عليه أي سؤال جودة.

    python3 tools/apply-plate-batch.py --plates /tmp/plates618 [--dry]
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import sys
from multiprocessing import Pool

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STAMP = '20261218g'


def md5(path):
    return hashlib.md5(open(path, 'rb').read()).hexdigest()


def encode(job):
    src, dst = job
    im = Image.open(src).convert('RGB')
    if im.size != (1116, 1116):
        raise SystemExit('مقاس غلط: %s %s' % (src, im.size))
    im.save(dst, 'WEBP', lossless=True, quality=100, method=4)
    return dst


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plates', required=True)
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--plan', default='/tmp/plate-apply-plan.json')
    a = ap.parse_args()

    man_path = os.path.join(ROOT, 'assets/data/pages-manifest.json')
    man = json.load(open(man_path))
    rows = {r['handle']: r for r in man['pages']}
    # البوابة بتقرا جدول الملف بس. الصفوف اللي اتشطبت من الجدول (Superseded)
    # بتفضل مكتوبة تحت بأدلتها، وكانت الريجيكس القديمة بتلمّها من النص كله
    # فتفضل محجوبة للأبد. الجدول هو الحاجز، والنص تحته هو السجل.
    blocked = set()
    for line in open(os.path.join(ROOT, 'docs/plates/rebuild-blocked.md')):
        if line.startswith('## '):
            break
        if line.startswith('|'):
            blocked.update(re.findall(r'[a-z0-9][a-z0-9-]{6,}', line))

    plan = {'apply': [], 'skipped_blocked': [], 'skipped_no_row': [], 'identical': []}
    jobs = []
    for f in sorted(os.listdir(a.plates)):
        if not f.endswith('-plate-1116.png'):
            continue
        handle = f[:-len('-plate-1116.png')]
        src = os.path.join(a.plates, f)
        if handle in blocked:
            plan['skipped_blocked'].append(handle)
            continue
        row = rows.get(handle)
        if not row:
            plan['skipped_no_row'].append(handle)
            continue
        base = row['png'].split('?')[0]
        dst = os.path.join(ROOT, 'assets/img/pages', base)
        plan['apply'].append(handle)
        jobs.append((src, dst, handle, base))

    if not a.dry:
        with Pool(8) as pool:
            pool.map(encode, [(j[0], j[1]) for j in jobs])
        for _, dst, handle, base in jobs:
            rows[handle]['md5'] = md5(dst)
            rows[handle]['png'] = base + '?v=' + STAMP
        man['generated'] = datetime.datetime.now().strftime('%Y-%m-%dT%H:%M')
        with open(man_path, 'w') as fh:
            json.dump(man, fh, ensure_ascii=False, separators=(',', ':'))
    json.dump(plan, open(a.plan, 'w'), ensure_ascii=False, indent=1)
    print('apply %d | blocked %d | no-row %d' % (
        len(plan['apply']), len(plan['skipped_blocked']), len(plan['skipped_no_row'])))
    print('blocked:', plan['skipped_blocked'])
    print('plan:', a.plan)


if __name__ == '__main__':
    main()
