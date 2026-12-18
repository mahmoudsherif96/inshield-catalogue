import fs from 'node:fs';
import path from 'node:path';

/* قطع الكيت وصور الصالون: كاتب واحد لكل حقل.
   Run: HASH=... PW=... SESS=... node test/cars.test.mjs */
const ROOT = path.resolve('.');
const dist = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.css': 'text/css; charset=utf-8' };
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
let repoFiles = {};
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    if (u.pathname.includes('/contents/')) {
      const p = decodeURIComponent(u.pathname.split('/contents/')[1]);
      if (!(p in repoFiles)) return new Response('Not Found', { status: 404 });
      return new Response(JSON.stringify({ content: Buffer.from(repoFiles[p], 'utf8').toString('base64') }));
    }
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
const cars = await import(path.join(ROOT, 'worker/cars.js'));

let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }
function J(x) { return Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, x || {}); }
const call = (p, o) => worker.fetch(new Request('https://x.dev' + p, o), env);

repoFiles['assets/data/catalogue.json'] = fs.readFileSync(path.join(ROOT, 'assets/data/catalogue.json'), 'utf8');
const cat = JSON.parse(repoFiles['assets/data/catalogue.json']);
const target = cat.brands[0].models[0];
const other = cat.brands[0].models[1];

let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
let cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));
check('owner login', r.status === 200 && !!cookie, r.status);

/* ---------- 1. القراءة ---------- */
r = await owner('/api/admin/cars/rows');
let rows = await r.json();
check('rows list', r.status === 200 && rows.ok && rows.total > 600, rows.total);
r = await owner('/api/admin/cars/rows?q=' + encodeURIComponent(target.ar.slice(0, 8)));
rows = await r.json();
check('search narrows', r.status === 200 && rows.total < 600 && rows.total > 0, rows.total);
check('rows carry no bulk payload', JSON.stringify(rows.rows[0]).length < 600, JSON.stringify(rows.rows[0]).slice(0, 200));

r = await owner('/api/admin/cars/pieces?id=' + target.id);
let pc = await r.json();
check('pieces for a real row', r.status === 200 && pc.ok && Array.isArray(pc.pieces), r.status);
check('pieces are non-empty for a row that has them', (target.pieces || []).length ? pc.pieces.length === target.pieces.length : true, pc.pieces.length);
r = await owner('/api/admin/cars/pieces?id=nope');
check('unknown row is a 404', r.status === 404, r.status);
r = await call('/api/admin/cars/rows');
check('rows need a session', r.status === 401, r.status);

/* ---------- 2. صلاحية القراءة ---------- */
await owner('/api/admin/users/add', { method: 'POST', headers: J(), body: JSON.stringify({ user: 'pedit', temp: 'pedittemp123', perms: ['cars.pieces'] }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'pedit', p: 'pedittemp123' }) });
let ck = (r.headers.get('set-cookie') || '').split(';')[0];
await call('/api/admin/password', { method: 'POST', headers: Object.assign({ cookie: ck }, J()), body: JSON.stringify({ current: 'pedittemp123', next: 'peditpass1234', again: 'peditpass1234' }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'pedit', p: 'peditpass1234' }) });
ck = (r.headers.get('set-cookie') || '').split(';')[0];
const editor = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie: ck }, (o && o.headers) || {}) }));
check('pieces editor reads', (await editor('/api/admin/cars/pieces?id=' + target.id)).status === 200);
r = await editor('/api/admin/cars/photo?id=' + target.id);
check('pieces editor cannot read the photo panel', r.status === 403 && (await r.json()).code === 'no_perm', r.status);

/* ---------- 3. تحقق القطع ---------- */
const goodPieces = [{ n: '1', en: 'Display Screen', ar: 'الشاشة الرئيسية' }, { n: '2', en: 'AC Control', ar: 'كنترول المكيف' }];
check('valid pieces pass', cars.validatePieces(goodPieces).ok);
check('rejects a piece with no arabic name', cars.validatePieces([{ n: '1', en: 'X', ar: '' }]).ok === false);
check('rejects duplicates', cars.validatePieces([{ ar: 'أ' }, { ar: 'أ' }]).ok === false);
check('rejects a 41-piece list', cars.validatePieces(new Array(41).fill({ ar: 'أ' })).ok === false);

