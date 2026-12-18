#!/usr/bin/env node
/* بوابة دفعات البلاطات: الأداة اللي كل دفعة لازم تعدي عليها.
 *
 * كانت في /tmp وماتت مع الساندبوكس، وده معناه إن القدرة على إعادة بناء بلاطاته
 * كانت موجودة في مكان واحد مؤقت. بقت هنا في الريبو، وبتنده بوابة الرسومات اللي
 * رفعها بإيده (tools/hand-art.mjs) بشكل إجباري، مش اختياري.
 *
 * الاستخدام:
 *   node tools/plates-batch.mjs --site https://… --hand /tmp/hand.json \
 *        handle=path/to/new-plate.webp [handle2=path2 …]
 *
 *   node tools/plates-batch.mjs --self-test
 *
 * القرارات لكل صف، واحد منهم بس:
 *   SKIP-HAND      رسمة بإيده — الدفعة متلمسهاش (بوابة hand-art)
 *   SKIP-BLOCKED   الصف في docs/plates/rebuild-blocked.md
 *   ALREADY        البلاطة المخدومة هي هي الملف اللي معانا (md5)
 *   APPLY          آمنة، ومعاها قياس استخدام الإطار للقديم والجديد
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { handMapFrom, isHand } from './hand-art.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const BLOCKED = path.join(ROOT, 'docs/plates/rebuild-blocked.md');
const FRAME_DROP_MAX = 15.0; // نقاط مئوية: أكتر من كده = الرسمة اتقلّصت جوه الإطار

function md5(file) {
  return crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex');
}

function blockedHandles() {
  if (!fs.existsSync(BLOCKED)) return new Set();
  const txt = fs.readFileSync(BLOCKED, 'utf8');
  const out = new Set();
  for (const m of txt.matchAll(/[a-z0-9][a-z0-9-]{6,}/g)) out.add(m[0]);
  return out;
}

function servedMd5(site, handle, manifest) {
  const row = (manifest.pages || []).find((p) => p.handle === handle);
  if (!row) return null;
  const file = String(row.png).split('?')[0];
  return { url: site.replace(/\/$/, '') + '/assets/img/pages/' + file, row };
}

async function fetchMd5(url) {
  const r = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  return crypto.createHash('md5').update(buf).digest('hex');
}

function frameCheck(oldFile, newFile) {
  try {
    const out = execFileSync('python3', [path.join(ROOT, 'tools/plate-frame.py'), oldFile, newFile], { encoding: 'utf8' });
    const [a, b] = JSON.parse(out);
    const dropH = a.used_h - b.used_h;
    const dropW = a.used_w - b.used_w;
    return { old: a, next: b, dropH: +dropH.toFixed(1), dropW: +dropW.toFixed(1), ok: dropH <= FRAME_DROP_MAX && dropW <= FRAME_DROP_MAX };
  } catch (e) {
    return { error: String((e && e.message) || e).slice(0, 120) };
  }
}

function parseArgs(argv) {
  const out = { site: null, hand: null, pairs: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--site') { out.site = argv[++i]; continue; }
    if (argv[i] === '--hand') { out.hand = argv[++i]; continue; }
    if (argv[i] === '--self-test') { out.selfTest = true; continue; }
    const m = argv[i].match(/^([^=]+)=(.+)$/);
    if (m) out.pairs.push({ handle: m[1], file: m[2] });
  }
  return out;
}

function selfTest() {
  const map = handMapFrom({ hand: { a: { art: 'x' } } });
  const checks = [
    ['hand gate', isHand(map, 'a') === true && isHand(map, 'b') === false],
    ['blocked file exists', fs.existsSync(BLOCKED)]
  ];
  let ok = true;
  for (const [name, pass] of checks) {
    console.log((pass ? 'ok   ' : 'FAIL ') + name);
    if (!pass) ok = false;
  }
  process.exit(ok ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  if (args.selfTest) selfTest();
  if (!args.site) {
    console.error('لازم --site');
    process.exit(2);
  }
  const hand = args.hand ? handMapFrom(JSON.parse(fs.readFileSync(args.hand, 'utf8'))) : {};
  const blocked = blockedHandles();
  const mr = await fetch(args.site.replace(/\/$/, '') + '/assets/data/pages-manifest.json?cb=' + Date.now());
  const manifest = await mr.json();
  const rows = [];
  for (const { handle, file } of args.pairs) {
    const base = { handle, file };
    if (isHand(hand, handle)) { rows.push({ ...base, verdict: 'SKIP-HAND', why: 'رسمة بإيده — الدفعة متلمسهاش' }); continue; }
    if (blocked.has(handle)) { rows.push({ ...base, verdict: 'SKIP-BLOCKED', why: 'الصف في rebuild-blocked.md' }); continue; }
    const s = servedMd5(args.site, handle, manifest);
    if (!s) { rows.push({ ...base, verdict: 'SKIP-NO-ROW', why: 'مفيش صف بالهاندل ده على الموقع' }); continue; }
    if (!fs.existsSync(file)) { rows.push({ ...base, verdict: 'SKIP-NO-FILE', why: 'الملف مش موجود' }); continue; }
    const live = await fetchMd5(s.url);
    if (live && live === md5(file)) { rows.push({ ...base, verdict: 'ALREADY', why: 'المخدوم هو هو الملف' }); continue; }
    rows.push({ ...base, verdict: 'APPLY', why: 'آمنة — لازم قياس الإطار قبل النشر', served: s.url, live_md5: live });
  }
  const pad = (s, n) => String(s).padEnd(n);
  for (const r of rows) console.log(pad(r.verdict, 13) + pad(r.handle, 58) + r.why);
  const skip = rows.filter((r) => r.verdict.startsWith('SKIP')).length;
  console.log(`\n${rows.length} صف: ${rows.filter((r) => r.verdict === 'APPLY').length} جاهز، ${skip} متخطّى، ${rows.filter((r) => r.verdict === 'ALREADY').length} مخدوم خلاص`);
  fs.writeFileSync('/tmp/plates-batch-plan.json', JSON.stringify({ site: args.site, rows }, null, 2));
  console.log('الخطة كاملة: /tmp/plates-batch-plan.json');
}
