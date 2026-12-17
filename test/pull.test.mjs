import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/* أداة السحب: ما بتكتبش سطر صورة في الدفتر إلا لو الصورة نفسها في الريبو،
   لأن merge-interiors بيفشّل الديبلوي على سطر زي ده.
   Run: node test/pull.test.mjs */
const ROOT = path.resolve('.');
let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }

const tmp = fs.mkdtempSync('/tmp/pullcheck-');
fs.mkdirSync(path.join(tmp, 'assets/data/interiors'), { recursive: true });
fs.mkdirSync(path.join(tmp, 'assets/img/interiors'), { recursive: true });
fs.mkdirSync(path.join(tmp, 'tools'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'tools/pull-published.mjs'), path.join(tmp, 'tools/pull-published.mjs'));
fs.writeFileSync(path.join(tmp, 'assets/data/catalogue.json'), JSON.stringify({ brands: [], featured: [], electric: { models: [] } }));
fs.writeFileSync(path.join(tmp, 'assets/img/interiors/here.webp'), 'x');
fs.writeFileSync(path.join(tmp, 'seed.mjs'),
  'globalThis.fetch = async () => new Response(JSON.stringify({ photos: { "car-a": "assets/img/interiors/not-here.webp", "car-b": "assets/img/interiors/here.webp" } }), { status: 200, headers: { "content-type": "application/json" } });\n'
  + 'await import("./tools/pull-published.mjs");');
const outText = execFileSync(process.execPath, [path.join(tmp, 'seed.mjs')], { cwd: tmp, encoding: 'utf8' });
const led = JSON.parse(fs.readFileSync(path.join(tmp, 'assets/data/interiors/group-admin.json'), 'utf8'));
check('the pull writes a ledger line only for a photo that is in the repo', led.entries.length === 1 && led.entries[0].model === 'car-b', led.entries);
check('and it says out loud which photo it left out', /not-here\.webp/.test(outText), outText.trim().slice(0, 160));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
