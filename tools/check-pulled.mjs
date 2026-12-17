#!/usr/bin/env node
// A pulled row must not serve a file. Reads the pulled array from the interior
// ledgers and the catalogue, and fails when a pulled row still has an interior.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const arg = process.argv[2] || 'live';
const LIVE = 'https://inshield-catalogue.inshield-eg.workers.dev/assets/data/catalogue.json';
const dist = arg === 'live' ? null : arg;
// The deployed catalogue is the one customers load, and the merge rewrites the
// interior fields on every deploy, so the repo copy is not the thing to test.
const cat = arg === 'live'
  ? JSON.parse(await (await fetch(LIVE + '?cb=' + Date.now())).text())
  : JSON.parse(fs.readFileSync(path.join(dist, 'assets/data/catalogue.json'), 'utf8'));
const dir = path.join(process.cwd(), 'assets/data/interiors');
const pulled = new Map();
const md5 = (rel) => {
  const abs = path.join(process.cwd(), rel.split('?')[0]);
  return fs.existsSync(abs) ? crypto.createHash('md5').update(fs.readFileSync(abs)).digest('hex') : null;
};
for (const f of fs.readdirSync(dir)) {
  if (!/^group-.*\.json$/.test(f)) continue;
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const e of d.pulled || []) {
    if (!e || !e.model) continue;
    /* superseded_by: the bad photo came down and a different one was wired later.
       The record stays as history; it no longer forbids a photo on that row. */
    if (e.superseded_by) continue;
    pulled.set(e.model, { why: e.why || '', file: f, named: e.file || '', namedMd5: e.md5 || '' });
  }
}
const rows = new Map();
for (const b of cat.brands || []) for (const m of b.models || []) rows.set(m.id, m);
/* صف متقاعد مش في brands، ساكن في unpublished[] ورا تحويل. ده مش صف ضايع:
   مش بيتعرض أصلاً، فمش ممكن يخدم صورة، والحارس ماينفعش يفشل عليه.
   بس التقاعد نفسه لازم يبان: تحويل ولا سبب مكتوب. صف اتشال من غير أي أثر
   هو بالظبط شكل الغلطة، وده اللي الحارس لازم يمسكه. */
const retired = new Map((cat.unpublished || []).filter((m) => m && m.id).map((m) => [m.id, m]));
const bad = [];
for (const [id, m] of retired) {
  const reason = String(m.retired_why || m.why || m.reason || '').trim();
  if (!m.redirectTo && !reason) bad.push(`${id}: retired in unpublished[] with no redirectTo and no recorded reason`);
}
for (const [id, p] of pulled) {
  const m = rows.get(id);
  if (!m) {
    if (retired.has(id)) continue;
    bad.push(`${id}: pulled (${p.file}) but no catalogue row`);
    continue;
  }
  if (!m.interior) continue;
  /* A record that names the file it pulled only forbids that file, not the row:
     a re-photographed row is fine, the same bad bytes are not. */
  const served = m.interior.split('?')[0];
  /* compare only when the file is here to hash; a file we cannot read is not a pass */
  if (p.namedMd5) { const h = md5(m.interior); if (h && h !== p.namedMd5) continue; }
  if (p.named && served !== p.named.split('?')[0]) continue;
  bad.push(`${id}: pulled (${p.file}) but still serves ${m.interior}`);
}
console.log(`pulled rows: ${pulled.size} (catalogue: ${arg === 'live' ? 'live' : dist})`);
if (bad.length) {
  console.error(`::error::${bad.length} pulled row(s) still serve a photo`);
  for (const b of bad) console.error('  ' + b);
  process.exit(1);
}
console.log('pulled-check-ok');
