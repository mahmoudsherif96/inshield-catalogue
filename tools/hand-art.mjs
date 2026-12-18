#!/usr/bin/env node
/* بوابة الرسمات اللي رفعها صاحب الموقع بإيده.
 *
 * أي دفعة بلاطات (أو أي سكربت بيلمس صور عربية) لازم تسأل الملف ده الأول:
 * الصفوف اللي عليها handArt متتلمسش خالص، والدفعة تطبع أسماءها.
 *
 * الاستخدام:
 *   node tools/hand-art.mjs --hand <file|url> handle1 handle2 ...
 *   node tools/hand-art.mjs --hand <file|url> --list handles.txt
 *   node tools/hand-art.mjs --self-test
 *
 * الخرج: سطر لكل صف، SKIP أو OK، وكود الخروج 0 دايمًا إلا لو الاستخدام غلط.
 */
import fs from 'node:fs';

export function handMapFrom(doc) {
  /* المستند ممكن يكون خريطة hand من KV، أو مستند النشر كامل. */
  if (!doc || typeof doc !== 'object') return {};
  const src = doc.hand && typeof doc.hand === 'object' ? doc.hand : doc;
  const out = {};
  for (const [handle, v] of Object.entries(src)) {
    if (!v || typeof v !== 'object') continue;
    if (v.art || v.photo) out[handle] = v;
  }
  return out;
}

export function isHand(handMap, handle) {
  return !!(handMap && handMap[handle] && (handMap[handle].art || handMap[handle].photo));
}

export function classify(handMap, handles) {
  return (handles || []).map((h) => ({ handle: h, hand: isHand(handMap, h) }));
}

async function loadDoc(arg) {
  if (!arg) return {};
  if (/^https?:\/\//i.test(arg)) {
    const r = await fetch(arg, { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) throw new Error('hand map fetch failed: HTTP ' + r.status);
    return r.json();
  }
  return JSON.parse(fs.readFileSync(arg, 'utf8'));
}

function selfTest() {
  const map = handMapFrom({ hand: { a: { art: 'hand-a.webp' }, b: { photo: 'x.webp' }, c: {} } });
  const rows = classify(map, ['a', 'b', 'c', 'd']);
  const want = [
    { handle: 'a', hand: true },
    { handle: 'b', hand: true },
    { handle: 'c', hand: false },
    { handle: 'd', hand: false }
  ];
  const ok = JSON.stringify(rows) === JSON.stringify(want);
  console.log(ok ? 'self-test ok' : 'self-test FAILED\n' + JSON.stringify(rows));
  process.exit(ok ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) selfTest();
  let handArg = null;
  const listArgIdx = argv.indexOf('--list');
  const handles = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--hand') { handArg = argv[++i]; continue; }
    if (argv[i] === '--list') { i++; continue; }
    if (argv[i].startsWith('--')) continue;
    handles.push(argv[i]);
  }
  if (listArgIdx !== -1 && argv[listArgIdx + 1]) {
    handles.push(...fs.readFileSync(argv[listArgIdx + 1], 'utf8').split(/\s+/).filter(Boolean));
  }
  const doc = await loadDoc(handArg);
  const rows = classify(handMapFrom(doc), handles);
  for (const r of rows) console.log((r.hand ? 'SKIP ' : 'OK   ') + r.handle + (r.hand ? '  (رسمة بإيده — الدفعة متلمسهاش)' : ''));
  const skipped = rows.filter((r) => r.hand).length;
  if (rows.length) console.log(`${rows.length} صف، ${skipped} متخطّى`);
}
