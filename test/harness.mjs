import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/* GitHub API stub: the publish path commits through the Git data API. */
const ghCalls = { blobs: 0, commit: null };
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    const body = init && init.body ? JSON.parse(init.body) : null;
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'headsha' } }));
    if (u.pathname.includes('/git/commits/headsha')) return new Response(JSON.stringify({ sha: 'headsha', tree: { sha: 'basetree' } }));
    if (u.pathname.endsWith('/git/blobs')) { ghCalls.blobs++; return new Response(JSON.stringify({ sha: 'blob' + ghCalls.blobs })); }
    if (u.pathname.endsWith('/git/trees')) return new Response(JSON.stringify({ sha: 'newtree' }));
    if (u.pathname.endsWith('/git/commits')) { ghCalls.commit = body; return new Response(JSON.stringify({ sha: 'newcommit' })); }
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
    if (u.pathname.includes('/contents/')) return new Response('Not Found', { status: 404 });
  }
  return realFetch(input, init);
};

const ROOT = path.resolve('.');
const dist = path.join(ROOT, 'dist');

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4' };

function makeKV() {
  const map = new Map();
  return {
    map,
    async get(key, type) { if (type && typeof type === "object") type = type.type;
      if (!map.has(key)) return null;
      const v = map.get(key);
      if (type === 'json') return JSON.parse(new TextDecoder().decode(v));
      if (type === 'arrayBuffer') return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength);
      return new TextDecoder().decode(v);
    },
    async put(key, val) {
      if (typeof val === 'string') map.set(key, new TextEncoder().encode(val));
      else if (val instanceof ArrayBuffer) map.set(key, new Uint8Array(val));
      else map.set(key, new Uint8Array(val));
    },
    async delete(key) { map.delete(key); }
  };
}

const ASSETS = {
  async fetch(req) {
    const url = new URL(req.url);
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(dist, p);
    if (!file.startsWith(dist)) return new Response('no', { status: 403 });
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      const idx = path.join(dist, 'index.html');
      if (fs.existsSync(idx) && !p.includes('.')) return new Response(fs.readFileSync(idx), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      return new Response('Not found', { status: 404 });
    }
    const ext = path.extname(file);
    return new Response(fs.readFileSync(file), { headers: { 'content-type': MIME[ext] || 'application/octet-stream' } });
  }
};

const env = { ASSETS, CATALOGUE_KV: makeKV(), ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;

function req(pathname, opts = {}) {
  return new Request('https://inshield-catalogue.inshield-eg.workers.dev' + pathname, opts);
}
let cookie = '';
async function call(pathname, opts = {}) {
  const r = await worker.fetch(req(pathname, opts), env);
  const sc = r.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  return r;
}
function j(headers) { return Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, headers || {}); }
function withCookie(headers) { return Object.assign({ cookie }, headers || {}); }

const out = [];
function log(k, v) { console.log(k + ': ' + v); }

// 1. admin page without session -> login form
let r = await call('/admin');
let t = await r.text();
log('GET /admin unauth', r.status + ' login-form=' + t.includes('كلمة المرور') + ' panel=' + t.includes('أضف موديل'));

// 2. state without session -> 401
r = await call('/api/admin/state');
log('GET state unauth', r.status);

// 3. bad login
r = await call('/api/admin/login', { method: 'POST', headers: j(), body: JSON.stringify({ u: 'admin', p: 'wrong' }) });
log('bad login', r.status + ' ' + (await r.text()));

