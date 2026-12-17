#!/usr/bin/env node
// Merge staged interior photos into the catalogue before deploy.
//
// Every interiors lane stages its work in assets/data/interiors/group-<n>.json
// instead of hand-editing assets/data/catalogue.json. This script is the only
// thing that writes a model's `interior` field. It runs in the deploy workflow
// ahead of the gates, so a bad merge fails the deploy instead of the site.
//
// Rules:
//  - set `interior` only when the image file exists in the repo
//  - never replace an existing, different interior unless the entry carries
//    "supersedes": true
//  - an entry's shares_cabin_with rows get the same photo
//  - print per-group counts so the deploy log is auditable

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CAT = path.join(ROOT, 'assets/data/catalogue.json');
const GROUPS = path.join(ROOT, 'assets/data/interiors');

const cat = JSON.parse(fs.readFileSync(CAT, 'utf8'));

// id -> model object, across every brand. Unpublished rows are rows too: they
// keep their id, their drawing and their ledger entries, they are just not in
// the brand lists. Without this a hidden row's staged photo would fail the build.
const byId = new Map();
for (const brand of cat.brands || []) {
  for (const model of brand.models || []) {
    if (model && model.id) byId.set(model.id, model);
  }
}
for (const model of cat.unpublished || []) {
  if (model && model.id) byId.set(model.id, model);
}

const groups = fs.existsSync(GROUPS)
  ? fs.readdirSync(GROUPS).filter(f => /^group-.*\.json$/.test(f)).sort()
  : [];

/* صف واحد، ملف واحد: نفس الموديل ما يتكررش في أكتر من ملف جروب.
   التكرار مش بيبان في أي حتة - آخر ملف بيكسب في صمت، والصف بيغيّر صورته
   حسب ترتيب قراية الملفات. 37 نسخة مكررة اتلمّت في 17 ديسمبر واتحفظت في
   superseded_entries؛ القاعدة من هنا ورايح: التكرار بيفشل البناء. */
const seenIn = new Map();
for (const name of groups) {
  const data = JSON.parse(fs.readFileSync(path.join(GROUPS, name), 'utf8'));
  const entries = Array.isArray(data) ? data : (data.entries || []);
  for (const entry of entries) {
    const id = String(entry.model || '').trim();
    if (!id) continue;
    if (!seenIn.has(id)) seenIn.set(id, []);
    if (!seenIn.get(id).includes(name)) seenIn.get(id).push(name);
  }
}
const dupes = [...seenIn.entries()].filter(([, files]) => files.length > 1);
if (dupes.length) {
  console.error(`::error::${dupes.length} row(s) staged in more than one group file, so the last file would silently win:`);
  for (const [id, files] of dupes.slice(0, 40)) console.error(`  ${id}: ${files.join(', ')}`);
  if (dupes.length > 40) console.error(`  ... and ${dupes.length - 40} more`);
  console.error('keep one entry, and move the rest into superseded_entries in the file they came from');
  process.exit(1);
}

let totalWired = 0;
let totalChanged = 0;
const summary = [];

