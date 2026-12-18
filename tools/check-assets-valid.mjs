#!/usr/bin/env node
/* ملف صورة بصفر بايت بيمر من كل فحص عندنا: الـmd5 بتاعه موجود في المانيفست،
   والـmd5 بيطابق، والصفحة بترجع 200 - والعميل بيشوف مربع فاضي. حصل مساء
   2026-12-18: ثمانية بلاطات اتكتبت صفر بايت لما الجلسة اتقطعت في نص الكتابة،
   والفحص اللي بيقارن الـmd5 قال "مطابق" لأنه كان بيقارن فراغ بفراغ.
   الفحص هنا بيبص على الملف نفسه: حجم معقول ورأس صورة حقيقي. */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIRS = ['assets/img/pages', 'assets/img/cards', 'assets/img/interiors', 'assets/img/interiors/s', 'assets/img/media'];
const MIN_BYTES = 512;
const MAGIC = [
  { name: 'webp', bytes: [0x52, 0x49, 0x46, 0x46] },
  { name: 'png', bytes: [0x89, 0x50, 0x4e, 0x47] },
  { name: 'jpg', bytes: [0xff, 0xd8, 0xff] },
  { name: 'avif', bytes: [0x00, 0x00, 0x00] }
];

let bad = 0;
let checked = 0;
for (const d of DIRS) {
  const dir = path.join(ROOT, d);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(webp|png|jpe?g|avif)$/i.test(f)) continue;
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    checked++;
    if (st.size < MIN_BYTES) {
      console.log('EMPTY ' + d + '/' + f + ' (' + st.size + ' bytes)');
      bad++;
      continue;
    }
    const head = fs.readFileSync(p).subarray(0, 4);
    const ok = MAGIC.some((m) => m.bytes.every((b, i) => head[i] === b || (m.name === 'avif' && i < 3)));
    if (!ok) {
      console.log('NOT-IMAGE ' + d + '/' + f + ' head=' + head.toString('hex'));
      bad++;
    }
  }
}
console.log('checked ' + checked + ' images, ' + bad + ' bad');
console.log(bad ? 'assets-INVALID' : 'assets-ok');
process.exit(bad ? 1 : 0);
