#!/usr/bin/env node
// Fail the deploy when a page promises a drawing it does not have.
// A manifest png may carry a version query (the same serve_as route the interiors
// use); the existence test strips it, the browser keeps it.
// Every catalogue model with status "has_diagram" must name a plate that
// exists in the built output, and that plate must be listed in the manifest.
// Usage: node tools/check-plates.mjs dist
import fs from 'node:fs';
import path from 'node:path';

const dist = process.argv[2] || 'dist';
const catPath = path.join(dist, 'assets/data/catalogue.json');
const manPath = path.join(dist, 'assets/data/pages-manifest.json');
const cat = JSON.parse(fs.readFileSync(catPath, 'utf8'));
const manRaw = JSON.parse(fs.readFileSync(manPath, 'utf8'));
const pages = Array.isArray(manRaw) ? manRaw : (manRaw.pages || []);
const byHandle = new Map();
for (const p of pages) if (p && p.handle) byHandle.set(p.handle, p);

const problems = [];
const stale = [];
let checked = 0;
for (const brand of cat.brands || []) {
  for (const m of brand.models || []) {
    if (m.status !== 'has_diagram') continue;
    checked++;
    const handle = m.handle || m.id;
    const entry = byHandle.get(handle);
    if (!entry) { problems.push(`${handle}: has_diagram but no pages-manifest entry`); continue; }
    const png = (entry.png || `${handle}.webp`).split('?')[0];
    const rel = path.join('assets/img/pages', png);
    if (!fs.existsSync(path.join(dist, rel))) {
      problems.push(`${handle}: has_diagram but ${rel} is not in the build`);
    } else if (entry.missingFile) {
      stale.push(`${handle}: plate present but the manifest still flags missingFile`);
    }
  }
}
if (problems.length) {
  console.error(`::error::${problems.length} page(s) promise a drawing they do not have`);
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
for (const s of stale) console.log('  note: ' + s);
console.log(`plate-check-ok (${checked} has_diagram rows, every plate present)`);
