import fs from 'node:fs';
import path from 'node:path';

/* الرئيسية من قايمة: قسم واحد على القايمة (الماتريال)، والباقي زي ما هو بالحرف.
   والأهم: الفالباك. لو القايمة باظت الصفحة بتتخدم من آخر نسخة ناجحة، ومفيش صفحة بيضا.
   Run: HASH=... PW=... SESS=... node test/home.test.mjs */
const ROOT = path.resolve('.');
/* الموقع المنشور بيخدم نسخة من الريبو نفسه (الديبلوي بينسخ assets و index.html
   زي ما هما). زمان كان التست بيخدم ./dist المحلي، ولما index.html اتغير النهاردة
   بقي بيقارن صفحة النهاردة بملف من امبارح ويفشل من غير عيب حقيقي. */
const dist = ROOT;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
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
let bustKV = () => {};
const KV = {
  async get(k, t) { if (t && typeof t === "object") t = t.type;
    if (!store.has(k)) return null;
    const v = store.get(k);
    if (t === 'json') return JSON.parse(new TextDecoder().decode(v));
    return new TextDecoder().decode(v);
  },
  async put(k, v) { store.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); bustKV(k); },
  async delete(k) { store.delete(k); bustKV(k); }
};
let lastTree = null;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    if (u.pathname.includes('/contents/')) return new Response('Not Found', { status: 404 });
    const body = init && init.body ? JSON.parse(init.body) : null;
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'h' } }));
    if (u.pathname.includes('/git/commits/h')) return new Response(JSON.stringify({ sha: 'h', tree: { sha: 't' } }));
    if (u.pathname.endsWith('/git/blobs')) return new Response(JSON.stringify({ sha: 'b1' }));
    if (u.pathname.endsWith('/git/trees')) { lastTree = body; return new Response(JSON.stringify({ sha: 't2' })); }
    if (u.pathname.endsWith('/git/commits')) return new Response(JSON.stringify({ sha: 'c' }));
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
    return new Response('Not found', { status: 404 });
  }
  return new Response('blocked', { status: 502 });
};

const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const workerMod = await import(path.join(ROOT, 'worker/index.js'));
const worker = workerMod.default;
bustKV = workerMod.resetKvMemo || (() => {});

let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }
function J(x) { return Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, x || {}); }
const call = (p, o) => worker.fetch(new Request('https://x.dev' + p, o), env);
const home = async () => (await call('/')).text();

const baseHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sectionRe = /<section[^>]*id="material"[^>]*>[\s\S]*?<\/section>/;

let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));

/* الأقسام بقت بتترسم على السيرفر، فالصفحة = الملف + الأقسام الخمسة.
   بنحسب المتوقع بنفس الدالة، فالاختبار بيثبت إن السيرفر عمل التحويل ده وبس. */
const { homeBlocks, fillHome } = await import(path.join(ROOT, 'worker/ssr.js'));
const catData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/catalogue.json'), 'utf8'));
const galData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/gallery.json'), 'utf8'));
const logoData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/brand-logos.json'), 'utf8'));
const manData = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/pages-manifest.json'), 'utf8'));
const cardHandles = new Set((manData.pages || []).filter((p) => p.handle && p.card && !p.missingFile).map((p) => p.handle));
const expectHome = (base) => fillHome(base, homeBlocks({
  cat: catData, cards: cardHandles,
  gallery: galData.items || [], logos: logoData.brands || {}
}));

