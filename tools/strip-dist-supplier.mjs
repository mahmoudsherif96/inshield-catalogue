#!/usr/bin/env node
// strip-dist-supplier.mjs <dist>
// The published tree carries no supplier reference in any form. The repo keeps
// everything - the sheet URL is the only provenance record each plate has - so
// the strip happens here, on the built copy, and never on the source.
//
// What it does, in dist only:
//   - deletes sheet / kitRows[].sheet from models and from the retired rows
//   - deletes source.generated_from and source.join_key
//   - removes any reference/ file whose NAME carries the supplier
//   - removes a comment block that names the supplier (css or js)
// Then it rescans every shipped text file and FAILS if the word survives.
// app.js never reads .sheet (it reads the sheetMissing boolean, which no row
// sets) and pageMissingFile() reads pages-manifest missingFile, so a page cannot
// turn into an ask-us card because of this strip.
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] || 'dist';
const WORD = /sphinx|shopify|bysphinx365/i;
const TEXT = /\.(json|css|js|mjs|html|txt|md)$/i;
const INTERNAL = /^(year-spans-held|plate-rerender-queue)\.json$/;
const stats = { json_files: 0, sheets: 0, meta: 0, comments: 0, files_removed: 0 };

function stripNode(o, seen) {
  if (!o || typeof o !== 'object' || seen.has(o)) return;
  seen.add(o);
  if (Array.isArray(o)) { for (const v of o) stripNode(v, seen); return; }
  if ('sheet' in o) { delete o.sheet; stats.sheets++; }
  for (const k of ['generated_from', 'join_key']) if (k in o) { delete o[k]; stats.meta++; }
  for (const k of Object.keys(o)) stripNode(o[k], seen);
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (WORD.test(e.name)) { fs.rmSync(p); stats.files_removed++; console.log('removed ' + p); continue; }
    /* Internal files that the worker 404s on purpose. They still ship, and a
       future route change would expose them, so they leave the built tree too. */
    if (INTERNAL.test(e.name) && WORD.test(fs.readFileSync(p, 'utf8'))) {
      fs.rmSync(p); stats.files_removed++; console.log('removed internal ' + p); continue;
    }
    if (!TEXT.test(e.name)) continue;
    let s = fs.readFileSync(p, 'utf8');
    const before = s;
    if (/\.json$/i.test(e.name)) {
      let o;
      try { o = JSON.parse(s); } catch { continue; }
      stats.json_files++;
      stripNode(o, new Set());
      s = JSON.stringify(o);
    }
    s = s.replace(/\/\*[\s\S]*?sphinx[\s\S]*?\*\//gi, () => { stats.comments++; return ''; });
    if (s !== before) fs.writeFileSync(p, s);
  }
}
walk(root);

const leaks = [];
function scan(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { scan(p); continue; }
    if (!TEXT.test(e.name)) continue;
    const s = fs.readFileSync(p, 'utf8');
    const m = s.match(WORD);
    if (m) leaks.push(path.relative(root, p) + ' (' + m[0] + ')');
  }
}
scan(root);
console.log(JSON.stringify(stats));
if (leaks.length) {
  console.error('::error::supplier reference still in the published tree: ' + leaks.join(', '));
  process.exit(1);
}
console.log('no-supplier-refs-ok');
