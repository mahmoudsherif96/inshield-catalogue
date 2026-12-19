import fs from 'node:fs';
import path from 'node:path';

/* المحتوى في الـHTML: كل مسار حقيقي لازم يرجع اسم العربية وقطعها ورسمها
   وواتساب في الصفحة نفسها، مش shell فاضي بيتحل بجافاسكريبت. والروابط بين
   الموديل والماركة والسنة لازم تكون <a href> حقيقية.
   Run: HASH=... PW=... SESS=... node test/ssr.test.mjs */
const ROOT = path.resolve('.');
const dist = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp' };
const ASSETS = {
  async fetch(req) {
    const url = new URL(req.url);
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(dist, p);
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return new Response('', { status: 404 });
    return new Response(fs.readFileSync(file), { headers: { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' } });
  }
};
const store = new Map();
const KV = {
  async get(k, t) { if (t && typeof t === "object") t = t.type; if (!store.has(k)) return null; const v = store.get(k); if (t === 'json') return JSON.parse(new TextDecoder().decode(v)); return new TextDecoder().decode(v); },
  async put(k, v) { store.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); },
  async delete(k) { store.delete(k); }
};
globalThis.fetch = async () => new Response('{}', { status: 200 });
const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
const { slug } = await import(path.join(ROOT, 'worker/routes.js'));
const ORIGIN = 'https://inshield-catalogue.inshield-eg.workers.dev';

let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }
const get = async (p) => worker.fetch(new Request(ORIGIN + p), env, {});
const text = async (p) => { const r = await get(p); return { status: r.status, html: await r.text() }; };

const cat = JSON.parse(fs.readFileSync(path.join(dist, 'assets/data/catalogue.json'), 'utf8'));
const models = [];
for (const b of cat.brands) for (const m of (b.models || [])) models.push({ b, m });
const withPieces = models.filter((x) => (x.m.pieces || []).length);
const noPieces = models.filter((x) => !(x.m.pieces || []).length);
const pathOf = (x) => '/brands/' + x.b.id + '/' + slug(x.b.id, x.m.id);

check('catalogue has 677 models', models.length === 677, models.length);
/* كل صف في الكتالوج بقى معاه قطعه، فالسؤال مش «فيه صفوف من غير قطع؟» —
   السؤال إن مفيش صف بقطعة فاضية، وإن العدد ما ابتدش يقل. */
check('every model carries pieces and none is empty', withPieces.length === models.length && noPieces.length === 0, [withPieces.length, noPieces.length]);

/* ---------- موديل بقطع ---------- */
const one = withPieces.find((x) => x.m.handle) || withPieces[0];
const p1 = pathOf(one);
const r1 = await text(p1);
check('model page 200', r1.status === 200, r1.status);
check('model page hides the home shell', /<section id="view-home" hidden>/.test(r1.html), r1.html.slice(0, 200));
check('model page fills #view-app', /<section id="view-app">[\s\S]{500,}<\/section>/.test(r1.html));
const block = (() => { const a = r1.html.indexOf('<section id="view-app">'); const b = r1.html.indexOf('</main>'); return a < 0 ? '' : r1.html.slice(a, b > a ? b : undefined); })();
check('the block is inside #view-app', block.length > 1000, block.length);
const h1 = (block.match(/<h1[^>]*>[\s\S]*?<\/h1>/) || [''])[0];
check('h1 names the car', h1.includes(one.b.ar) && h1.includes(one.m.name), h1.slice(0, 200));
check('h1 names the piece count', h1.includes(String((one.m.pieces || []).length)), h1.slice(0, 200));
/* العنوان الإنجليزي بقى سطر نص تحت الـh1 مش جواه: الصفحة كانت بتتقري كعنوانين
   (عربي وانجليزي) في نفس الوقت. الاسم الإنجليزي لازم يفضل موجود في الصفحة،
   ولازم يبقى فيه h1 واحد بس. */
check('the page carries the English name', r1.html.includes(one.b.name) && /class="ap-en"[^>]*dir="ltr"/.test(r1.html), (r1.html.match(/class="ap-en"[^>]*>/) || [''])[0]);
check('the page has exactly one h1', (r1.html.match(/<h1[\s>]/g) || []).length === 1, (r1.html.match(/<h1[\s>]/g) || []).length);
/* العدد في العنوان لازم يبقى عدد الشارات المرقّمة (1,2,3-4,5-6,7,8,9-12 = 12)،
   مش عدد صفوف المجموعات (7) — ده كان الفرق اللي الزائر كان بيشوفه. */
const badgeCount = (one.m.pieces || []).reduce((sum, pc) => {
  const mm = String(pc.n || '').match(/^(\d+)\s*-\s*(\d+)$/);
  return sum + (mm ? (+mm[2]) - (+mm[1]) + 1 : 1);
}, 0);
check('h1 names the badge count, not the row count', h1.includes(String(badgeCount) + ' قطعة'), { badgeCount, h1: h1.slice(0, 120) });
for (const pc of (one.m.pieces || []).slice(0, 4)) {
  check('piece in the html: ' + pc.en, r1.html.includes(pc.en) && r1.html.includes(pc.ar), pc);
}
check('plate is a real <img> with alt naming the car', new RegExp('<img[^>]+src="/assets/img/(cards|pages)/[^"]+"[^>]+alt="[^"]*' + one.m.name).test(r1.html), (r1.html.match(/<img[^>]+>/g) || []).slice(0, 3));
check('whatsapp link is a real href', /<a[^>]+href="https:\/\/wa\.me\/[0-9]+\?text=/.test(r1.html));
check('breadcrumb links to the brand page', r1.html.includes('href="/brands/' + one.b.id + '"'), one.b.id);
const brandModelLinks = (block.match(new RegExp('href="/brands/' + one.b.id + '/[^"]+"', 'g')) || []);
check('links to sibling models of the same brand', brandModelLinks.length >= 3, brandModelLinks.slice(0, 5));
check('link to a year page', /<a href="\/years\/\d{4}">/.test(r1.html));
check('link to /models', r1.html.includes('href="/models"'));
check('no hash route links anywhere in the served page', !/href="#\//.test(r1.html), (r1.html.match(/href="#\/[^"]*"/g) || []).slice(0, 5));
const firstH1 = (r1.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || ['', ''])[1].replace(/<[^>]+>/g, '');
check('the first h1 in the page is the car, not the home slogan', firstH1.includes(one.m.name) && !firstH1.includes('حماية مش بتبان'), firstH1.slice(0, 80));
check('breadcrumb json-ld', /application\/ld\+json/.test(r1.html) && /BreadcrumbList/.test(r1.html));

/* ---------- موديل من غير قطع: «اسألنا» بس، من غير اختراع ----------
   الكتالوج دلوقتي كله بقطع، فالفحص ده بيتشغّل تاني أول ما يرجع صف من غير قطع. */
if (noPieces.length) {
  const two = noPieces[0];
  const p2 = pathOf(two);
  const r2 = await text(p2);
  check('ask-us page 200', r2.status === 200, r2.status);
  check('ask-us page is not noindex', !/noindex/.test(r2.html));
  check('ask-us h1 names the car', r2.html.includes(two.b.ar) && r2.html.includes(two.m.name));
  check('ask-us page has no invented piece list', !/class="kp-row"/.test(r2.html));
  check('ask-us page asks on whatsapp', /wa\.me/.test(r2.html));
} else {
  console.log('SKIP ask-us page: no row without pieces in the catalogue today');
}

/* ---------- ماركة وسنة ---------- */
const b1 = cat.brands[0];
const rb = await text('/brands/' + b1.id);
check('brand page 200', rb.status === 200, rb.status);
check('brand h1 names the brand', rb.html.includes(b1.ar || b1.name));
check('brand page links its models', rb.html.includes('href="' + pathOf(models.find((x) => x.b.id === b1.id)) + '"'));
const yr = await text('/years/2024');
check('year page 200', yr.status === 200, yr.status);
check('year page links models', /href="\/brands\/[^"]+\/[^"]+"/.test(yr.html));

/* ---------- أقسام ---------- */
const rm = await text('/models');
check('/models 200 and links models', rm.status === 200 && /href="\/brands\/[^"]+\/[^"]+"/.test(rm.html), rm.status);
const rbr = await text('/brands');
check('/brands 200 and links brands', rbr.status === 200 && rbr.html.includes('href="/brands/' + b1.id + '"'), rbr.status);
const rh = await text('/');
check('home keeps the shell as it is', !/<section id="view-home" hidden>/.test(rh.html));

/* ---------- ملف تأكيد Search Console ---------- */
const rv = await text('/googleff99a0882e0c6932.html');
check('verification file 200', rv.status === 200, rv.status);
check('verification file body is exactly the one line', rv.html.trim() === 'google-site-verification: googleff99a0882e0c6932.html', JSON.stringify(rv.html));

/* ---------- 404 ---------- */
const r4 = await text('/brands/kia/nope-2024');
check('unknown model is 404 + noindex', r4.status === 404 && /noindex/.test(r4.html), r4.status);

/* ---------- كل مسار في الخريطة بيرجع محتواه ---------- */
const sm = await text('/sitemap.xml');
const locs = [...sm.html.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(ORIGIN, ''));
const modelLocs = locs.filter((p) => /^\/brands\/[^/]+\/[^/]+$/.test(p));
check('sitemap lists 677 model paths', modelLocs.length === 677, modelLocs.length);
check('sitemap has no hash', !locs.some((p) => p.includes('#')));
let bad = [];
let bare = [];
for (const p of modelLocs) {
  const r = await get(p);
  const h = await r.text();
  if (r.status !== 200 || !/<section id="view-app">/.test(h) || !/<h1/.test(h)) bad.push(p);
  /* كل صفحة موديل لازم يكون فيها صورة: الرسم، أو صورة الصالون، أو جسم القطع
     لما مفيش ولا واحد منهم. صفحة من غير صورة بتبان مكسورة. */
  if (!/<figure class="ap-(art|photo|ask)/.test(h)) bare.push(p);
}
check('every sitemap model path returns content', bad.length === 0, bad.slice(0, 5));
check('no model page is served without a visual', bare.length === 0, bare.slice(0, 5));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