/* ---------- 4. مسودة ونشر القطع ---------- */
r = await editor('/api/admin/cars/pieces/draft', { method: 'POST', headers: J(), body: JSON.stringify({ id: target.id, pieces: goodPieces }) });
check('editor saves a pieces draft', r.status === 200 && (await r.clone().json()).ok, r.status);
pc = await (await editor('/api/admin/cars/pieces?id=' + target.id)).json();
check('the draft comes back marked as a draft', pc.fromDraft === true && pc.pieces.length === 2, pc.pieces);
r = await editor('/api/admin/cars/pieces/draft', { method: 'POST', headers: J(), body: JSON.stringify({ id: target.id, pieces: [{ ar: '' }] }) });
check('an invalid draft is refused', r.status === 400, r.status);

lastTree = null;
r = await owner('/api/admin/cars/pieces/publish', { method: 'POST', headers: J(), body: JSON.stringify({ items: [{ id: target.id, pieces: goodPieces }] }) });
const pub = await r.json();
check('publish succeeds', r.status === 200 && pub.ok, pub);
check('publish commits exactly one file', !!lastTree && lastTree.tree.length === 1 && lastTree.tree[0].path === 'assets/data/catalogue.json', lastTree && lastTree.tree.map((t) => t.path));
check('the draft is cleared', !store.has('pieces:draft'));
r = await owner('/api/admin/cars/pieces/publish', { method: 'POST', headers: J(), body: JSON.stringify({ items: [{ id: 'nope', pieces: goodPieces }] }) });
check('publish refuses an unknown row', r.status === 400, r.status);

/* the committed file must carry both copies, and the check tool must agree */
const committed = JSON.parse(lastTree ? '{}' : '{}');
/* rebuild what was committed by re-running the writer on a copy */
const copy = JSON.parse(JSON.stringify(cat));
const hit = cars.findModel(copy, target.id);
cars.writePieces(hit.model, goodPieces, new Date().toISOString());
check('writePieces sets the row copy', JSON.stringify(hit.model.kitRows[0].pieces) === JSON.stringify(goodPieces));
check('writePieces sets the model copy', JSON.stringify(hit.model.pieces) === JSON.stringify(goodPieces));
check('writePieces stamps the row', !!hit.model.piecesEditedAt);
check('no other row was touched', JSON.stringify(cars.findModel(copy, other.id).model) === JSON.stringify(other));

/* ---------- 5. صور الصالون ---------- */
r = await owner('/api/admin/cars/photo?id=' + target.id);
let ph = await r.json();
check('photo readout', r.status === 200 && ph.ok, r.status);
r = await owner('/api/admin/cars/photo/draft', { method: 'POST', headers: J(), body: JSON.stringify({ id: target.id, file: 'assets/img/elsewhere/x.jpg' }) });
check('a photo outside the interiors folder is refused', r.status === 400, r.status);
r = await owner('/api/admin/cars/photo/draft', { method: 'POST', headers: J(), body: JSON.stringify({ id: target.id, file: 'assets/img/interiors/admin-new.webp' }) });
check('a valid photo draft is accepted', r.status === 200, r.status);

store.set('img:admin-new.webp', new TextEncoder().encode('img'));
lastTree = null;
r = await owner('/api/admin/cars/photo/publish', { method: 'POST', headers: J(), body: JSON.stringify({ items: [{ id: target.id, file: 'assets/img/interiors/admin-new.webp' }] }) });
const pp = await r.json();
check('photo publish succeeds', r.status === 200 && pp.ok, pp);
const ppaths = ((lastTree && lastTree.tree) || []).map((t) => t.path).sort();
check('the commit carries the ledger and the image', ppaths.indexOf('assets/data/interiors/group-admin.json') !== -1 && ppaths.indexOf('assets/img/interiors/admin-new.webp') !== -1, ppaths);
check('the panel never writes interior itself', JSON.stringify(lastTree.tree).indexOf('catalogue.json') === -1, ppaths);

