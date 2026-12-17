#!/usr/bin/env node
// قطعة واحدة، كاتب واحد: أي عربية اللوحة كتبت قطعها لازم يكون kitRows[].pieces
// و m.pieces متطابقين. العربية اللي ما اتعملتش من اللوحة بتتخطى - التنضيف
// بتاع الـ193 صف القديم شغل لوحده، مش جزء من الفحص ده.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const arg = process.argv[2] || '';
const catPath = arg && fs.existsSync(arg) && fs.statSync(arg).isDirectory()
  ? require('node:path').join(arg, 'assets/data/catalogue.json')
  : 'assets/data/catalogue.json';
const cat = JSON.parse(fs.readFileSync(catPath, 'utf8'));
let checked = 0, bad = [];
for (const b of cat.brands || []) {
  for (const m of b.models || []) {
    if (!m.piecesEditedAt) continue;
    checked++;
    const row = (m.kitRows || [])[0];
    const a = JSON.stringify((row && row.pieces) || []);
    const c = JSON.stringify(m.pieces || []);
    if (a !== c) bad.push(m.id);
  }
}
if (bad.length) {
  console.error('::error::piece copies disagree on ' + bad.length + ' row(s) the panel wrote: ' + bad.join(', '));
  process.exit(1);
}
console.log('piece-copies-ok: ' + checked + ' panel-written row(s) carry one piece list');
