// strip-supplier-refs.mjs
// Build step: remove every reference to the supplier from the catalogue JSON that ships.
// Keeps the repo copy intact: run it on the built file, write the built file back.
//
//   node strip-supplier-refs.mjs <built-catalogue.json> <out.json>
//
// Removes: source.generated_from, source.join_key,
//          models[].sheet, models[].kitRows[].sheet
// Nothing else. app.js never reads .sheet (it reads gallery sheetUrl and the
// sheetMissing boolean), and pageMissingFile() reads pages-manifest missingFile,
// so no page can turn into an ask-us card because of this strip.
import fs from 'node:fs';

const [, , inp, outp] = process.argv;
if (!inp || !outp) { console.error('usage: node strip-supplier-refs.mjs <in.json> <out.json>'); process.exit(2); }
const cat = JSON.parse(fs.readFileSync(inp, 'utf8'));
const removed = { generated_from: 0, join_key: 0, model_sheet: 0, kitRow_sheet: 0 };

// the shipped file keeps this block under top-level `source`; older builds nested it
const blocks = [cat.source, cat._meta && cat._meta.source].filter(Boolean);
for (const src of blocks) for (const k of ['generated_from', 'join_key']) if (k in src) { delete src[k]; removed[k]++; }

let rows = 0;
for (const b of cat.brands || []) for (const m of b.models || []) {
  rows++;
  if ('sheet' in m) { delete m.sheet; removed.model_sheet++; }
  for (const r of m.kitRows || []) if ('sheet' in r) { delete r.sheet; removed.kitRow_sheet++; }
}

fs.writeFileSync(outp, JSON.stringify(cat));

const left = (fs.readFileSync(outp, 'utf8').match(/sphinx|shopify/gi) || []).length;
console.log(JSON.stringify({ removed, rows, supplier_mentions_left: left }));
if (left) process.exit(1);