// 4. good login
r = await call('/api/admin/login', { method: 'POST', headers: j(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
log('good login', r.status + ' cookie=' + (cookie ? 'set' : 'missing'));

// 5. admin page with session -> panel
r = await call('/admin', { headers: withCookie() });
t = await r.text();
log('GET /admin authed', r.status + ' panel=' + t.includes('أضف موديل'));

// 6. state
r = await call('/api/admin/state', { headers: withCookie() });
let st = await r.json();
log('state', r.status + ' static=' + st.staticCount + ' live=' + st.liveCount + ' draft=' + st.draftCount + ' brands=' + st.brands.length);

// 7. models list
r = await call('/api/admin/models', { headers: withCookie() });
let ml = await r.json();
log('models', r.status + ' total=' + ml.total);

// 8. upload a png
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
r = await call('/api/admin/upload', { method: 'POST', headers: withCookie({ 'content-type': 'image/png', 'x-inshield': '1' }), body: png });
let up = await r.json();
log('upload', r.status + ' file=' + up.file);

// 9. add model
r = await call('/api/admin/models', {
  method: 'POST', headers: withCookie(j()),
  body: JSON.stringify({ brandId: 'bmw', brandName: 'BMW', brandAr: 'بي إم دبليو', name: 'Test Model', ar: 'طقم تجربة BMW Test', yearFrom: 2026, yearTo: 2027, file: up.file })
});
let add = await r.json();
log('add model', r.status + ' handle=' + (add.row && add.row.handle));

// 10. catalogue before publish -> no test model
r = await call('/assets/data/catalogue.json');
let cat = await r.json();
let found0 = JSON.stringify(cat).includes('Test Model');
log('catalogue pre-publish', 'rows=' + cat.brands.reduce((a, b) => a + b.models.length, 0) + ' testModel=' + found0);

// 11. publish
r = await call('/api/admin/publish', { method: 'POST', headers: withCookie(j()), body: '{}' });
let pub = await r.json();
log('publish', r.status + ' ok=' + pub.ok + ' links=' + JSON.stringify(pub.links));

// 12. catalogue after publish
r = await call('/assets/data/catalogue.json');
cat = await r.json();
const bmw = cat.brands.find((b) => b.id === 'bmw');
const tm = bmw.models.find((m) => m.name === 'Test Model');
log('catalogue post-publish', 'rows=' + cat.brands.reduce((a, b) => a + b.models.length, 0) + ' testModel=' + !!tm + ' handle=' + (tm && tm.handle) + ' years=' + JSON.stringify(tm && tm.years));

// 13. pages manifest
r = await call('/assets/data/pages-manifest.json');
let pages = await r.json();
const pe = pages.pages.find((p) => p.handle === (tm && tm.handle));
log('pages post-publish', 'entries=' + pages.pages.length + ' entry=' + JSON.stringify(pe));

// 14. image served
r = await call('/assets/img/pages/' + up.file);
log('image', r.status + ' type=' + r.headers.get('content-type') + ' bytes=' + (await r.arrayBuffer()).byteLength);

// 15. delete draft row when empty -> 404 expected (draft cleared by publish)
r = await call('/api/admin/delete', { method: 'POST', headers: withCookie(j()), body: JSON.stringify({ id: add.id }) });
log('delete published row from draft', r.status + ' ' + (await r.text()));

// 15b. unpublish the live row
r = await call('/api/admin/unpublish', { method: 'POST', headers: withCookie(j()), body: JSON.stringify({ handle: tm.handle }) });
log('unpublish', r.status + ' ' + (await r.text()));
r = await call('/assets/data/catalogue.json');
cat = await r.json();
log('catalogue after unpublish', 'rows=' + cat.brands.reduce((a, b) => a + b.models.length, 0) + ' testModel=' + JSON.stringify(cat).includes('Test Model'));
r = await call('/assets/img/pages/' + up.file);
log('image after unpublish', r.status);

// 16. logout then state
r = await call('/api/admin/logout', { method: 'POST', headers: withCookie(j()), body: '{}' });
const cleared = r.headers.get('set-cookie');
log('logout', r.status + ' ' + cleared);
cookie = '';
r = await call('/api/admin/state');
log('state after logout', r.status);

// 17. bad csrf header
cookie = '';
r = await call('/api/admin/login', { method: 'POST', headers: j(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
r = await call('/api/admin/publish', { method: 'POST', headers: withCookie({ 'content-type': 'application/json' }), body: '{}' });
log('publish without x-inshield', r.status);

console.log(out.join('\n'));
