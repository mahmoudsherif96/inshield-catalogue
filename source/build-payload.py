#!/usr/bin/env python3
"""Assemble the deploy payload: only files the site can reach.

The free host documents a 100-file and 25 MB cap. The tree carries an mp4, logo
variants and hero stills that nothing references, so the payload is built from
the site and then pruned: a file survives only if its name appears somewhere in
the site's own html, css, js or json. Root files that must ship regardless are
kept explicitly.
"""
import os, shutil, sys

SRC = '/downloads/inshield-site'
DST = '/tmp/payload'
KEEP_ALWAYS = {'.nojekyll', 'index.html', 'credits.html', 'favicon.ico'}
# ملفات شغل مش من الموقع: ملاحظات، سكربتات، إكسبورت المتجر الخام، وعدّاد
# البناء. الريبو public، فاللي بيتنشر هو مخرجات الموقع بس.
DROP = {'check-piece-sets.js', 'assets/data/catalogue-full.json',
        'assets/data/pages-count-baseline.json'}
TEXT_EXT = {'.html', '.css', '.js', '.json'}
SKIP_DIRS = {'.git', 'tools'}
SKIP_EXT = {'.md', '.py'}

def main():
    if os.path.exists(DST):
        shutil.rmtree(DST)
    shutil.copytree(SRC, DST, ignore=shutil.ignore_patterns('.git', '*.md', '*.py', 'tools'))
    # pages: only the sprite sheets ship, never the per-page webp
    pages = os.path.join(DST, 'assets/img/pages')
    if os.path.isdir(pages):
        for f in os.listdir(pages):
            if not f.startswith('sprite-'):
                os.remove(os.path.join(pages, f))
    rowsrc = os.path.join(DST, 'assets/img/rows/source')
    if os.path.isdir(rowsrc):
        shutil.rmtree(rowsrc)

    # every string the site itself contains
    haystack = []
    for root, dirs, files in os.walk(DST):
        for f in files:
            if os.path.splitext(f)[1].lower() in TEXT_EXT:
                try:
                    haystack.append(open(os.path.join(root, f), encoding='utf-8', errors='ignore').read())
                except Exception:
                    pass
    hay = '\n'.join(haystack)

    dropped, kept = [], 0
    for root, dirs, files in os.walk(DST):
        for f in files:
            full = os.path.join(root, f)
            rel = os.path.relpath(full, DST)
            rel_posix = rel.replace(os.sep, '/')
            if rel_posix in DROP or f in DROP:
                dropped.append((rel_posix, os.path.getsize(full)))
                os.remove(full)
                continue
            if f in KEEP_ALWAYS or os.path.splitext(f)[1].lower() in TEXT_EXT:
                kept += 1
                continue
            if f not in hay:
                dropped.append((rel, os.path.getsize(full)))
                os.remove(full)
            else:
                kept += 1

    total = sum(os.path.getsize(os.path.join(r, f)) for r, d, fs in os.walk(DST) for f in fs)
    count = sum(len(fs) for r, d, fs in os.walk(DST))
    print('payload: %d files, %.2f MB' % (count, total / 1048576))
    print('dropped %d unreferenced files, %.2f MB:' % (len(dropped), sum(s for _, s in dropped) / 1048576))
    for rel, size in sorted(dropped, key=lambda x: -x[1]):
        print('   %8d  %s' % (size, rel))
    if count > 100 or total > 25 * 1048576:
        print('WARNING: payload is over the documented free caps (100 files / 25 MB)')
    return 0

if __name__ == '__main__':
    sys.exit(main())
