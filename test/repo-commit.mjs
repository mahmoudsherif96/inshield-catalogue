import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const dist = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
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
  async get(k, t) { if (t && typeof t === "object") t = t.type; if (!store.has(k)) return null; const v = store.get(k); if (t === 'json') return JSON.parse(new TextDecoder().decode(v)); if (t === 'arrayBuffer') return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength); return new TextDecoder().decode(v); },
  async put(k, v) { store.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); },
  async delete(k) { store.delete(k); }
};

const captured = { blobs: [], commit: null, tree: null };
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    const body = init && init.body ? JSON.parse(init.body) : null;
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'headsha123' } }));
    if (u.pathname.includes('/git/commits/headsha123')) return new Response(JSON.stringify({ sha: 'headsha123', tree: { sha: 'basetree' } }));
    if (u.pathname.endsWith('/git/blobs')) { const id = 'blob' + captured.blobs.length; captured.blobs.push({ id, body }); return new Response(JSON.stringify({ sha: id })); }
    if (u.pathname.endsWith('/git/trees')) { captured.tree = body; return new Response(JSON.stringify({ sha: 'newtree' })); }
    if (u.pathname.endsWith('/git/commits')) { captured.commit = body; return new Response(JSON.stringify({ sha: 'newcommit' })); }
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
  }
  return new Response('no', { status: 500 });
};

const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
let cookie = '';
async function call(p, o = {}) { const r = await worker.fetch(new Request('https://x.dev' + p, o), env); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r; }
const jh = (x = {}) => Object.assign({ 'content-type': 'application/json', 'x-inshield': '1', cookie }, x);

await call('/api/admin/login', { method: 'POST', headers: jh(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let r = await call('/api/admin/upload', { method: 'POST', headers: jh({ 'content-type': 'image/png' }), body: png });
const up = await r.json();
r = await call('/api/admin/models', { method: 'POST', headers: jh(), body: JSON.stringify({ brandId: 'bmw', brandName: 'BMW', brandAr: 'بي إم دبليو', name: 'Test Model', ar: 'طقم تجربة', yearFrom: 2026, yearTo: 2027, file: up.file }) });
const added = await r.json();
r = await call('/api/admin/publish', { method: 'POST', headers: jh(), body: '{}' });
const pub = await r.json();
console.log('publish ok:', pub.ok, 'commit:', pub.commit && pub.commit.url);
console.log('commit message:', captured.commit && captured.commit.message);
console.log('tree entries:', captured.tree && captured.tree.tree.map((t) => t.path).join(', '));
const docBlob = captured.blobs.find((b) => b.id === 'blob0');
console.log('admin-models.json:', Buffer.from(docBlob.body.content, 'base64').toString('utf8').slice(0, 260));
const imgBlob = captured.blobs.find((b) => b.id !== 'blob0');
console.log('image bytes committed:', imgBlob ? Buffer.from(imgBlob.body.content, 'base64').length : 0);
// catalogue served after publish (pending overlay + repo doc empty)
r = await call('/assets/data/catalogue.json');
const cat = await r.json();
console.log('live catalogue has test model:', JSON.stringify(cat).includes('Test Model'), 'rows:', cat.brands.reduce((a, b) => a + b.models.length, 0));
// unpublish -> commits a removal
r = await call('/api/admin/unpublish', { method: 'POST', headers: jh(), body: JSON.stringify({ handle: added.row.handle }) });
const un = await r.json();
console.log('unpublish ok:', un.ok, 'commit:', un.commit && un.commit.url);
const delTree = captured.tree.tree;
console.log('removal tree entries:', delTree.map((t) => t.path + (t.sha === null ? ' (deleted)' : '')).join(', '));
