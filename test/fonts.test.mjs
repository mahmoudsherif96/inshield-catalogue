import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/* What stops a stranger from repainting or resetting the catalogue.
   Run: HASH=... PW=... SESS=... node test/gate.test.mjs */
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
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'h' } }));
    if (u.pathname.includes('/git/commits/h')) return new Response(JSON.stringify({ sha: 'h', tree: { sha: 't' } }));
    if (u.pathname.endsWith('/git/blobs')) return new Response(JSON.stringify({ sha: 'b' }));
    if (u.pathname.endsWith('/git/trees')) return new Response(JSON.stringify({ sha: 't2' }));
    if (u.pathname.endsWith('/git/commits')) return new Response(JSON.stringify({ sha: 'c' }));
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
    return new Response('Not found', { status: 404 });
  }
  return new Response('blocked', { status: 502 });
};

const SECRET = process.env.SESS || 's';
const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: SECRET, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
async function call(p, o = {}) { return worker.fetch(new Request('https://x.dev' + p, o), env); }
const H = (extra = {}) => Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, extra);
const body = '{"tokens":{}}';


let fails = 0;
function ok(name, cond, extra) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  <<< ' + JSON.stringify(extra))); if (!cond) fails++; }
const J = () => ({ 'content-type': 'application/json', 'x-inshield': '1' });
let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));
const css = async () => (await call('/fonts.css')).text();

/* 1. زي ما هو النهاردة: من غير أي نشر، الملف بيطلع نفس قيم styles.css */
{
  const out = await css();
  ok('the stylesheet is served', out.indexOf('@font-face') > -1, out.slice(0, 80));
  ok('at the defaults it overrides nothing at all', out.indexOf(':root{') === -1 && out.indexOf('body{') === -1 && out.indexOf('h1,') === -1, out.slice(0, 300));
  ok('the second family is self hosted, not fetched from a CDN', out.indexOf('/assets/fonts/cairo-ar-400.woff2') > -1 && out.indexOf('fonts.gstatic.com') === -1);
}

/* 2. المسودة ما بتغيّرش الموقع */
{
  const g = await (await owner('/api/admin/fonts')).json();
  ok('the panel readout carries today\'s values as the default', g.ok && g.defaults && g.defaults.family === 'plex' && g.defaults.scale === 1, g.defaults);
  ok('and it offers more than one family', Array.isArray(g.families) && g.families.length >= 2, g.families && g.families.length);
  r = await owner('/api/admin/fonts', { method: 'POST', headers: J(), body: JSON.stringify({ fonts: { family: 'cairo', scale: 1.1, headWeight: 600, lineHeight: 1.7 } }) });
  const d = await r.json();
  ok('a draft saves', r.status === 200 && d.ok && d.fonts.family === 'cairo', d);
  const out = await css();
  ok('the draft does not change the served stylesheet', out.indexOf(':root{') === -1, out.slice(0, 200));
}

/* 3. النشر هو اللي بيغيّر */
{
  r = await owner('/api/admin/fonts/publish', { method: 'POST', headers: J(), body: '{}' });
  const p = await r.json();
  ok('publish takes the draft', r.status === 200 && p.ok && p.fonts.family === 'cairo', p);
  const out = await css();
  ok('the served stylesheet now carries the new family', out.indexOf('--font-body:"Cairo"') > -1, out.match(/--font-body:[^;]*/));
  ok('and the new scale, weight and line height', /--font-scale:1\.1/.test(out) && /--font-head-weight:600/.test(out) && /--font-line:1\.7/.test(out), out.slice(0, 400));
  ok('the scale multiplies the type steps', out.indexOf('--t3:calc(16px * var(--font-scale))') > -1, out.slice(0, 400));
  const g = await (await owner('/api/admin/fonts')).json();
  ok('the draft is gone after publishing', g.hasDraft === false && g.published && g.published.family === 'cairo', { hasDraft: g.hasDraft });
}

/* 4. القيم الغلط بتترفض بكلام */
{
  const bad = [
    [{ family: 'comic', scale: 1, headWeight: 700, lineHeight: 1.5 }, 'unknown family'],
    [{ family: 'plex', scale: 2, headWeight: 700, lineHeight: 1.5 }, 'scale out of range'],
    [{ family: 'plex', scale: 1, headWeight: 800, lineHeight: 1.5 }, 'weight not offered'],
    [{ family: 'plex', scale: 1, headWeight: 700, lineHeight: 3 }, 'line height not offered']
  ];
  for (const [f, why] of bad) {
    r = await owner('/api/admin/fonts', { method: 'POST', headers: J(), body: JSON.stringify({ fonts: f }) });
    const b = await r.json();
    ok('refused: ' + why, r.status === 400 && !!b.error, { status: r.status, error: b.error });
  }
}

/* 5. الرجوع */
{
  r = await owner('/api/admin/fonts/reset', { method: 'POST', headers: J(), body: '{}' });
  const d = await r.json();
  ok('reset puts today\'s values back in the draft', r.status === 200 && d.ok && d.fonts.family === 'plex' && d.fonts.scale === 1, d.fonts);
  r = await owner('/api/admin/fonts/discard', { method: 'POST', headers: J(), body: '{}' });
  ok('discard clears the draft', r.status === 200 && (await r.json()).ok, r.status);
  const g = await (await owner('/api/admin/fonts')).json();
  ok('nothing is left in the draft', g.hasDraft === false, g.hasDraft);
}

/* 6. اللي مش مسجل دخول ما بيشوفش المسودة */
{
  r = await call('/api/admin/fonts', { headers: {} });
  ok('the font readout needs a session', r.status === 401, r.status);
  r = await call('/api/admin/fonts', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ fonts: { family: 'cairo', scale: 1, headWeight: 700, lineHeight: 1.5 } }) });
  ok('saving needs the x-inshield header too', r.status === 403, r.status);
}

console.log('\n' + (fails ? fails + ' FAILED' : 'all font checks passed'));
if (fails) process.exit(1);
