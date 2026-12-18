import fs from 'node:fs';
import path from 'node:path';

/* robots.txt وsitemap.xml: المسارين موجودين، الـXML سليم، وكل ماركة وموديل
   في الكتالوج ليهم لينك. الخريطة بتتولد من نفس الكتالوج، فالاختبار ده بيمسك
   أي ديبلوي بيسيب موديل برة الخريطة.
   Run: HASH=... PW=... SESS=... node test/seo.test.mjs */
const ROOT = path.resolve('.');
const dist = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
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
const ORIGIN = 'https://inshield-catalogue.inshield-eg.workers.dev';

let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }
const get = async (p) => worker.fetch(new Request(ORIGIN + p), env, {});

const robots = await get('/robots.txt');
const robotsText = await robots.text();
check('robots.txt 200', robots.status === 200, robots.status);
check('robots.txt is text/plain', (robots.headers.get('content-type') || '').startsWith('text/plain'), robots.headers.get('content-type'));
check('robots.txt allows the site', /^User-agent: \*$/m.test(robotsText) && /^Allow: \/$/m.test(robotsText), robotsText);
check('robots.txt keeps /admin out', /^Disallow: \/admin$/m.test(robotsText), robotsText);
check('robots.txt declares the sitemap', robotsText.includes('Sitemap: ' + ORIGIN + '/sitemap.xml'), robotsText);

const sm = await get('/sitemap.xml');
const xml = await sm.text();
check('sitemap.xml 200', sm.status === 200, sm.status);
check('sitemap.xml is xml', (sm.headers.get('content-type') || '').includes('xml'), sm.headers.get('content-type'));
check('sitemap.xml opens and closes urlset', xml.startsWith('<?xml') && xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">') && xml.trim().endsWith('</urlset>'), xml.slice(0, 120));
check('sitemap.xml url tags balance', (xml.match(/<url>/g) || []).length === (xml.match(/<\/url>/g) || []).length);

const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
check('sitemap has unique urls', locs.length === new Set(locs).size && locs.length > 0, locs.length);
check('sitemap has no unescaped characters', !locs.some((u) => /[<>&"]/.test(u)), locs.filter((u) => /[<>&"]/.test(u)).slice(0, 3));
check('sitemap starts at the home page', locs[0] === ORIGIN + '/', locs[0]);
check('sitemap has no hash urls', !locs.some((u) => u.includes('#')), locs.filter((u) => u.includes('#')).slice(0, 3));

const catRes = await get('/assets/data/catalogue.json');
const cat = await catRes.json();
const brands = (cat.brands || []).filter((b) => b && b.id);
const models = [];
for (const b of brands) for (const m of (b.models || [])) if (m && m.id) models.push(b.id + '/' + m.id);
const set = new Set(locs);
const missingBrands = brands.filter((b) => !set.has(ORIGIN + '/brands/' + encodeURIComponent(b.id)));
const missingModels = models.filter((k) => {
  const [b, m] = k.split('/');
  return !locs.some((u) => u.startsWith(ORIGIN + '/brands/' + b + '/'));
});
check('every brand page is in the sitemap (' + brands.length + ')', missingBrands.length === 0, missingBrands.slice(0, 3).map((b) => b.id));
check('every model page is in the sitemap (' + models.length + ')', missingModels.length === 0, missingModels.slice(0, 3));
check('sitemap carries lastmod', /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(xml), (xml.match(/<lastmod>[^<]*<\/lastmod>/) || [])[0]);
check('sitemap lists year pages', locs.some((u) => /\/years\/\d{4}$/.test(u)), locs.filter((u) => u.includes('/years/')).length);

/* ---- المسارات الحقيقية ---- */
const page = async (p) => {
  const r = await worker.fetch(new Request(ORIGIN + p, { headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' } }), env, {});
  return { status: r.status, headers: r.headers, body: await r.text() };
};
const modelPath = '/brands/bmw/x3-2026-2027';
const mp = await page(modelPath);
check('model path returns 200', mp.status === 200, mp.status);
check('model path is html', (mp.headers.get('content-type') || '').includes('text/html'), mp.headers.get('content-type'));
const title = (mp.body.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
check('model head names the car', title.includes('X3') && title.includes('حماية'), title);
check('model head has its own description', /<meta name="description" content="[^"]*X3/.test(mp.body), (mp.body.match(/<meta name="description"[^>]*>/) || [])[0]);
check('model head has a self canonical', mp.body.includes('<link rel="canonical" href="' + ORIGIN + modelPath + '">'), modelPath);
check('model head is indexable', !/<meta name="robots" content="noindex/.test(mp.body));

const bp = await page('/brands/bmw');
check('brand path returns 200', bp.status === 200, bp.status);
const bTitle = (bp.body.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
check('brand head differs from the model head', bTitle !== title && bTitle.length > 10, bTitle);

const nf = await page('/brands/kia/does-not-exist-2024');
check('unknown model is a 404', nf.status === 404, nf.status);
check('unknown model is noindex', /<meta name="robots" content="noindex/.test(nf.body));

const up = await worker.fetch(new Request(ORIGIN + '/Brands/BMW/', { headers: { accept: 'text/html' } }), env, {});
check('uppercase and trailing slash 301', up.status === 301, up.status);
check('301 lands on the lowercase path', (up.headers.get('location') || '') === '/brands/bmw', up.headers.get('location'));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