for (const name of groups) {
  const data = JSON.parse(fs.readFileSync(path.join(GROUPS, name), 'utf8'));
  const entries = Array.isArray(data) ? data : (data.entries || []);
  const stat = {
    group: name, entries: entries.length, wired: 0, changed: 0,
    already: 0, missingFile: [], unknownModel: [], keptExisting: []
  };

  for (const entry of entries) {
    const modelId = String(entry.model || '').trim();
    if (!modelId) continue;
    const rel = String(entry.file || `assets/img/interiors/${modelId}.jpg`).trim();
    // serve_as lets a row carry a cache-busting query (?v=N) while the file on
    // disk stays at the plain path. Existence and the guard use the plain path;
    // the catalogue gets serve_as.
    const serveRel = String(entry.serve_as || rel).trim();
    const abs = path.join(ROOT, rel);
    const targets = [modelId, ...(entry.shares_cabin_with || [])];

    for (const id of targets) {
      const model = byId.get(id);
      if (!model) { stat.unknownModel.push(id); continue; }
      if (!fs.existsSync(abs)) { stat.missingFile.push(`${id} -> ${rel}`); continue; }
      const current = model.interior || '';
      if (current === serveRel) { stat.already++; stat.wired++; continue; }
      /* Same file, different version query: that is a cache-bust on bytes we already
         ship, not a replacement, so it needs no supersedes. Anything that moves the
         path still does, which is what stops a photo being swapped silently. */
      const samePath = String(current).split('?')[0] === String(serveRel).split('?')[0];
      if (current && !entry.supersedes && !samePath) {
        stat.keptExisting.push(`${id} keeps ${current} (entry wanted ${serveRel})`);
        stat.wired++;
        continue;
      }
      model.interior = serveRel;
      /* الكابتن بيوصف الصورة نفسها: بتغطي إيه ومش بتغطي إيه. بيتكتب بس لما
         يكون موجود في الليدجر، فالصفوف اللي مالهاش كابشن مابيتغيرش فيها حاجة. */
      if (entry.caption && typeof entry.caption === 'object') model.interiorCaption = entry.caption;
      else if (typeof entry.caption === 'string' && entry.caption.trim()) model.interiorCaption = { ar: entry.caption, en: entry.caption };
      stat.wired++;
      stat.changed++;
      totalChanged++;
    }
  }

  totalWired += stat.wired;
  summary.push(stat);
}

// Clear any interior that points at a file no longer in the repo, so a pulled
// photo never leaves a broken image on a card.
const cleared = [];
for (const brand of cat.brands || []) {
  for (const model of brand.models || []) {
    const plainPath = String(model.interior || '').split('?')[0];
    if (model.interior && !fs.existsSync(path.join(ROOT, plainPath))) {
      cleared.push(`${model.id} (${model.interior})`);
      model.interior = null;
      totalChanged++;
    }
  }
}

const bad = summary.filter(s => s.missingFile.length || s.unknownModel.length || s.keptExisting.length);
if (bad.length) {
  for (const s of bad) {
    for (const m of s.missingFile) console.error(`[interiors] FAIL ${s.group}: no image file for ${m}`);
    for (const m of s.unknownModel) console.error(`[interiors] FAIL ${s.group}: no such model id ${m}`);
    for (const m of s.keptExisting) console.error(`[interiors] FAIL ${s.group}: ${m} (add supersedes:true to replace an existing photo)`);
  }
  const n = bad.reduce((t, s) => t + s.missingFile.length + s.unknownModel.length + s.keptExisting.length, 0);
  console.error(`::error::${n} ledger entr(y/ies) could not be wired; failing the build`);
  process.exit(1);
}
if (totalChanged > 0) {
  fs.writeFileSync(CAT, JSON.stringify(cat, null, 1) + '\n');
}
for (const c of cleared) console.log(`[interiors]   cleared, image missing: ${c}`);
if (cleared.length) console.log(`[interiors] cleared ${cleared.length} interiors pointing at missing files`);

for (const s of summary) {
  console.log(`[interiors] ${s.group}: ${s.entries} entries, wired ${s.wired} models (${s.changed} newly set, ${s.already} already correct)`);
  for (const m of s.missingFile) console.log(`[interiors]   skipped, no image file: ${m}`);
  for (const m of s.unknownModel) console.log(`[interiors]   skipped, no such model id: ${m}`);
  for (const m of s.keptExisting) console.log(`[interiors]   kept existing: ${m}`);
}
console.log(`[interiors] total wired models: ${totalWired}, newly set in this deploy: ${totalChanged}`);

const withPhoto = (cat.brands || []).reduce(
  (n, b) => n + (b.models || []).filter(m => m.interior).length, 0);
const allModels = (cat.brands || []).reduce((n, b) => n + (b.models || []).length, 0);
console.log(`[interiors] catalogue now has an interior on ${withPhoto} of ${allModels} models`);
