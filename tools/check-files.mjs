#!/usr/bin/env node
// كل مسار صورة في الكتالوج لازم يكون ملف موجود في اللي هننشره.
// A catalogue that points at a file nobody shipped is how a row goes from
// photographed to blank while every other gate stays green: the JSON is valid,
// the ledger is consistent, the page renders, and the picture is a 404.
// So: every non-null interior in the staged catalogue, and every brand mark in
// brand-logos.json, has to resolve to a file inside the staged dist.
//
//   node tools/check-files.mjs dist
import fs from 'node:fs';
import path from 'node:path';

const dist = process.argv[2] || 'dist';
const fail = (msg) => { console.error('::error::' + msg); process.exit(1); };
const strip = (p) => String(p).split('?')[0];
const exists = (rel) => {
  const abs = path.join(dist, strip(rel));
  return fs.existsSync(abs) && fs.statSync(abs).isFile();
};

const catPath = path.join(dist, 'assets/data/catalogue.json');
if (!fs.existsSync(catPath)) fail('no catalogue in ' + dist);
const cat = JSON.parse(fs.readFileSync(catPath, 'utf8'));

const missing = [];
let checked = 0;
for (const brand of cat.brands || []) {
  for (const m of brand.models || []) {
    if (!m.interior) continue;
    checked++;
    if (!exists(m.interior)) missing.push(`${m.id}: interior ${m.interior}`);
  }
}
/* Rows in the unpublished list are rows too: a photo there is still a photo the
   panel could publish, so it has to resolve. */
for (const m of cat.unpublished || []) {
  if (!m.interior) continue;
  checked++;
  if (!exists(m.interior)) missing.push(`${m.id} (unpublished): interior ${m.interior}`);
}

const logoPath = path.join(dist, 'assets/data/brand-logos.json');
if (!fs.existsSync(logoPath)) fail('no brand-logos.json in ' + dist);
const logos = JSON.parse(fs.readFileSync(logoPath, 'utf8'));
const brandEntries = logos.brands && typeof logos.brands === 'object' ? Object.entries(logos.brands) : [];
let logosChecked = 0;
for (const [id, entry] of brandEntries) {
  const file = entry && entry.file;
  if (!file) continue;
  logosChecked++;
  if (!exists(file)) missing.push(`brand ${id}: mark ${file}`);
}

if (missing.length) {
  console.error(`::error::${missing.length} path(s) in the catalogue point at files that are not in the build:`);
  for (const m of missing.slice(0, 40)) console.error('  ' + m);
  if (missing.length > 40) console.error(`  ... and ${missing.length - 40} more`);
  process.exit(1);
}
console.log(`files-ok: ${checked} interior path(s) and ${logosChecked} brand mark(s) all present in ${dist}`);
