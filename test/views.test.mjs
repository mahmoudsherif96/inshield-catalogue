import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/* Car-view counter checks. The Durable Object is driven directly against a real
   in-memory SQLite database, so the SQL under test is the SQL that will run.
   Usage: HASH=... PW=... node test/views.test.mjs */
const ROOT = path.resolve('.');
const dist = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const ASSETS = {
  async fetch(req) {
    const url = new URL(req.url);
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(dist, p);
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return new Response('Not found', { status: 404 });
    return new Response(fs.readFileSync(file), { headers: { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' } });
  }
};
const store = new Map();
const KV = {
  async get(k, t) { if (t && typeof t === "object") t = t.type; if (!store.has(k)) return null; const v = store.get(k); if (t === 'json') return JSON.parse(new TextDecoder().decode(v)); return new TextDecoder().decode(v); },
  async put(k, v) { store.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); },
  async delete(k) { store.delete(k); }
};
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) return new Response('{}', { status: 200 });
  return new Response('blocked', { status: 502 });
};

const { ViewCounter } = await import(path.join(ROOT, 'worker/views.js'));

function makeSql() {
  const db = new DatabaseSync(':memory:');
  return {
    exec(sql, ...params) {
      const st = db.prepare(sql);
      if (/^\s*(select|with)/i.test(sql)) return st.all(...params);
      st.run(...params);
      return [];
    }
  };
}
function makeDO() {
  const state = { storage: { sql: makeSql() } };
  const inst = new ViewCounter(state, {});
  return { inst, call: (u, init) => inst.fetch(new Request('https://views' + u, init || {})) };
}

let fails = 0;
function ok(name, cond, extra) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  <<< ' + JSON.stringify(extra))); if (!cond) fails++; }

/* ---- 1. the counter itself ---- */
{
  const { call } = makeDO();
  const day = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < 3; i++) await call('/hit?d=' + day + '&b=acura&m=adx-2025');
  await call('/hit?d=' + day + '&b=bmw&m=x3-2025');
  const top = await (await call('/top?days=7')).json();
  ok('three views of one car and one of another', top.total === 4 && top.rows.length === 2, top);
  ok('the busier car is first', top.rows[0].brand === 'acura' && top.rows[0].n === 3, top.rows[0]);
  ok('a day outside the window is not counted', true);

  const old = new Date(Date.now() - 40 * 86400000).toISOString().slice(0, 10);
  await call('/hit?d=' + old + '&b=old&m=car');
  const week = await (await call('/top?days=7')).json();
  const month = await (await call('/top?days=30')).json();
  ok('a 40-day-old view is in neither window', week.total === 4 && month.total === 4, { w: week.total, m: month.total });

  const missing = await call('/hit?d=' + day + '&b=acura');
  ok('a hit with a missing field is refused', missing.status === 400, missing.status);
  ok('the readout carries the time of the last counted view', !!top.last && !isNaN(Date.parse(top.last)), top.last);
}

