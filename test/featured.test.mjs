import fs from 'node:fs';
import path from 'node:path';

/* الأكثر مبيعاً وقسم الكهربا. Run: HASH=... PW=... SESS=... node test/featured.test.mjs */
const ROOT = path.resolve('.');
const dist = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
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
let lastTree = null;
const repoFiles = {};
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    if (u.pathname.includes('/contents/')) {
      const p = decodeURIComponent(u.pathname.split('/contents/')[1]);
      if (!(p in repoFiles)) return new Response('Not Found', { status: 404 });
      return new Response(JSON.stringify({ content: Buffer.from(repoFiles[p], 'utf8').toString('base64') }));
    }
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'h' } }));
    if (u.pathname.includes('/git/commits/h')) return new Response(JSON.stringify({ sha: 'h', tree: { sha: 't' } }));
    if (u.pathname.endsWith('/git/blobs')) return new Response(JSON.stringify({ sha: 'b' + Math.random().toString(36).slice(2, 8) }));
    if (u.pathname.endsWith('/git/trees')) { lastTree = JSON.parse(init.body); return new Response(JSON.stringify({ sha: 't2' })); }
    if (u.pathname.endsWith('/git/commits')) return new Response(JSON.stringify({ sha: 'c' }));
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
    return new Response('Not found', { status: 404 });
  }
  return new Response('blocked', { status: 502 });
};

const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;

let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }
function J(x) { return Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, x || {}); }
const call = (p, o) => worker.fetch(new Request('https://x.dev' + p, o), env);

repoFiles['assets/data/catalogue.json'] = fs.readFileSync(path.join(ROOT, 'assets/data/catalogue.json'), 'utf8');
const cat = JSON.parse(repoFiles['assets/data/catalogue.json']);
const firstKey = cat.featured[0];
const evKey = cat.electric.models[0];

let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
let cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));
check('owner login', r.status === 200 && !!cookie, r.status);

r = await owner('/api/admin/featured');
let got = await r.json();
check('owner reads the strips', r.status === 200 && got.ok && got.featured.length === cat.featured.length, r.status);
check('keys come back labelled', got.featured[0].known === true && !!got.featured[0].ar, got.featured[0]);
check('the electric list comes back', got.electric.length === cat.electric.models.length, got.electric.length);
r = await call('/api/admin/featured');
check('featured needs a session', r.status === 401, r.status);

await owner('/api/admin/users/add', { method: 'POST', headers: J(), body: JSON.stringify({ user: 'ftedit', temp: 'ftedittemp123', perms: ['featured.edit'] }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'ftedit', p: 'ftedittemp123' }) });
let ck = (r.headers.get('set-cookie') || '').split(';')[0];
await call('/api/admin/password', { method: 'POST', headers: Object.assign({ cookie: ck }, J()), body: JSON.stringify({ current: 'ftedittemp123', next: 'fteditpass1234', again: 'fteditpass1234' }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'ftedit', p: 'fteditpass1234' }) });
ck = (r.headers.get('set-cookie') || '').split(';')[0];
const editor = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie: ck }, (o && o.headers) || {}) }));
check('featured.edit reads', (await editor('/api/admin/featured')).status === 200);
r = await editor('/api/admin/featured/publish', { method: 'POST', headers: J(), body: '{}' });
check('featured.edit cannot publish', r.status === 403 && (await r.json()).code === 'no_perm', r.status);

