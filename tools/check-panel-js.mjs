#!/usr/bin/env node
/* اللوحة جوه worker/ui.js بتتبني كـ template literal، فالخطأ النحوي جوه
   PANEL_JS مش بيبان لـ node --check على الملف نفسه - بيبان بس في المتصفح،
   واللوحة كلها بتقع مع أول سطر. حصل فعلًا مساء 2026-12-18: سطر واحد اتقطع،
   والصفحة بقت فاضية عند صاحب الموقع. الفحص هنا بياخد النص المخدوم نفسه
   (نفس اللي المتصفح بيستقبله) ويتحقق منه قبل أي نشر. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function check(name, html, re) {
  const m = html.match(re);
  if (!m) {
    console.log('FAIL ' + name + ': مفيش سكربت في الصفحة');
    return false;
  }
  const file = path.join(os.tmpdir(), 'panel-check-' + name + '.js');
  fs.writeFileSync(file, m[1]);
  try {
    execFileSync('node', ['--check', file], { stdio: 'pipe' });
    console.log('ok   ' + name + ' (' + m[1].length + ' bytes)');
    return true;
  } catch (e) {
    console.log('FAIL ' + name + ': ' + String(e.stderr || e.message).split('\n').slice(0, 4).join(' | '));
    return false;
  }
}

let ok = true;
/* السكربتات الخارجية بتتخدم كملفات، فبنتحقق من الملفات اللي بتغذيها */
import fsmod from 'node:fs';
const files = [
  ['admin-panel.js', 'worker/ui.js', /export const PANEL_JS = String\.raw`([\s\S]*?)`;\n/],
  ['admin-login.js', 'worker/ui.js', /export const LOGIN_JS = String\.raw`([\s\S]*?)`;\n/]
];
for (const [name, src, re] of files) {
  const text = fsmod.readFileSync(path.resolve(import.meta.dirname, '..', src), 'utf8');
  const m = text.match(re);
  if (!m) { console.log('FAIL ' + name + ': مش لاقي السكربت'); ok = false; continue; }
  const file = path.join(os.tmpdir(), 'panel-check-' + name);
  fsmod.writeFileSync(file, m[1]);
  try {
    execFileSync('node', ['--check', file], { stdio: 'pipe' });
    console.log('ok   ' + name + ' (' + m[1].length + ' bytes)');
  } catch (e) {
    console.log('FAIL ' + name + ': ' + String(e.stderr || e.message).split('\n').slice(0, 4).join(' | '));
    ok = false;
  }
}
console.log(ok ? 'panel-js-ok' : 'panel-js-BROKEN');
process.exit(ok ? 0 : 1);
