import fs from 'node:fs';
import path from 'node:path';

/* السلايدر من التخزين: النشر بيحط الشرائح في التخزين، والرئيسية بتتولد منها وقت الطلب.
   فالتغيير بيبان على الموقع من غير كوميت ومن غير ديبلوي.
   Run: HASH=... PW=... SESS=... node test/slides-store.test.mjs */
const ROOT = path.resolve('.');
const dist = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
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
/* الكتابة المباشرة في المخزن الوهمي مش بتعدي على الـwrapper، فبتفضّي الكاش بإيدها. */
function putStore(k, v) { store['set'](k, v); bustKV(k); }
const KV = {
  async get(k, t) { if (t && typeof t === "object") t = t.type; if (!store.has(k)) return null; const v = store.get(k); if (t === 'json') return JSON.parse(new TextDecoder().decode(v)); if (t === 'arrayBuffer') return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength); return new TextDecoder().decode(v); },
  async put(k, v) { putStore(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); bustKV(k); },
  async delete(k) { store.delete(k); bustKV(k); }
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
    const body = init && init.body ? JSON.parse(init.body) : null;
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'h' } }));
    if (u.pathname.includes('/git/commits/h')) return new Response(JSON.stringify({ sha: 'h', tree: { sha: 't' } }));
    if (u.pathname.endsWith('/git/blobs')) return new Response(JSON.stringify({ sha: 'b' }));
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
const slidesMod = await import(path.join(ROOT, 'worker/slides.js'));

let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }
function J(x) { return Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, x || {}); }
const call = (p, o) => worker.fetch(new Request('https://x.dev' + p, o), env);
const home = async () => (await call('/')).text();

let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));

const baseHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const shipped = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/slides.json'), 'utf8')).slides;

/* الشرائح بقت بتشاور على صور اترفعت من اللوحة (admin-*) وبتقعد في التخزين،
   مش في الريبو لوحدها. النشر بيرفض شريحة صورتها مش في التخزين، فالتست بيحط
   صور الشرائح المنشورة في التخزين المزيف الأول، زي ما هي موجودة في الإنتاج. */
for (const s of shipped) {
  for (const p of [s.img, s.imgD]) {
    const base = String(p || '').split('/').pop();
    if (!/^admin-/.test(base)) continue;
    const f = path.join(ROOT, String(p));
    if (fs.existsSync(f)) putStore('img:' + base, new Uint8Array(fs.readFileSync(f)));
  }
}

/* ---------- 1. الصفحة قبل أي نشر: السلايدر زي ملفه ---------- */
let html = await home();
/* الرئيسية بقت بتحمل أقسامها من السيرفر كمان، فالمقارنة الحرفية مع الملف
   مش صالحة. اللي يهم هنا إن قسم السلايدر نفسه هو اللي في الملف. */
const sliderRe = /<section class="hero"[^>]*>[\s\S]*?<\/section>/;
const pageSlider = (sliderRe.exec(html) || [''])[0];
const fileSlider = (sliderRe.exec(baseHtml) || [''])[0];
check('with nothing published the slider is the page file', pageSlider.length > 0 && pageSlider === fileSlider, { got: pageSlider.length, want: fileSlider.length });

/* ---------- 2. النشر مع توكن مرفوض ---------- */
const ghReal = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) return new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 });
  return ghReal(input, init);
};
const edited = shipped.map((s) => Object.assign({}, s));
edited[0] = Object.assign({}, edited[0], { arH: 'عنوان جديد من اللوحة', enH: 'New headline from the panel' });
r = await owner('/api/admin/slides/publish', { method: 'POST', headers: J(), body: JSON.stringify({ slides: edited }) });
const pub = await r.json();
globalThis.fetch = ghReal;
check('publishing slides works with the repository token rejected', r.status === 200 && pub.ok === true, { status: r.status, body: pub });
check('the failed mirror is reported, not thrown', !!pub.commitError, pub.commitError);
const storeDoc = JSON.parse(await (await call('/api/published')).text());
check('the store carries the published slides', Array.isArray(storeDoc.slides) && storeDoc.slides.length === edited.length, storeDoc.slides && storeDoc.slides.length);