/* ---------- 1. مفيش قايمة: الملف زي ما هو + الأقسام الخمسة ---------- */
let html = await home();
check('with no list the page is the file plus the five server-rendered sections', html === expectHome(baseHtml), { got: html.length, want: expectHome(baseHtml).length });
const cardCount = (html.match(/class="(?:feat-card|brand-card)[^"]*ssr-card/g) || []).length;
check('the served home carries real cards, not an empty shell', cardCount > 0, cardCount);
check('brand names are in the home HTML itself', html.indexOf(catData.brands[0].ar) !== -1, catData.brands[0].ar);
check('the category tiles are in the home HTML', /id="catGrid"><a class="cat-tile/.test(html));
check('the pieces block is in the home HTML', /id="kitGrid"><div class="pieces-ref-wrap"/.test(html));
check('the home HTML stays under 150KB', html.length < 150 * 1024, html.length);

/* ---------- 2. النشر: القسم بيتغير والباقي ما بيتلمسش ---------- */
const good = {
  material: {
    kind: 'material',
    order: 1,
    visible: true,
    fields: {
      h2: { ar: 'الماتريال بتاعتنا', en: 'Our material' },
      p: { ar: 'شرح جديد للماتريال.', en: 'A new line about the material.' },
      more: { ar: 'اعرف أكتر', en: 'Read more' }
    }
  }
};
lastTree = null;
r = await owner('/api/admin/home/publish', { method: 'POST', headers: J(), body: JSON.stringify({ sections: good }) });
const pub = await r.json();
check('publishing the section works', r.status === 200 && pub.ok === true, pub);
check('the commit carries the list, not the page', lastTree && lastTree.tree.length === 1 && lastTree.tree[0].path === 'assets/data/home.json', lastTree && lastTree.tree.map((t) => t.path));
html = await home();
check('the served page shows the new heading', html.indexOf('الماتريال بتاعتنا') !== -1);
check('the served page shows the new paragraph', html.indexOf('شرح جديد للماتريال.') !== -1);
const stripped = (h) => h.replace(sectionRe, '');
check('every other section is byte for byte the file', stripped(html) === stripped(expectHome(baseHtml)));

/* ---------- 3. بريك ١: حقل فاضي ---------- */
const emptyField = JSON.parse(JSON.stringify(good));
emptyField.material.fields.p.ar = '   ';
r = await owner('/api/admin/home/publish', { method: 'POST', headers: J(), body: JSON.stringify({ sections: emptyField }) });
const refused = await r.json();
check('an empty field is refused at publish, in words', r.status === 400 && /نص عربي فاضي/.test(refused.error || ''), refused.error);
check('a refused publish changes nothing on the page', (await home()).indexOf('شرح جديد للماتريال.') !== -1);

/* ---------- 4. بريك ٢: قايمة مكسورة في التخزين ---------- */
store.set('home:v1', new TextEncoder().encode('{ this is not json'));
html = await home();
check('a broken list serves the last good page, not a blank one', html.indexOf('شرح جديد للماتريال.') !== -1, html.slice(0, 120));
let health = await (await owner('/api/admin/home/health')).json();
check('the fallback is recorded with a reason', health.fallbacks.length >= 1 && /مقروءة|JSON/i.test(health.fallbacks[0].reason || ''), health.fallbacks[0]);
check('the record says which copy was served', health.fallbacks[0].served === 'last-good', health.fallbacks[0].served);

/* ---------- 5. بريك ٣: نوع قسم مش موجود ---------- */
store.set('home:v1', new TextEncoder().encode(JSON.stringify({ version: 1, sections: { material: { kind: 'nope', fields: good.material.fields } } })));
html = await home();
check('an unknown section kind also falls back', html.indexOf('شرح جديد للماتريال.') !== -1);
health = await (await owner('/api/admin/home/health')).json();
check('the unknown kind is recorded', /نوع قسم مش معروف/.test(health.fallbacks[0].reason || ''), health.fallbacks[0].reason);

/* ---------- 6. مفيش نسخة ناجحة ومفيش قايمة سليمة: ملف الصفحة ---------- */
store.delete('home:lastgood');
html = await home();
check('with no last good copy the file is served', html === baseHtml);
health = await (await owner('/api/admin/home/health')).json();
check('and that is recorded as the file being served', health.fallbacks[0].served === 'file', health.fallbacks[0].served);

/* ---------- 7. الرجوع للصح ---------- */
store.set('home:v1', new TextEncoder().encode(JSON.stringify({ version: 1, sections: good })));
html = await home();
check('a good list serves the edited page again', html.indexOf('شرح جديد للماتريال.') !== -1, html.slice(html.indexOf('id="material"'), html.indexOf('id="material"') + 200));

/* ---------- 8. الصلاحيات ---------- */
r = await call('/api/admin/home');
check('the section read needs a session', r.status === 401, r.status);

/* ---------- 9. السحب ما بيكتبش سطر صورة مش موجودة في الريبو ---------- */
import('node:child_process');
const { execFileSync } = await import('node:child_process');
const tmp = fs.mkdtempSync('/tmp/pullcheck-');
fs.mkdirSync(path.join(tmp, 'assets/data/interiors'), { recursive: true });
fs.mkdirSync(path.join(tmp, 'tools'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'tools/pull-published.mjs'), path.join(tmp, 'tools/pull-published.mjs'));
fs.writeFileSync(path.join(tmp, 'assets/data/catalogue.json'), JSON.stringify({ brands: [], featured: [], electric: { models: [] } }));
const fakeFetch = `globalThis.fetch = async (u) => new Response(JSON.stringify({ photos: { 'car-a': 'assets/img/interiors/not-here.webp', 'car-b': 'assets/img/interiors/here.webp' } }), { status: 200, headers: { 'content-type': 'application/json' } });`;
fs.writeFileSync(path.join(tmp, 'seed.mjs'), fakeFetch + '\nawait import("./tools/pull-published.mjs");');
fs.mkdirSync(path.join(tmp, 'assets/img/interiors'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'assets/img/interiors/here.webp'), 'x');
const outText = execFileSync(process.execPath, [path.join(tmp, 'seed.mjs')], { cwd: tmp, encoding: 'utf8' });
const led = JSON.parse(fs.readFileSync(path.join(tmp, 'assets/data/interiors/group-admin.json'), 'utf8'));
check('the pull writes the ledger entry only for a photo that is in the repo', led.entries.length === 1 && led.entries[0].model === 'car-b', led.entries);
check('and it says out loud which photo it left out', /not-here\.webp/.test(outText), outText.trim().slice(0, 160));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