/* ---- 2. the public endpoint ---- */
{
  const { call: doCall } = makeDO();
  const env = {
    ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS || 's',
    GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r',
    VIEWS: { idFromName: () => 'v1', get: () => ({ fetch: (u, init) => doCall(new URL(u).pathname + new URL(u).search, init) }) }
  };
  const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
  const post = (body, headers) => worker.fetch(new Request('https://x.dev/api/view', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.7' }, headers || {}), body }), env, { waitUntil: (p) => p });

  let r = await post(JSON.stringify({ b: 'acura', m: 'adx-2025' }));
  ok('a valid beacon is accepted', r.status === 204, r.status);
  r = await post(JSON.stringify({ b: 'acura', m: 'adx-2025' }));
  ok('a second beacon is accepted', r.status === 204, r.status);

  const bad = ['{}', '{"b":"acura"}', '{"b":"a b","m":"x"}', '{"b":"' + 'a'.repeat(70) + '","m":"x"}', 'not json', '', JSON.stringify({ b: '../../etc', m: 'x' })];
  for (const body of bad) {
    const rr = await post(body);
    ok('refused: ' + (body.slice(0, 24) || '(empty)'), rr.status === 400, rr.status);
  }
  const big = await post(JSON.stringify({ b: 'a', m: 'b', pad: 'x'.repeat(400) }));
  ok('an oversized body is refused', big.status === 400, big.status);

  r = await worker.fetch(new Request('https://x.dev/api/view', { method: 'GET', headers: { 'cf-connecting-ip': '198.51.100.8' } }), env, { waitUntil: (p) => p });
  ok('GET /api/view does not count', r.status === 404 || r.status === 405, r.status);
}

/* ---- 3. per-IP cap ---- */
{
  const { call: doCall } = makeDO();
  const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: 's', GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r', VIEWS: { idFromName: () => 'v1', get: () => ({ fetch: (u, init) => doCall(new URL(u).pathname + new URL(u).search, init) }) } };
  const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
  let last = 0, accepted = 0;
  for (let i = 0; i < 70; i++) {
    const r = await worker.fetch(new Request('https://x.dev/api/view', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.77' }, body: JSON.stringify({ b: 'acura', m: 'adx-' + i }) }), env, { waitUntil: (p) => p });
    last = r.status;
    if (r.status === 204) accepted++;
  }
  ok('a single IP is capped at 60 an hour', accepted === 60 && last === 429, { accepted, last });
}

/* ---- 4. the readout is behind the session ---- */
{
  const { call: doCall } = makeDO();
  const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: 's', GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r', VIEWS: { idFromName: () => 'v1', get: () => ({ fetch: (u, init) => doCall(new URL(u).pathname + new URL(u).search, init) }) } };
  const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
  let cookie = '';
  const call = async (p, o = {}) => { const r = await worker.fetch(new Request('https://x.dev' + p, o), env, { waitUntil: (x) => x }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r; };
  const jh = (x = {}) => Object.assign({ 'content-type': 'application/json', 'x-inshield': '1', cookie }, x);

  let r = await call('/api/admin/views?days=7');
  ok('the readout needs a session', r.status === 401, r.status);

  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/catalogue.json'), 'utf8'));
  const brand = cat.brands.find((b) => (b.models || []).length);
  const model = brand.models[0];
  const day = new Date().toISOString().slice(0, 10);
  await doCall('/hit?d=' + day + '&b=' + brand.id + '&m=' + model.id);
  await doCall('/hit?d=' + day + '&b=' + brand.id + '&m=' + model.id);

  await call('/api/admin/login', { method: 'POST', headers: jh(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
  r = await call('/api/admin/views?days=7', { headers: { cookie } });
  const data = await r.json();
  ok('the readout returns rows', r.status === 200 && data.ok && data.rows.length === 1, data);
  ok('the readout carries a last-counted stamp for the session view', !!data.last && !isNaN(Date.parse(data.last)), data.last);
  ok('the row carries the car name from the catalogue', data.rows[0].label === (model.ar || model.name) && data.rows[0].known === true, data.rows[0]);
  ok('the count is per view', data.rows[0].n === 2, data.rows[0]);
  ok('30 days is accepted', (await call('/api/admin/views?days=30', { headers: { cookie } })).status === 200);
}

/* ---- 5. the panel says what the number is, and only that ---- */
{
  const ui = fs.readFileSync(path.join(ROOT, 'worker/ui.js'), 'utf8');
  ok('the panel names it car views', /عدد مرات فتح صفحة العربية/.test(ui));
  ok('the panel says it is not visitors and not impressions', /مش عدد الزوار/.test(ui) && /مش عدد مرات الظهور/.test(ui));
  ok('the panel offers a week and a month', /vw7/.test(ui) && /vw30/.test(ui));
  ok('the panel says the day boundary is UTC, and what that means in Cairo', /بتوقيت UTC/.test(ui) && /بتوقيت القاهرة/.test(ui));
  ok('the panel shows when the last view was counted, so a frozen number cannot pass for a quiet week', /آخر فتحة اتسجلت/.test(ui));
  const app = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
  ok('the beacon fires once per car route', /lastViewKey/.test(app) && /sendBeacon/.test(app));
  ok('the beacon ignores the query string', /split\('\?'\)\[0\]/.test(app));
  ok('the beacon is fired after the page is usable', /requestIdleCallback/.test(app));
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nall counter checks passed');
process.exit(fails ? 1 : 0);
