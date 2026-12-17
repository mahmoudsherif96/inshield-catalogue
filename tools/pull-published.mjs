#!/usr/bin/env node
/* يسحب فروق اللوحة المنشورة من الموقع ويكتبها في ملفات الريبو.
   الغرض: النسخة اللي في الريبو تفضل هي النسخة الدائمة، واللي في التخزين تفضل
   هي اللي الموقع بيقراها. الأداة آمنة تتشغّل أكتر من مرة: لو مفيش فرق بتكتب
   حاجة وبتخرج بصفر، ولو فيه فرق بتكتب الملفات وتقول ايه اللي اتغير.
   مفيش أي توكن مطلوب: اللي بتقراه هو نفس اللي الموقع بيبينه للزوار.
   الاستخدام: node tools/pull-published.mjs [--site URL] [--dry] */

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const getArg = (name, dflt) => {
  const i = args.indexOf(name);
  return i !== -1 && args[i + 1] ? args[i + 1] : dflt;
};
const SITE = (getArg('--site', 'https://inshield-catalogue.inshield-eg.workers.dev') || '').replace(/\/+$/, '');
const DRY = args.indexOf('--dry') !== -1;
const ROOT = path.resolve('.');
const CAT = path.join(ROOT, 'assets/data/catalogue.json');
const MODELS = path.join(ROOT, 'assets/data/admin-models.json');

function readJson(file, dflt) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return dflt; }
}
function writeIfChanged(file, text) {
  const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (before === text) return false;
  if (!DRY) fs.writeFileSync(file, text);
  return true;
}

const res = await fetch(SITE + '/api/published', { headers: { accept: 'application/json' } });
if (!res.ok) {
  console.error('pull: the site answered ' + res.status + ' for /api/published');
  process.exit(1);
}
const pub = await res.json();
const has = (pub && (
  Array.isArray(pub.models) && pub.models.length ||
  pub.pieces && Object.keys(pub.pieces).length ||
  pub.featured && Array.isArray(pub.featured.keys) ||
  pub.photos && Object.keys(pub.photos).length ||
  (Array.isArray(pub.slides) && pub.slides.length) ||
  pub.gallery || pub.reviews
));
if (!has) {
  console.log('pull: nothing published from the panel, nothing to write');
  process.exit(0);
}

const changed = [];

/* 1. صفوف العربيات اللي ضافتها اللوحة */
if (Array.isArray(pub.models) && pub.models.length) {
  const doc = readJson(MODELS, { version: 1, models: [] });
  const rows = Array.isArray(doc.models) ? doc.models : [];
  let touched = 0;
  for (const row of pub.models) {
    if (!row || !row.handle) continue;
    const i = rows.findIndex((x) => x && x.handle === row.handle);
    if (i === -1) { rows.push(row); touched++; }
    else if (JSON.stringify(rows[i]) !== JSON.stringify(row)) { rows[i] = row; touched++; }
  }
  if (touched) {
    const text = JSON.stringify({ version: 1, updated: new Date().toISOString(), models: rows }, null, 2) + '\n';
    if (writeIfChanged(MODELS, text)) changed.push('admin-models.json: ' + touched + ' rows');
  }
}

/* 2. قوايم القطع والمفاتيح جوه الكتالوج */
if ((pub.pieces && Object.keys(pub.pieces).length) || (pub.featured && Array.isArray(pub.featured.keys))) {
  const cat = readJson(CAT, null);
  if (!cat) { console.error('pull: assets/data/catalogue.json is missing or unreadable'); process.exit(1); }
  const byId = {};
  for (const b of cat.brands || []) for (const m of b.models || []) byId[m.id] = m;
  let piecesTouched = 0;
  if (pub.pieces) {
    for (const id of Object.keys(pub.pieces)) {
      const m = byId[id];
      const list = pub.pieces[id];
      if (!m || !Array.isArray(list)) continue;
      const when = (pub.piecesWhen && pub.piecesWhen[id]) || pub.updatedAt || new Date().toISOString();
      const next = list.map((p) => Object.assign({}, p));
      if (JSON.stringify(m.pieces || null) === JSON.stringify(next) && m.piecesEditedAt === when) continue;
      /* نفس قاعدة الكاتب في العامل: الصفوف والنسخة بتتكتب مع بعض */
      const rows = m.kitRows || [];
      for (const r of rows) r.pieces = next.map((p) => Object.assign({}, p));
      m.pieces = next.map((p) => Object.assign({}, p));
      m.piecesEditedAt = when;
      piecesTouched++;
    }
  }
  if (piecesTouched) {
    if (writeIfChanged(CAT, JSON.stringify(cat, null, 1) + '\n')) changed.push('catalogue.json: pieces for ' + piecesTouched + ' models');
  }
  if (pub.featured && Array.isArray(pub.featured.keys)) {
    const before = JSON.stringify([cat.featured || null, cat.featuredTitle || null, (cat.electric || {}).models || null]);
    cat.featured = pub.featured.keys.slice();
    if (pub.featured.title && pub.featured.title.ar) cat.featuredTitle = { ar: pub.featured.title.ar, en: pub.featured.title.en || pub.featured.title.ar };
    if (Array.isArray(pub.featured.electric)) cat.electric = Object.assign({}, cat.electric || {}, { models: pub.featured.electric.slice(), count: pub.featured.electric.length });
    const after = JSON.stringify([cat.featured || null, cat.featuredTitle || null, (cat.electric || {}).models || null]);
    if (before !== after) {
      if (writeIfChanged(CAT, JSON.stringify(cat, null, 1) + '\n')) changed.push('catalogue.json: best-seller and electric keys');
    }
  }
}

