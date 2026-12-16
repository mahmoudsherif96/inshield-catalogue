#!/usr/bin/env node
// Every page must load a versioned asset with the same version string index.html
// uses. Unversioned copies of a long-cached stylesheet or app.js are how a
// returning visitor ends up with a stale page (the credits page hit this).
// Usage: node tools/check-asset-versions.mjs   (run before every deploy)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
const grab = (file) => {
  const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const out = new Map();
  for (const m of html.matchAll(/(?:src|href)="(assets\/[^"]+?\.(?:css|js))(\?[^"]*)?"/g)) {
    if (!out.has(m[1])) out.set(m[1], m[2] || '');
  }
  return out;
};
const base = grab('index.html');
const problems = [];
for (const page of pages) {
  if (page === 'index.html') continue;
  for (const [asset, q] of grab(page)) {
    if (!base.has(asset)) continue;              // asset index does not load: nothing to match
    const want = base.get(asset);
    if (!want) continue;                         // index leaves it unversioned on purpose
    if (q !== want) problems.push(`${page}: ${asset}${q || ' (no version)'} but index.html uses ${asset}${want}`);
  }
}
console.log(`checked ${pages.length} pages against index.html versions`);
if (problems.length) {
  console.error(`::error::${problems.length} asset version mismatch(es)`);
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
console.log('asset-versions-ok');
