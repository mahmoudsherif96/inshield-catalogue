#!/usr/bin/env node
/* كل بطاقة في assets/img/cards لازم يكون عليها علامة إن شيلد.
   العلامة بتتحط على خلفية فاتحة في الركن الشمال تحت، فبنقيس نسبة البكسل الفاتح
   في المكان ده. البطاقة اللي من غير علامة أرضيتها رمادية غامقة، والنسبة عندها
   صفر. السكربت ده بيمنع إن حد يدفع مجموعة بطاقات نضيفة بالغلط. */
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const dir = process.argv[2] || 'assets/img/cards';
const files = readdirSync(dir).filter((f) => f.endsWith('.webp'));
if (!files.length) { console.log('no cards'); process.exit(0); }

const py = `
import sys, glob
from PIL import Image
import numpy as np
bad = []
for f in sys.argv[1:]:
    im = Image.open(f).convert('RGB')
    w, h = im.size
    box = (10, h - 36, 114, h - 10)
    a = np.asarray(im.crop(box)).astype(int)
    light = (a.min(axis=2) > 200).mean()
    if light < 0.20:
        bad.append(f)
print('\\n'.join(bad))
`;
const out = execFileSync('python3', ['-c', py, ...files.map((f) => path.join(dir, f))], { encoding: 'utf8' }).trim();
const bad = out ? out.split('\n') : [];
console.log('cards checked', files.length, '| without the mark', bad.length);
bad.slice(0, 10).forEach((f) => console.log('  MISSING MARK', f));
process.exit(bad.length ? 1 : 0);