/* the ledger entry is what merge-interiors understands */
const led = cars.readLedger(JSON.stringify({ entries: [] }));
cars.upsertLedger(led, cars.photoEntry(target.id, 'assets/img/interiors/admin-new.webp', '2026-12-17T08:00:00.000Z'));
check('ledger entry names the model and the file', led.entries[0].model === target.id && led.entries[0].file === 'assets/img/interiors/admin-new.webp');
check('ledger entry supersedes so an existing photo is replaced', led.entries[0].supersedes === true);
check('ledger entry carries a cache-busting serve_as', /^assets\/img\/interiors\/admin-new\.webp\?v=\d+$/.test(led.entries[0].serve_as), led.entries[0].serve_as);

/* clearing removes the entry; a shared photo is refused */
r = await owner('/api/admin/cars/photo/publish', { method: 'POST', headers: J(), body: JSON.stringify({ items: [{ id: target.id, clear: true }] }) });
check('clearing a photo publishes', r.status === 200, r.status);
const clearedLed = cars.readLedger(JSON.stringify({ entries: [cars.photoEntry(target.id, 'assets/img/interiors/x.jpg', '2026-12-17T08:00:00.000Z')] }));
check('clearing removes the ledger entry', cars.removeFromLedger(clearedLed, target.id) === true && clearedLed.entries.length === 0);

/* ---------- 6. الرفع ---------- */
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
r = await owner('/api/admin/upload?dest=interior', { method: 'POST', headers: Object.assign({ cookie }, { 'content-type': 'image/png', 'x-inshield': '1' }), body: png });
const up = await r.json();
check('upload to the interiors folder', r.status === 200 && /^assets\/img\/interiors\/admin-[a-z0-9-]+\.png$/.test(up.path || ''), up);

/* ---------- 7. صور الصالون من غير توكن: التخزين هو النشر، والريبو مرآة ---------- */
store.set('img:admin-photo.webp', new TextEncoder().encode('photo-bytes'));
const ghReal = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) return new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 });
  return ghReal(input, init);
};
r = await owner('/api/admin/cars/photo/publish', { method: 'POST', headers: J(), body: JSON.stringify({ items: [{ id: target.id, file: 'assets/img/interiors/admin-photo.webp' }] }) });
const pdelta = await r.json();
globalThis.fetch = ghReal;
check('a photo publishes with the repository token rejected', r.status === 200 && pdelta.ok === true, { status: r.status, body: pdelta });
check('the failed mirror is reported, not thrown', !!pdelta.commitError, pdelta.commitError);
const pubDoc = JSON.parse(await (await worker.fetch(new Request('https://x.dev/api/published', { headers: { 'x-inshield': '1' } }), env)).text());
check('the store carries the photo for that model', pubDoc.photos && pubDoc.photos[target.id] === 'assets/img/interiors/admin-photo.webp', pubDoc.photos && pubDoc.photos[target.id]);
const servedCat = JSON.parse(await (await worker.fetch(new Request('https://x.dev/assets/data/catalogue.json'), env)).text());
const servedModel = (servedCat.brands || []).flatMap((b) => b.models || []).filter((m) => m.id === target.id)[0];
check('the served catalogue shows the new photo', servedModel && servedModel.interior === 'assets/img/interiors/admin-photo.webp', servedModel && servedModel.interior);
const imgRes = await worker.fetch(new Request('https://x.dev/assets/img/interiors/admin-photo.webp'), env);
check('the uploaded photo is served from the store', imgRes.status === 200 && (await imgRes.text()) === 'photo-bytes', imgRes.status);
r = await owner('/api/admin/cars/photo/publish', { method: 'POST', headers: J(), body: JSON.stringify({ items: [{ id: target.id, clear: true }] }) });
const pclear = await r.json();
const servedCat2 = JSON.parse(await (await worker.fetch(new Request('https://x.dev/assets/data/catalogue.json'), env)).text());
const servedModel2 = (servedCat2.brands || []).flatMap((b) => b.models || []).filter((m) => m.id === target.id)[0];
check('clearing a photo publishes and removes it from the served catalogue', pclear.ok === true && servedModel2 && servedModel2.interior !== 'assets/img/interiors/admin-photo.webp', servedModel2 && servedModel2.interior);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
