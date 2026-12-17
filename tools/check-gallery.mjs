#!/usr/bin/env node
// سابقة الأعمال: gallery.json هو المصدر الوحيد، والصفحة بترسم منه في المتصفح.
// The gate for that: the file must validate, every local file it names must be in
// the repo, the page must still carry the containers the renderer fills, and app.js
// must still fetch gallery.json and nothing else. The failure this is here to catch
// is the one that made us tell the client the home tiles were live when they were
// not: data and page drifting apart while every other check passes.
//
//   node tools/check-gallery.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const fail = (msg) => { console.error('::error::' + msg); process.exit(1); };

const dataPath = path.join(ROOT, 'assets/data/gallery.json');
if (!fs.existsSync(dataPath)) fail('assets/data/gallery.json is missing');
let data;
try { data = JSON.parse(fs.readFileSync(dataPath, 'utf8')); } catch (e) { fail('gallery.json is not valid JSON: ' + e.message); }

const mod = await import(path.join(ROOT, 'worker/gallery.js'));
const v = mod.validateItems(data.items);
if (!v.ok) fail('gallery.json does not validate: ' + v.error);

/* Every local file the items name has to exist, or the page shows a broken tile and
   nothing else complains: JSON is valid, the renderer is fine, the picture is gone. */
const missing = [];
for (const it of v.items) {
  for (const rel of [it.src, it.poster]) {
    if (!rel) continue;
    if (/^https?:/i.test(rel)) continue;
    if (!fs.existsSync(path.join(ROOT, rel))) missing.push(rel);
  }
}
if (missing.length) fail('gallery.json names files that are not in the repo: ' + [...new Set(missing)].join(', '));

/* The page has to keep the containers app.js fills. A rename here would leave the
   gallery data perfect and the page silently empty. */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
for (const id of ['workStrip', 'workStripGrid']) {
  if (!html.includes('id="' + id + '"')) fail('index.html no longer carries id="' + id + '", so the gallery has nowhere to render');
}

/* And app.js has to be reading this file, with no second source back in place. */
const app = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
if (!app.includes("assets/data/gallery.json")) fail('app.js does not fetch assets/data/gallery.json');
for (const dead of ['sheetUrl', 'driveFolder', 'docs.google.com/spreadsheets']) {
  if (app.includes(dead)) fail('app.js still mentions ' + dead + ': the sheet path is back');
}
const config = fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8');
for (const dead of ['sheetUrl', 'driveFolder']) {
  if (config.includes(dead)) fail('config.js still carries ' + dead);
}

console.log('gallery-ok: ' + v.items.length + ' items, every file present, page and app.js agree');
