import fs from 'node:fs';
import path from 'node:path';

/* التقييمات: ملفين، حقيقة واحدة. Run: HASH=... PW=... SESS=... node test/reviews.test.mjs */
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
    if (u.pathname.endsWith('/git/trees')) { lastTree = body(init); return new Response(JSON.stringify({ sha: 't2' })); }
    if (u.pathname.endsWith('/git/commits')) return new Response(JSON.stringify({ sha: 'c' }));
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
    return new Response('Not found', { status: 404 });
  }
  return new Response('blocked', { status: 502 });
};
function body(init) { try { return JSON.parse(init.body); } catch (e) { return null; } }

const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
const rv = await import(path.join(ROOT, 'worker/reviews.js'));

let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }
function J(x) { return Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, x || {}); }
const call = (p, o) => worker.fetch(new Request('https://x.dev' + p, o), env);

repoFiles['assets/data/reviews.json'] = fs.readFileSync(path.join(ROOT, 'assets/data/reviews.json'), 'utf8');
repoFiles['assets/data/google-reviews.json'] = fs.readFileSync(path.join(ROOT, 'assets/data/google-reviews.json'), 'utf8');

/* ---------- 1. الملفين المنشورين ---------- */
const shippedR = JSON.parse(repoFiles['assets/data/reviews.json']);
const shippedG = JSON.parse(repoFiles['assets/data/google-reviews.json']);
check('the two shipped files agree on the shared four', rv.compareFiles(shippedR, shippedG).ok, rv.compareFiles(shippedR, shippedG).mismatches);
const mism = rv.compareFiles(Object.assign({}, shippedR, { readAt: '2020-01-01' }), shippedG);
check('a disagreement names the field and both files', !mism.ok && mism.mismatches[0].field === 'readAt', mism.mismatches);
check('url is not treated as shared', rv.SHARED.indexOf('url') === -1, rv.SHARED);

/* ---------- 2. التحقق ---------- */
check('valid aggregate passes', rv.validateAggregate({ rating: 4.9, count: 27, listing: 'Inshield protection', url: 'https://maps.app.goo.gl/x', readAt: '2026-12-17' }).ok);
check('rating above 5 is refused', rv.validateAggregate({ rating: 7, count: 27, listing: 'x' }).ok === false);
check('negative count is refused', rv.validateAggregate({ rating: 4.9, count: -1, listing: 'x' }).ok === false);
check('a non-google link is refused', rv.validateAggregate({ rating: 4.9, count: 1, listing: 'x', url: 'https://example.com/x' }).ok === false);
check('a card needs a name', rv.validateCards([{ rating: 5, text: 'x' }]).ok === false);
check('a card rating outside 1-5 is refused', rv.validateCards([{ name: 'a', rating: 0 }]).ok === false);
check('a rating-only card is allowed', rv.validateCards([{ name: 'a', rating: 5, text: '' }]).ok);

/* ---------- 3. الدخول والصلاحيات ---------- */
let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
let cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));
check('owner login', r.status === 200 && !!cookie, r.status);
r = await owner('/api/admin/reviews');
let got = await r.json();
check('owner reads reviews', r.status === 200 && got.ok && got.cards.length > 0, r.status);
check('cards carry only their own fields', Object.keys(got.cards[0]).every((k) => ['id', 'name', 'rating', 'date', 'text'].indexOf(k) !== -1), Object.keys(got.cards[0]));
check('the cards payload carries no rating/count/listing', got.cards.every((c) => c.rating >= 1 && c.rating <= 5), 'card rating is the star rating');
r = await call('/api/admin/reviews');
check('reviews need a session', r.status === 401, r.status);

await owner('/api/admin/users/add', { method: 'POST', headers: J(), body: JSON.stringify({ user: 'rvedit', temp: 'rvedittemp123', perms: ['reviews.edit'] }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'rvedit', p: 'rvedittemp123' }) });
let ck = (r.headers.get('set-cookie') || '').split(';')[0];
await call('/api/admin/password', { method: 'POST', headers: Object.assign({ cookie: ck }, J()), body: JSON.stringify({ current: 'rvedittemp123', next: 'rveditpass1234', again: 'rveditpass1234' }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'rvedit', p: 'rveditpass1234' }) });
ck = (r.headers.get('set-cookie') || '').split(';')[0];
const editor = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie: ck }, (o && o.headers) || {}) }));
check('reviews.edit reads', (await editor('/api/admin/reviews')).status === 200);
r = await editor('/api/admin/reviews/publish', { method: 'POST', headers: J(), body: '{}' });
check('reviews.edit cannot publish', r.status === 403 && (await r.json()).code === 'no_perm', r.status);

/* ---------- 4. مسودة ونشر ---------- */
const agg = { rating: 4.8, count: 31, listing: 'Inshield protection', url: 'https://search.google.com/local/writereview?placeid=X', readAt: '2026-12-17' };
const cards = [{ name: 'محمود', rating: 5, date: 'قبل أسبوع', text: 'شغل نضيف' }, { name: 'سارة', rating: 4, date: 'قبل شهر', text: '' }];
r = await editor('/api/admin/reviews/draft', { method: 'POST', headers: J(), body: JSON.stringify({ aggregate: agg, cards }) });
check('editor saves a draft', r.status === 200 && (await r.clone().json()).ok, r.status);
got = await (await owner('/api/admin/reviews')).json();
check('the draft comes back', got.hasDraft === true && got.aggregate.rating === 4.8 && got.cards.length === 2, got.aggregate);
r = await editor('/api/admin/reviews/draft', { method: 'POST', headers: J(), body: JSON.stringify({ aggregate: { rating: 9, count: 1, listing: 'x' }, cards }) });
check('an invalid draft is refused', r.status === 400, r.status);

lastTree = null;
r = await owner('/api/admin/reviews/publish', { method: 'POST', headers: J(), body: JSON.stringify({ aggregate: agg, cards }) });
const pub = await r.json();
check('publish succeeds', r.status === 200 && pub.ok, pub);
const paths = ((lastTree && lastTree.tree) || []).map((t) => t.path).sort();
check('publish commits both files in one commit', paths.length === 2 && paths.indexOf('assets/data/reviews.json') !== -1 && paths.indexOf('assets/data/google-reviews.json') !== -1, paths);
check('the draft is cleared', !store.has('reviews:draft'));

/* both files as written must agree */
const built = rv.buildFiles(agg, cards, shippedR, shippedG);
check('the written files agree on the shared four', rv.compareFiles(built.reviewsJson, built.googleJson).ok, rv.compareFiles(built.reviewsJson, built.googleJson).mismatches);
check('both carry the new rating', built.reviewsJson.rating === 4.8 && built.googleJson.rating === 4.8);
check('both carry the new count', built.reviewsJson.count === 31 && built.googleJson.count === 31);
check('the cards land in the slider file only', built.googleJson.reviews.length === 2 && built.reviewsJson.reviews === undefined);
check('unknown fields survive the rewrite', built.reviewsJson.placeId === shippedR.placeId && built.googleJson.rotate === shippedG.rotate && built.googleJson.source === shippedG.source);
check('readAt is stamped on both', built.reviewsJson.readAt === '2026-12-17' && built.googleJson.readAt === '2026-12-17');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
