#!/usr/bin/env node
/* كل صف في المانيفست لازم يكون له بطاقة، والبطاقة لازم تكون فيها حبر فعلاً.
   مفيش علامة بتتحط تحت: اللوجو اللي في البطاقة هو اللي مطبوع في هيدر البلاطة
   نفسها، وصاحب الموقع رفض علامة زيادة على الرسمة. السكربت ده بيمنع البطاقة
   الفاضية أو الناقصة، مش بيدوّر على علامة. */
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const dir = process.argv[2] || 'assets/img/cards';
const manifest = JSON.parse(readFileSync('assets/data/pages-manifest.json', 'utf8'));
const have = new Set(readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')));
const want = (manifest.pages || []).map((p) => p.handle).filter(Boolean);
const missing = want.filter((h) => !have.has(h));
const empty = want.filter((h) => {
  if (!have.has(h)) return false;
  try { return statSync(path.join(dir, h + '.webp')).size < 2000; } catch (e) { return true; }
});
console.log('manifest rows', want.length, '| cards', have.size, '| missing', missing.length, '| too small', empty.length);
missing.slice(0, 10).forEach((h) => console.log('  MISSING', h));
empty.slice(0, 10).forEach((h) => console.log('  EMPTY', h));
process.exit(missing.length || empty.length ? 1 : 0);
