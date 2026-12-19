#!/usr/bin/env node
// Per-page lastmod for the sitemap, taken from git history.
//
//   node tools/lastmod.mjs      writes assets/data/lastmod.json
//
// Why this exists: the sitemap used to stamp every URL with today's date, which
// Google learns to ignore (a lastmod that changes every day carries no signal).
// The map below is the real thing - the date each page's own content last
// changed - so it only moves when a page actually changed.
//
// What counts as a page's content:
//   model page  the model's own entry in assets/data/catalogue.json
//   brand page  the brand's own fields plus its newest model entry
//   /guides/*, /about, /privacy, /terms   worker/guides.js
//   every other section route            worker/index.js, views.js, ui.js, routes.js
// Template-only edits (a change to ssr.js, say) deliberately do not bump every
// page: that would put the whole map back on one date, which is what we are
// getting away from.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathFor, brandPath } from '../worker/routes.js';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const CAT = 'assets/data/catalogue.json';
const OUT = path.join(ROOT, 'assets/data/lastmod.json');

function git(args, opts = {}) {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr.trim()}`);
  return r.stdout;
}

const day = (iso) => String(iso || '').slice(0, 10);
const later = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

/* 1. every commit that touched the catalogue, oldest first */
const commits = git(['log', '--reverse', '--format=%H %cI', '--', CAT])
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [sha, iso] = line.split(' ');
    return { sha, iso };
  });

/* 2. walk them, recording the day a model's entry (or a brand's own fields) changed */
const modelDay = new Map();
const brandDay = new Map();
let prev = { brands: [] };

for (const c of commits) {
  let cur;
  try {
    cur = JSON.parse(git(['show', `${c.sha}:${CAT}`]));
  } catch (e) {
    continue;
  }
  const prevById = new Map((prev.brands || []).map((b) => [b.id, b]));
  for (const b of cur.brands || []) {
    if (!b || !b.id) continue;
    const before = prevById.get(b.id);
    if (!before) {
      brandDay.set(b.id, later(brandDay.get(b.id), day(c.iso)));
      for (const m of b.models || []) if (m && m.id) modelDay.set(m.id, later(modelDay.get(m.id), day(c.iso)));
      continue;
    }
    /* brand-level fields: everything except the model list */
    const { models: curModels, ...curRest } = b;
    const { models: prevModels, ...prevRest } = before;
    if (JSON.stringify(curRest) !== JSON.stringify(prevRest)) brandDay.set(b.id, later(brandDay.get(b.id), day(c.iso)));
    const prevModelsById = new Map((prevModels || []).map((m) => [m.id, m]));
    for (const m of curModels || []) {
      if (!m || !m.id) continue;
      const was = prevModelsById.get(m.id);
      if (!was || JSON.stringify(was) !== JSON.stringify(m)) modelDay.set(m.id, later(modelDay.get(m.id), day(c.iso)));
    }
  }
  prev = cur;
}

/* 3. static routes: the day the file that carries their copy last changed */
const fileDay = (file) => {
  const iso = git(['log', '-1', '--format=%cI', '--', file]).trim();
  return iso ? day(iso) : '';
};
const guidesDay = fileDay('worker/guides.js');
const sectionDay = ['worker/index.js', 'worker/views.js', 'worker/ui.js', 'worker/routes.js']
  .map(fileDay)
  .reduce(later, '');

/* 4. build the route map the worker reads */
const routes = {};
for (const r of ['/', '/brands', '/models', '/electric', '/material', '/work', '/search', '/credits', '/garage', '/warranty']) {
  if (sectionDay) routes[r] = sectionDay;
}
for (const r of ['/about', '/privacy', '/terms', '/guides/interior-protection', '/guides/which-kit-fits']) {
  if (guidesDay) routes[r] = guidesDay;
}

const cat = prev;
for (const b of cat.brands || []) {
  if (!b || !b.id) continue;
  let brandNewest = brandDay.get(b.id) || '';
  for (const m of b.models || []) {
    if (!m || !m.id) continue;
    const d = modelDay.get(m.id);
    if (d) routes[pathFor(b.id, m.id)] = d;
    brandNewest = later(brandNewest, d || '');
  }
  if (brandNewest) routes[brandPath(b.id)] = brandNewest;
}

/* 5. year pages: newest model in that year window */
const years = {};
for (const b of cat.brands || []) {
  for (const m of (b && b.models) || []) {
    const d = m && m.id ? modelDay.get(m.id) : '';
    if (!d) continue;
    for (const span of m.years || []) for (let y = span[0]; y <= span[1]; y++) years[y] = later(years[y], d);
  }
}
for (const y of Object.keys(years)) routes['/years/' + y] = years[y];

const out = {
  generatedFrom: 'git history of assets/data/catalogue.json and worker/*.js',
  routes: Object.fromEntries(Object.entries(routes).sort(([a], [b]) => (a < b ? -1 : 1)))
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 0) + '\n');

const days = new Set(Object.values(out.routes));
console.log(`lastmod: ${Object.keys(out.routes).length} routes, ${days.size} distinct dates`);
for (const d of [...days].sort()) {
  console.log(`  ${d}: ${Object.values(out.routes).filter((x) => x === d).length} routes`);
}
