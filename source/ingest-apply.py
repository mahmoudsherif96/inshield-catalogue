#!/usr/bin/env python3
"""Apply freshly fetched pages: pin them over their handles, rebuild, deploy.

Reads /tmp/ingest-fetched.json (written by the tools side), copies each fetched
page over the pinned copy for its handle, records the md5, then runs the build.
Nothing is added to the catalogue here: a page whose name maps to no row is
reported, not invented into one.
"""
import json, os, re, shutil, hashlib

SITE = '/downloads/inshield-site'
PINS = '/downloads/pinned'
fetched = json.load(open('/tmp/ingest-fetched.json'))
cat = json.load(open(os.path.join(SITE, 'assets/data/catalogue.json')))
handles = {m['handle'] for b in cat['brands'] for m in b['models']}
src = open('/downloads/wire-pages.py', encoding='utf-8').read()
i = src.index('ALIASES = {'); al = src[i:src.index('\n}', i)]
aliases = dict(re.findall(r"'([^']+)':\s*'([^']+)'", al))
pins = json.load(open('/tmp/pin-md5.json'))
applied, ignored = 0, []
for f in fetched:
    name = re.sub(r'-page-\d+$', '', f['name'][:-4])
    target = name if name in handles else aliases.get(name)
    if not target:
        ignored.append(f['name']); continue
    dst = os.path.join(PINS, target + '.png')
    shutil.copy2(f['file_path'], dst)
    pins[target] = {'id': f['id'], 'bytes': f['bytes'],
                    'md5': hashlib.md5(open(dst, 'rb').read()).hexdigest()}
    applied += 1
json.dump(pins, open('/tmp/pin-md5.json', 'w'), indent=1)
src = open('/downloads/wire-pages.py', encoding='utf-8').read()
add = ''.join("    '%s': '%s',\n" % (h, v['id']) for h, v in pins.items() if ("'%s'" % h) not in src)
if add:
    j = src.index('PINNED = {\n') + len('PINNED = {\n')
    open('/downloads/wire-pages.py', 'w', encoding='utf-8').write(src[:j] + add + src[j:])
print('applied %d pages; %d fetched files map to no row: %s' % (applied, len(ignored), ignored[:6]))
