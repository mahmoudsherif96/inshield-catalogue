import fs from 'node:fs';
import path from 'node:path';

/* سابقة الأعمال: gallery.json هو المصدر الوحيد، واللوحة هي اللي بتكتبه.
   Run: HASH=... PW=... SESS=... node test/gallery.test.mjs */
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
  async get(k, t) { if (t && typeof t === "object") t = t.type;
    if (!store.has(k)) return null;
    const v = store.get(k);
    if (t === 'json') return JSON.parse(new TextDecoder().decode(v));
    if (t === 'arrayBuffer') return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength);
    return new TextDecoder().decode(v);
  },
  async put(k, v) { store.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); },
  async delete(k) { store.delete(k); }
};
let lastTree = null;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    const body = init && init.body ? JSON.parse(init.body) : null;
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'h' } }));
    if (u.pathname.includes('/git/commits/h')) return new Response(JSON.stringify({ sha: 'h', tree: { sha: 't' } }));
    if (u.pathname.endsWith('/git/blobs')) return new Response(JSON.stringify({ sha: 'b' + Math.random().toString(36).slice(2, 8) }));
    if (u.pathname.endsWith('/git/trees')) { lastTree = body; return new Response(JSON.stringify({ sha: 't2' })); }
    if (u.pathname.endsWith('/git/commits')) return new Response(JSON.stringify({ sha: 'c' }));
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
    return new Response('Not found', { status: 404 });
  }
  return new Response('blocked', { status: 502 });
};

const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
const gmod = await import(path.join(ROOT, 'worker/gallery.js'));

let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }
function J(x) { return Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, x || {}); }
const call = (p, o) => worker.fetch(new Request('https://x.dev' + p, o), env);

/* ---------- 1. الملف المنشور ---------- */
const shippedDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/gallery.json'), 'utf8'));
const sv = gmod.validateItems(shippedDoc.items);
check('the shipped gallery.json is valid', sv.ok, sv.error);
check('it has items', (sv.items || []).length > 0, (sv.items || []).length);

/* ---------- 2. الشيت اتشال فعلاً ---------- */
const appjs = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
const cfg = fs.readFileSync(path.join(ROOT, 'assets/js/config.js'), 'utf8');
check('app.js has no sheet branch', appjs.indexOf('sheetUrl') === -1 && appjs.indexOf('csvRows') === -1);
check('config.js has no sheet key', cfg.indexOf('sheetUrl') === -1 && cfg.indexOf('driveFolder') === -1);
check('app.js still reads the file', appjs.indexOf("fetch('/assets/data/gallery.json'") !== -1);

/* ---------- 3. التحقق ---------- */
const good = [
  { type: 'photo', src: 'assets/media/x.webp', capAr: 'صورة' },
  { type: 'video', src: 'assets/video/w.mp4', poster: 'assets/video/w.jpg', capAr: 'فيديو' },
  { type: 'fb', src: 'https://www.facebook.com/inshield/videos/123456', capAr: 'فيسبوك' }
];
check('valid items pass', gmod.validateItems(good).ok);
const bads = [
  ['bad type', [{ type: 'gif', src: 'assets/media/x.webp' }]],
  ['photo outside assets', [{ type: 'photo', src: 'https://evil.example/x.jpg' }]],
  ['video without poster', [{ type: 'video', src: 'assets/video/w.mp4' }]],
  ['video outside assets', [{ type: 'video', src: 'https://evil.example/w.mp4', poster: 'assets/video/w.jpg' }]],
  ['fb with a non-facebook link', [{ type: 'fb', src: 'https://example.com/v/1' }]],
  ['long caption', [{ type: 'photo', src: 'assets/media/x.webp', capAr: 'x'.repeat(141) }]],
  ['bad fit', [{ type: 'photo', src: 'assets/media/x.webp', fit: 'cover' }]],
  ['not a list', {}]
];
for (const [why, list] of bads) check('rejects: ' + why, gmod.validateItems(list).ok === false);

/* ---------- 4. الدخول والصلاحيات ---------- */
let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
let cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));
check('owner login', r.status === 200 && !!cookie, r.status);

r = await owner('/api/admin/gallery');
let got = await r.json();
check('owner reads the gallery', r.status === 200 && got.ok && got.items.length === sv.items.length, r.status);
check('no draft yet', got.hasDraft === false);
r = await call('/api/admin/gallery');
check('gallery needs a session', r.status === 401, r.status);

await owner('/api/admin/users/add', { method: 'POST', headers: J(), body: JSON.stringify({ user: 'gedit', temp: 'gedittemp123', perms: ['gallery.edit'] }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'gedit', p: 'gedittemp123' }) });
let ck = (r.headers.get('set-cookie') || '').split(';')[0];
await call('/api/admin/password', { method: 'POST', headers: Object.assign({ cookie: ck }, J()), body: JSON.stringify({ current: 'gedittemp123', next: 'geditpass1234', again: 'geditpass1234' }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'gedit', p: 'geditpass1234' }) });
ck = (r.headers.get('set-cookie') || '').split(';')[0];
const editor = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie: ck }, (o && o.headers) || {}) }));

check('gallery.edit reads the gallery', (await editor('/api/admin/gallery')).status === 200);
r = await editor('/api/admin/gallery/publish', { method: 'POST', headers: J(), body: '{}' });
check('gallery.edit cannot publish', r.status === 403 && (await r.json()).code === 'no_perm', r.status);

/* ---------- 5. مسودة ونشر ---------- */
const withNew = sv.items.concat([{ type: 'photo', src: 'assets/media/admin-new.webp', capAr: 'شغل جديد', capEn: 'New work' }]);
r = await editor('/api/admin/gallery/draft', { method: 'POST', headers: J(), body: JSON.stringify({ items: withNew }) });
check('editor saves a draft', r.status === 200 && (await r.clone().json()).ok, r.status);
got = await (await owner('/api/admin/gallery')).json();
check('the draft comes back', got.hasDraft === true && got.differs === true && got.items.length === withNew.length, got.items.length);
r = await editor('/api/admin/gallery/draft', { method: 'POST', headers: J(), body: JSON.stringify({ items: bads[0][1] }) });
check('an invalid draft is refused', r.status === 400, r.status);

store.set('img:admin-new.webp', new TextEncoder().encode('x'));
lastTree = null;
r = await owner('/api/admin/gallery/publish', { method: 'POST', headers: J(), body: JSON.stringify({ items: withNew }) });
const pub = await r.json();
check('publish succeeds', r.status === 200 && pub.ok, pub);
const paths = ((lastTree && lastTree.tree) || []).map((t) => t.path).sort();
check('the commit writes gallery.json and the new picture', paths.indexOf('assets/data/gallery.json') !== -1 && paths.indexOf('assets/media/admin-new.webp') !== -1, paths);
check('the commit touches nothing else', paths.length === 2, paths);
check('the draft is cleared', !store.has('gallery:draft'));
r = await owner('/api/admin/gallery/publish', { method: 'POST', headers: J(), body: JSON.stringify({ items: bads[3][1] }) });
check('publish refuses a video without a poster', r.status === 400, r.status);

/* ---------- 6. الرفع ---------- */
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
r = await owner('/api/admin/upload?dest=gallery', { method: 'POST', headers: Object.assign({ cookie }, { 'content-type': 'image/png', 'x-inshield': '1' }), body: png });
const up = await r.json();
check('upload to the gallery folder', r.status === 200 && /^assets\/media\/admin-[a-z0-9-]+\.png$/.test(up.path || ''), up);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
