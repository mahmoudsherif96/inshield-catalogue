#!/usr/bin/env python3
"""Apply piece-list batches (JSONL: {handle, pieces:[{n,en,ar}]}) to catalogue.json.
Usage: python3 apply_piece_lists.py file1.jsonl [file2.jsonl ...]
Idempotent: sets kitRows[].pieces for every row whose handle matches, and the
model's own pieces field. Verifies by re-parsing at the end."""
import json, sys, collections

CAT = 'assets/data/catalogue.json'

# piece names the site knows: canonical Arabic -> English (sheet vocabulary)
KNOWN = {}

def main(files):
    d = json.load(open(CAT, encoding='utf-8'))
    index = {}
    for b in d.get('brands', []):
        for m in b.get('models', []):
            h = m.get('handle') or ''
            if h:
                index.setdefault(h, []).append(m)
            for r in m.get('kitRows', []) or []:
                rh = r.get('handle') or ''
                if rh:
                    index.setdefault(rh, []).append(m)

    applied = missing = 0
    report = []
    for path in files:
        for line in open(path, encoding='utf-8'):
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            if rec.get('ambiguous'):
                report.append('SKIP ambiguous ' + rec.get('handle', ''))
                continue
            h = rec['handle']
            pieces = rec.get('pieces') or []
            models = index.get(h)
            if not models:
                missing += 1
                report.append('MISSING ' + h)
                continue
            for m in models:
                if rec.get('sheet') is False:
                    m['sheetMissing'] = True
                rows = m.get('kitRows') or []
                if rows:
                    for r in rows:
                        if (r.get('handle') or h) == h:
                            r['pieces'] = [dict(p) for p in pieces]
                else:
                    m['kitRows'] = [{'v': '', 'yf': (m.get('years') or [[None]])[0][0],
                                     'yt': (m.get('years') or [[None, None]])[0][1],
                                     'draw': [], 'conf': [], 'handle': h,
                                     'pieces': [dict(p) for p in pieces]}]
                m['pieces'] = [dict(p) for p in pieces]
                applied += 1
                report.append('OK %s -> %s (%d pieces)' % (h, m.get('id'), len(pieces)))
            for p in pieces:
                if p.get('ar') and p.get('en'):
                    KNOWN[p['ar'].strip()] = p['en'].strip()

    json.dump(d, open(CAT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    # verify
    d2 = json.load(open(CAT, encoding='utf-8'))
    n = sum(1 for b in d2['brands'] for m in b['models'] for r in (m.get('kitRows') or []) if r.get('pieces'))
    print('\n'.join(report))
    print('applied %d, missing %d, rows with pieces after write: %d' % (applied, missing, n))

if __name__ == '__main__':
    main(sys.argv[1:])
