"""Refuse to publish a build whose page count fell, and report the number that
actually matters: rows that have a page in THIS build, not rows with a sheet."""
import json,sys,os
SITE='/downloads/inshield-site/assets/data'
cat=json.load(open(os.path.join(SITE,'catalogue-full.json')))
pages=json.load(open(os.path.join(SITE,'pages-manifest.json')))['pages']
rows=[m for b in cat['brands'] for m in b['models']]
ph={p['handle'] for p in pages}
withpage=[m for m in rows if m['handle'] in ph]
nopage=[m for m in rows if m['handle'] not in ph]
orphan=sorted(ph-{m['handle'] for m in rows})
base=os.path.join(SITE,'pages-count-baseline.json')
prev=json.load(open(base))['pages'] if os.path.exists(base) else None
print('rows %d | pages %d | rows with a page %d | rows without a page %d | pages with no row %d'
      %(len(rows),len(pages),len(withpage),len(nopage),len(orphan)))
missing=[]
if os.path.exists('/tmp/missing-full.json'):
    missing=json.load(open('/tmp/missing-full.json'))
if missing:
    print('REFUSING: %d handle(s) are in the folder but have no downloaded copy, so their rows would ship with no page: %s'%(len(missing),missing[:5]))
    sys.exit(1)
if orphan:
    print('REFUSING: %d page(s) have no catalogue row: %s'%(len(orphan),orphan[:5])); sys.exit(1)
if prev is not None and len(pages)<prev:
    print('REFUSING: page count fell from %d to %d. A build that loses pages does not ship.'%(prev,len(pages)))
    sys.exit(1)
json.dump({'pages':len(pages),'rows_with_page':len(withpage)},open(base,'w'))
print('build check passed')
