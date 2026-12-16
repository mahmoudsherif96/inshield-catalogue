#!/usr/bin/env node
// A pulled row must not serve a file. Reads the pulled array from the interior
// ledgers and the catalogue, and fails when a pulled row still has an interior.
import fs from 'node:fs';
import path from 'node:path';

const dist = process.argv[2] || '.';
const cat = JSON.parse(fs.readFileSync(path.join(dist, 'assets/data/catalogue.json'), 'utf8'));
const dir = path.join(dist, 'assets/data/interiors');
const pulled = new Map();
for (const f of fs.readdirSync(dir)) {
  if (!/^group-.*\.json$/.test(f)) continue;
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const e of d.pulled || []) if (e && e.model) pulled.set(e.model, { why: e.why || '', file: f });
}
const rows = new Map();
for (const b of cat.brands || []) for (const m of b.models || []) rows.set(m.id, m);
const bad = [];
for (const [id, p] of pulled) {
  const m = rows.get(id);
  if (!m) { bad.push(`${id}: pulled (${p.file}) but no catalogue row`); continue; }
  if (m.interior) bad.push(`${id}: pulled (${p.file}) but still serves ${m.interior}`);
}
console.log(`pulled rows: ${pulled.size}`);
if (bad.length) {
  console.error(`::error::${bad.length} pulled row(s) still serve a photo`);
  for (const b of bad) console.error('  ' + b);
  process.exit(1);
}
console.log('pulled-check-ok');