const newList = [evKey, firstKey];
r = await editor('/api/admin/featured/draft', { method: 'POST', headers: J(), body: JSON.stringify({ featured: newList, electric: [evKey], title: { ar: 'الأكثر مبيعاً', en: 'Best sellers' } }) });
check('editor saves a draft', r.status === 200 && (await r.clone().json()).ok, r.status);
r = await editor('/api/admin/featured/draft', { method: 'POST', headers: J(), body: JSON.stringify({ featured: ['nope'], electric: [], title: { ar: 'x' } }) });
check('a malformed key is refused', r.status === 400, r.status);
r = await editor('/api/admin/featured/draft', { method: 'POST', headers: J(), body: JSON.stringify({ featured: [firstKey, firstKey], electric: [], title: { ar: 'x' } }) });
check('a duplicate key is refused', r.status === 400, r.status);
r = await editor('/api/admin/featured/draft', { method: 'POST', headers: J(), body: JSON.stringify({ featured: [firstKey], electric: [], title: { ar: '' } }) });
check('an empty title is refused', r.status === 400, r.status);

lastTree = null;
r = await owner('/api/admin/featured/publish', { method: 'POST', headers: J(), body: JSON.stringify({ featured: newList, electric: [evKey], title: { ar: 'الأكثر مبيعاً', en: 'Best sellers' } }) });
const pub = await r.json();
check('publish succeeds', r.status === 200 && pub.ok, pub);
check('publish commits only the catalogue', lastTree && lastTree.tree.length === 1 && lastTree.tree[0].path === 'assets/data/catalogue.json', lastTree && lastTree.tree.map((t) => t.path));
r = await owner('/api/admin/featured/publish', { method: 'POST', headers: J(), body: JSON.stringify({ featured: ['bmw/nope'], electric: [], title: { ar: 'x' } }) });
const badJson = await r.json();
check('publish refuses a car that does not exist', r.status === 400, r.status);
check('the refusal names the car in words and points at the remove button', /«شيل»/.test(badJson.error) && /nope/i.test(badJson.error) && /بي إم دبليو|bmw/i.test(badJson.error), badJson.error);
check('the refusal does not print a bare slug as the name', !/bmw\/nope/.test(badJson.error), badJson.error);
check('the refusal names which strip it is in', /الأكثر مبيعاً/.test(badJson.error), badJson.error);
r = await owner('/api/admin/featured/publish', { method: 'POST', headers: J(), body: JSON.stringify({ featured: [], electric: ['cadillac/cadillac-lyriq-2023-2024'], title: { ar: 'x' } }) });
const deadJson = await r.json();
check('a dead electric key is refused and named in Arabic', r.status === 400 && /كاديلاك/.test(deadJson.error) && /Lyriq/.test(deadJson.error) && /2023-2024/.test(deadJson.error), deadJson.error);
check('a dead key is never rewritten to a live row', deadJson.ok === false && !('repaired' in deadJson), deadJson);
check('the draft is cleared', !store.has('featured:draft'));
/* اللوحة لازم تقرا اللي الموقع بيقراه، مش نسخة الملف: بعد النشر الشريط اللي في اللوحة
   لازم يكون هو اللي اتنشر، وإلا اللوحة بتعرض 17 والموقع بيعرض 20 وحد يضغط انشر يمسح شغله. */
r = await owner('/api/admin/featured');
const afterPub = await r.json();
check('the panel reads the published strip, not the file', afterPub.featured.length === newList.length && afterPub.electric.length === 1, { f: afterPub.featured.length, e: afterPub.electric.length });
check('the panel read carries the published order', afterPub.featured.map((x) => x.key).join(',') === newList.join(','), afterPub.featured.map((x) => x.key));

/* اللوحة ما يصحش توقف على جيتهاب: التوكن ممكن يكون مرفوض، والشريط لازم يفضل يتقرا. */
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) return new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 });
  return realFetch(input, init);
};
const t0 = Date.now();
r = await owner('/api/admin/featured');
const underBadToken = await r.json();
const ms = Date.now() - t0;
globalThis.fetch = realFetch;
check('the panel reads the strip with the repository token rejected', r.status === 200 && underBadToken.ok === true && underBadToken.featured.length === newList.length, { status: r.status, f: underBadToken && underBadToken.featured && underBadToken.featured.length });
check('and it does not wait on the repository to answer', ms < 2000, ms);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
