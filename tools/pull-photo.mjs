#!/usr/bin/env node
// Pull a cabin photo the right way.
//
//   node tools/pull-photo.mjs <model-id> "<reason>" [group-file]
//
// A pull is a record of somebody else's photograph coming down. The record has to
// keep what we knew about that photograph, or the attribution is gone the moment
// the file is: so this COPIES the ledger entry into the pulled record and adds the
// reason and the date, instead of replacing it with a stub. That mistake cost us
// the title, artist, licence and source of every row pulled tonight.
//
// What it does, in order:
//   1. finds the entry in its group file and copies it into pulled[] with
//      reason, date and md5
//   2. removes the entry from entries[]
//   3. deletes the jpg and its 400px thumbnail, which is what makes
//      merge-interiors set interior to null on the next run
//   4. prints what it did so the commit message can say it
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [, , modelId, reason, onlyGroup] = process.argv;
if (!modelId || !reason) {
  console.error('usage: node tools/pull-photo.mjs <model-id> "<reason>" [group-file]');
  process.exit(2);
}
const DIR = path.join(process.cwd(), 'assets/data/interiors');
const groups = (onlyGroup ? [onlyGroup] : fs.readdirSync(DIR).filter(f => /^group-.*\.json$/.test(f)));
const md5 = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');

let done = false;
for (const name of groups) {
  const file = path.join(DIR, name);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const idx = (data.entries || []).findIndex(e => e.model === modelId);
  if (idx === -1) continue;
  const entry = data.entries[idx];
  const rel = String(entry.file || `assets/img/interiors/${modelId}.jpg`).split('?')[0];
  const abs = path.join(process.cwd(), rel);
  const record = {
    ...entry,                       /* the whole entry: title, artist, licence, source */
    file: rel,
    md5: fs.existsSync(abs) ? md5(abs) : null,
    date: new Date().toISOString().slice(0, 10),
    why: reason,
  };
  data.entries.splice(idx, 1);
  data.pulled = data.pulled || [];
  data.pulled.push(record);
  fs.writeFileSync(file, JSON.stringify(data, null, 1) + '\n');
  for (const p of [abs, path.join(process.cwd(), 'assets/img/interiors/s/' + path.basename(rel).replace(/\.(jpe?g|png|webp)$/i, '.webp'))]) {
    if (fs.existsSync(p)) { fs.unlinkSync(p); console.log('deleted', path.relative(process.cwd(), p)); }
  }
  console.log(`pulled ${modelId} in ${name}: record keeps ${Object.keys(record).filter(k => ['title', 'artist', 'license', 'source_page'].includes(k)).join(', ') || 'no provenance (the entry had none)'}`);
  done = true;
  break;
}
if (!done) { console.error(`no ledger entry for ${modelId}`); process.exit(1); }
console.log('now run: node tools/merge-interiors.mjs && node tools/check-pulled.mjs <dist>');
