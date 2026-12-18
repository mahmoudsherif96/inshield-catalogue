#!/usr/bin/env python3
"""مشغّل دفعة البلاطات على آلة بنواة واحدة: تحويل، ثم مانيفست، ثم بطاقات.

كل خطوة بتتخطى اللي خلص خلاص (بمقارنة وقت الملف)، فإعادة تشغيله بتكمّل من
حيث وقف. البطاقات بتتولد بنفس دالة tools/make-plate-cards.py نفسها، مش بنسخة
منها، عشان القطع يفضل على حبر البلاطة زي ما هو.

    python3 tools/plate-batch-run.py --plates /tmp/plates618 --budget 100
"""
import argparse
import hashlib
import importlib.util
import json
import os
import re
import time

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STAMP = '20261218'
MARK = 1797614040  # 2026-12-18 19:14 EET: أي ملف أحدث من كده محسوب متعمل


def md5(path):
    return hashlib.md5(open(path, 'rb').read()).hexdigest()


def load_cards():
    p = os.path.join(ROOT, 'tools/make-plate-cards.py')
    spec = importlib.util.spec_from_file_location('mpc', p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.card


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plates', required=True)
    ap.add_argument('--budget', type=float, default=100)
    a = ap.parse_args()
    t0 = time.time()

    man_path = os.path.join(ROOT, 'assets/data/pages-manifest.json')
    man = json.load(open(man_path))
    rows = {r['handle']: r for r in man['pages']}
    blocked = set(re.findall(r'[a-z0-9][a-z0-9-]{6,}',
                             open(os.path.join(ROOT, 'docs/plates/rebuild-blocked.md')).read()))
    plates = [f for f in sorted(os.listdir(a.plates)) if f.endswith('-plate-1116.png')]
    todo = []
    for f in plates:
        h = f[:-len('-plate-1116.png')]
        if h in blocked or h not in rows:
            continue
        todo.append((h, os.path.join(a.plates, f),
                     os.path.join(ROOT, 'assets/img/pages', rows[h]['png'].split('?')[0]),
                     os.path.join(ROOT, 'assets/img/cards', h + '.webp')))

    # 1) تحويل
    done = conv = 0
    for h, src, dst, _ in todo:
        if os.path.exists(dst) and os.path.getmtime(dst) >= MARK:
            done += 1
            continue
        if time.time() - t0 > a.budget:
            break
        im = Image.open(src).convert('RGB')
        if im.size != (1116, 1116):
            raise SystemExit('مقاس غلط: %s %s' % (src, im.size))
        im.save(dst, 'WEBP', lossless=True, quality=100, method=4)
        conv += 1
    print('convert: %d/%d (هذه الجلسة %d)' % (done + conv, len(todo), conv))
    if done + conv < len(todo):
        return

    # 2) المانيفست
    if man.get('generated') != '2026-12-18T19:20':
        for h, src, dst, _ in todo:
            rows[h]['md5'] = md5(dst)
            rows[h]['png'] = rows[h]['png'].split('?')[0] + '?v=' + STAMP
        man['generated'] = '2026-12-18T19:20'
        with open(man_path, 'w') as fh:
            json.dump(man, fh, ensure_ascii=False, separators=(',', ':'))
        print('manifest: %d صف اتحدّث' % len(todo))

    # 3) البطاقات
    card = load_cards()
    outdir = os.path.join(ROOT, 'assets/img/cards')
    made = skip = fail = 0
    for h, src, dst, cardpath in todo:
        if os.path.exists(cardpath) and os.path.getmtime(cardpath) >= MARK:
            skip += 1
            continue
        if time.time() - t0 > a.budget:
            break
        _, ink, err = card(src, outdir)
        if err:
            fail += 1
            print('CARD-FAIL', h, err)
        else:
            made += 1
    print('cards: %d متبقية، %d اتعملت هذه الجلسة، %d موجودة، %d فشلت' % (
        len(todo) - skip - made - fail, made, skip, fail))
    print('elapsed %.0fs' % (time.time() - t0))


if __name__ == '__main__':
    main()
