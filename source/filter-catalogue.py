#!/usr/bin/env python3
"""Publish only rows that have a drawing.

catalogue-full.json is the store export, untouched. This writes catalogue.json
with the models whose handle has a page in pages-manifest.json, because a card
that opens a page with no kit drawing promises something we cannot show.
Rows come back as their pages land; nothing is invented in their place.
"""
import json, os
SITE = '/downloads/inshield-site'
FULL = os.path.join(SITE, 'assets/data/catalogue-full.json')
MAN = os.path.join(SITE, 'assets/data/pages-manifest.json')
OUT = os.path.join(SITE, 'assets/data/catalogue.json')

full = json.load(open(FULL))
pages = {p['handle'] for p in json.load(open(MAN))['pages']}
kept, dropped, brands_out = 0, [], []
brands = []
for b in full['brands']:
    models = [m for m in b['models'] if m.get('handle') in pages]
    dropped += [m['handle'] for m in b['models'] if m.get('handle') not in pages]
    if not models:
        brands_out.append(b['id']); continue
    b = dict(b); b['models'] = models
    brands.append(b); kept += len(models)
out = dict(full); out['brands'] = brands
out['published'] = {'models': kept, 'brands': len(brands),
                    'rows_without_drawing': len(dropped),
                    'source': 'catalogue-full.json filtered by pages-manifest.json'}
json.dump(out, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(sorted(dropped), open('/tmp/dropped-rows.json', 'w'), ensure_ascii=False, indent=1)
print('published models: %d in %d brands; dropped %d rows with no drawing; %d brands emptied'
      % (kept, len(brands), len(dropped), len(brands_out)))