/* ---------- 3. الموقع بيوري الجديد من غير ديبلوي ---------- */
html = await home();
check('the served page shows the new headline', html.indexOf('عنوان جديد من اللوحة') !== -1);
check('the served page still has the same number of slides', (html.match(/<article class="hs-slide/g) || []).length === edited.length, (html.match(/<article class="hs-slide/g) || []).length);
check('the slider markup is the generator\'s, not hand written', html.indexOf(slidesMod.renderSlider(slidesMod.validateSlides(edited).slides).slice(0, 60)) !== -1);

/* ---------- 4. شرائح غلط: مفيش نشر ومفيش كسر ---------- */
const before = await home();
const bad = edited.map((s) => Object.assign({}, s));
bad[0] = Object.assign({}, bad[0], { img: 'https://evil.example/x.jpg' });
r = await owner('/api/admin/slides/publish', { method: 'POST', headers: J(), body: JSON.stringify({ slides: bad }) });
check('a slide with a bad image is refused in words', r.status === 400 && /assets\/img\/hero/.test((await r.json()).error || ''), r.status);
check('a refused publish leaves the page as it was', (await home()) === before);

/* ---------- 5. تخزين فيه شرائح بايظة: الفالباك ---------- */
putStore('published:v1', new TextEncoder().encode(JSON.stringify({ version: 1, slides: [{ id: 'x', kind: 'nope', img: 'assets/img/hero/a.jpg' }] })));
html = await home();
check('a broken slide in the store falls back to the last good page', html.indexOf('عنوان جديد من اللوحة') !== -1, html.slice(0, 80));
const health = await (await owner('/api/admin/home/health')).json();
check('the fallback is recorded', (health.fallbacks || []).length >= 1 && /شرائح/.test(health.fallbacks[0].reason || ''), health.fallbacks[0]);

/* ---------- 6. الرجوع ---------- */
putStore('published:v1', new TextEncoder().encode(JSON.stringify({ version: 1, slides: edited })));
check('a good store serves the edited slider again', (await home()).indexOf('عنوان جديد من اللوحة') !== -1);

/* ---------- 7. صورة شريحة مرفوعة من اللوحة بتتخدم من التخزين ---------- */
putStore('img:admin-hero-proof.webp', new TextEncoder().encode('hero-bytes'));
const heroRes = await call('/assets/img/hero/admin-hero-proof.webp');
check('an uploaded slide picture is served from the store', heroRes.status === 200 && (await heroRes.text()) === 'hero-bytes', heroRes.status);
putStore('img:admin-media-proof.webp', new TextEncoder().encode('media-bytes'));
const mediaRes = await call('/assets/media/admin-media-proof.webp');
check('an uploaded gallery picture is served from the store', mediaRes.status === 200 && (await mediaRes.text()) === 'media-bytes', mediaRes.status);

/* ---------- 8. اللوحة بتقرا اللي الموقع بيخدمه، مش ملف الديبلوي ---------- */
putStore('published:v1', new TextEncoder().encode(JSON.stringify({ version: 1, slides: edited })));
const readout = await (await owner('/api/admin/slides')).json();
check('the panel readout is the published set, not the deploy-time file', readout.slides.length === edited.length && readout.slides[0].arH === 'عنوان جديد من اللوحة', { n: readout.slides.length, arH: readout.slides[0] && readout.slides[0].arH });
check('the panel counts the published set as shipped', readout.shipped[0].arH === 'عنوان جديد من اللوحة');
check('so it shows no unpublished changes after a publish', readout.hasDraft === false && readout.differs === false, { hasDraft: readout.hasDraft, differs: readout.differs });
r = await owner('/api/admin/slides/publish', { method: 'POST', headers: J(), body: JSON.stringify({ slides: readout.slides }) });
check('a second publish from what the panel shows keeps the change', r.status === 200 && (await home()).indexOf('عنوان جديد من اللوحة') !== -1, r.status);
const again = await (await owner('/api/admin/slides')).json();
check('and the panel still shows the published set afterwards', again.slides[0].arH === 'عنوان جديد من اللوحة', again.slides[0] && again.slides[0].arH);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