/* 2ب. السلايدر: الشرائح بقت تتنشر في التخزين، والنسخة الدائمة في الريبو هي
   slides.json و index.html مع بعض. لازم يكتبوا الاتنين، لأن فحص الديبلوي
   بيتأكد إن الصفحة مطابقة للشرائح. */
if (Array.isArray(pub.slides) && pub.slides.length) {
  const { validateSlides, renderSlider, replaceSlider } = await import('../worker/slides.js');
  const v = validateSlides(pub.slides);
  if (!v.ok) {
    console.error('pull: the published slides are not valid, left alone: ' + v.error);
  } else {
    const doc = { version: 1, note: 'شرائح السلايدر اللي فوق في الرئيسية، بالترتيب. الملف ده هو المصدر، و index.html بيتولد منه.', updated: pub.updatedAt || new Date().toISOString(), slides: v.slides };
    if (writeIfChanged(path.join(ROOT, 'assets/data/slides.json'), JSON.stringify(doc, null, 2) + '\n')) changed.push('slides.json');
    const page = fs.existsSync(path.join(ROOT, 'index.html')) ? fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') : '';
    const next = page ? replaceSlider(page, v.slides) : null;
    if (next && writeIfChanged(path.join(ROOT, 'index.html'), next)) changed.push('index.html: slider');
  }
}

/* 3. صور الصالون: اللوحة بتحفظ الصورة والسطر في group-admin.json،
   و tools/merge-interiors.mjs هو الكاتب الوحيد لحقل interior في الكتالوج.
   فالسحب هنا بيكتب السطر في الدفتر، مش في الكتالوج. */
if (pub.photos && Object.keys(pub.photos).length) {
  const LEDGER = path.join(ROOT, 'assets/data/interiors/group-admin.json');
  const ledger = readJson(LEDGER, { version: 1, note: 'صور الصالون اللي جاية من اللوحة. merge-interiors هو اللي بيحوّلها لـ interior.', entries: [] });
  if (!Array.isArray(ledger.entries)) ledger.entries = [];
  let touched = 0;
  const missing = [];
  for (const id of Object.keys(pub.photos)) {
    const file = pub.photos[id];
    const i = ledger.entries.findIndex((e) => e && e.model === id);
    if (file) {
      /* merge-interiors بيفشّل الديبلوي لو الدفتر فيه صورة مش موجودة في الريبو.
         الصورة بتوصل الريبو من كوميت اللوحة؛ لو الكوميت فشل، السطر ما يتكتبش هنا،
         والصورة تفضل على الموقع من التخزين لحد ما الكوميت ينجح. */
      if (!fs.existsSync(path.join(ROOT, String(file)))) { missing.push(id + ' -> ' + file); continue; }
      const entry = { model: id, file: String(file), from: 'panel', at: pub.updatedAt || null };
      if (i === -1) { ledger.entries.push(entry); touched++; }
      else if (JSON.stringify(ledger.entries[i]) !== JSON.stringify(entry)) { ledger.entries[i] = entry; touched++; }
    } else if (i !== -1) { ledger.entries.splice(i, 1); touched++; }
  }
  if (missing.length) console.log('pull: ' + missing.length + ' photo(s) are published but the image is not in the repo yet, left out of the ledger: ' + missing.join(', '));
  if (touched && writeIfChanged(LEDGER, JSON.stringify(ledger, null, 2) + '\n')) changed.push('group-admin.json: interior photos for ' + touched + ' models');
}

/* 4. سابقة الأعمال والتقييمات: الملفين بيتكتبوا زي ما اللوحة نشرتهم */
const DOCS = [
  ['gallery', 'assets/data/gallery.json', 'gallery.json'],
  ['reviews', 'assets/data/reviews.json', 'reviews.json']
];
for (const [key, rel, label] of DOCS) {
  if (!pub[key] || typeof pub[key] !== 'object') continue;
  const file = path.join(ROOT, rel);
  const text = JSON.stringify(pub[key], null, 2) + '\n';
  if (writeIfChanged(file, text)) changed.push(label);
}

if (!changed.length) console.log('pull: the repo already matches what the panel published');
else console.log('pull: ' + (DRY ? 'would write ' : 'wrote ') + changed.join(', '));
