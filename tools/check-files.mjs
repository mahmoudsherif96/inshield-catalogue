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

/* The interior file name is derived from the row id. A rename that moves the id and
   leaves the file name behind is invisible to a file-existence check, because the data
   and the build still agree with each other; it only shows up later, when someone reads
   the old name as the row's identity and pulls a photograph for the wrong reason. So the
   path has to start with the row's own id, after stripping the handle suffix some ids
   carry. Shared cabins and deliberate exceptions are listed in the ledger entry, not here. */
const idStem = (id) => String(id).replace(/-interior-protection-kit/g, '');
const misnamed = [];
for (const brand of cat.brands || []) {
  for (const m of brand.models || []) {
    if (!m.interior) continue;
    const base = path.basename(strip(m.interior));
    /* Some rows carry the handle suffix in their id and some do not, so either form of
       the id is acceptable; what is not acceptable is a name belonging to a different row. */
    if (!base.startsWith(m.id) && !base.startsWith(idStem(m.id))) {
      misnamed.push(`${m.id}: interior ${m.interior} does not start with the row id`);
    }
  }
}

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

if (misnamed.length) {
  console.error(`::error::${misnamed.length} row(s) carry an interior named for a different id:`);
  for (const m of misnamed.slice(0, 40)) console.error('  ' + m);
  console.error('a rename renames the file in the same commit');
  process.exit(1);
}
if (missing.length) {
  console.error(`::error::${missing.length} path(s) in the catalogue point at files that are not in the build:`);
  for (const m of missing.slice(0, 40)) console.error('  ' + m);
  if (missing.length > 40) console.error(`  ... and ${missing.length - 40} more`);
  process.exit(1);
}
console.log(`files-ok: ${checked} interior path(s) and ${logosChecked} brand mark(s) all present in ${dist}, every interior named for its own row`);
