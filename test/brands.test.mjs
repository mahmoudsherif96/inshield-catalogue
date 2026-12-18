import fs from 'node:fs';
import path from 'node:path';

/* الماركات: الاسم العربي واللاتيني، والترتيب، والعلامة.
   Run: HASH=... PW=... SESS=... node test/brands.test.mjs */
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
  async get(k, t) { if (t && typeof t === 'object') t = t.type; if (!store.has(k)) return null; const v = store.get(k); if (t === 'json') return JSON.parse(new TextDecoder().decode(v)); return new TextDecoder().decode(v); },
  async put(k, v) { store.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); },
  async delete(k) { store.delete(k); }
};
globalThis.fetch = async (input) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'h' } }));
    if (u.pathname.includes('/git/commits/h')) return new Response(JSON.stringify({ sha: 'h', tree: { sha: 't' } }));
    if (u.pathname.endsWith('/git/blobs')) return new Response(JSON.stringify({ sha: 'b' }));
    if (u.pathname.endsWith('/git/trees')) return new Response(JSON.stringify({ sha: 't2' }));
    if (u.pathname.endsWith('/git/commits')) return new Response(JSON.stringify({ sha: 'c' }));
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
    return new Response('Not found', { status: 404 });
  }
  return new Response('blocked', { status: 502 });
};

const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS || 's', GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
async function call(p, o = {}) { return worker.fetch(new Request('https://x.dev' + p, o), env); }
const J = { 'content-type': 'application/json', 'x-inshield': '1' };

let fails = 0;
function ok(name, cond, extra) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  <<< ' + JSON.stringify(extra))); if (!cond) fails++; }

const repoCat = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/catalogue.json'), 'utf8'));
const repoBrands = repoCat.brands;
const logoDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/brand-logos.json'), 'utf8'));

/* 1. المنطق نفسه، من غير شبكة */
const B = await import(path.join(ROOT, 'worker/brands.js'));
const ids = repoBrands.map((b) => b.id);
ok('1a الشحن بيقرا الـid والاسمين من الكتالوج', B.shippedBrands(repoCat).length === repoBrands.length && B.shippedBrands(repoCat)[0].id === repoBrands[0].id);
ok('1b ماركة مش في الكتالوج بتترفض', B.validateBrands({ names: { 'nope-x': { ar: 'ا', name: 'A' } } }, ids).ok === false);
ok('1c الاسم العربي الفاضي بيترفض', B.validateBrands({ names: { [ids[0]]: { ar: '  ', name: 'X' } } }, ids).ok === false);
ok('1d الاسم الطويل بيترفض', B.validateBrands({ names: { [ids[0]]: { ar: 'ا'.repeat(61), name: 'X' } } }, ids).ok === false);
ok('1e الترتيب المكرر بيتشال', JSON.stringify(B.validateBrands({ names: {}, order: [ids[2], ids[0], ids[2]] }, ids).order) === JSON.stringify([ids[2], ids[0]]));
ok('1f ترتيب فيه ماركة مش موجودة بيترفض', B.validateBrands({ names: {}, order: [ids[0], 'zzz'] }, ids).ok === false);
{
  const cat = JSON.parse(JSON.stringify({ brands: repoBrands }));
  B.applyBrands(cat, { names: { [ids[0]]: { ar: 'اسم جديد', name: 'New Name' } }, order: [ids[3], ids[1]] });
  ok('1g الاسم بيتطبق', cat.brands.find((b) => b.id === ids[0]).ar === 'اسم جديد' && cat.brands.find((b) => b.id === ids[0]).name === 'New Name');
  ok('1h الترتيب بيتطبق واللي مش مذكور بيفضل بعده', cat.brands[0].id === ids[3] && cat.brands[1].id === ids[1] && cat.brands.length === repoBrands.length);
  ok('1i الـid ما بيتغيرش', cat.brands.map((b) => b.id).sort().join() === ids.slice().sort().join());
}
{
  const doc = JSON.parse(JSON.stringify(logoDoc));
  B.applyBrandMarks(doc, { [ids[0]]: 'assets/img/brands/admin-abc.webp' });
  ok('1j العلامة المنشورة بتحل محل الأصلية', doc.brands[ids[0]].file === 'assets/img/brands/admin-abc.webp');
  ok('1k ملف مش من اللوحة بيترفض', B.isUploadedMark('assets/img/brands/brand-abarth.webp') === false && B.isUploadedMark('assets/img/brands/admin-abc.webp') === true);
  ok('1l ../ في المسار بيترفض', B.isUploadedMark('assets/img/brands/../../secret.webp') === false);
}

/* 2. من غير تسجيل دخول مفيش ماركات */
{
  const r = await call('/api/admin/brands');
  ok('2a من غير دخول 401', r.status === 401, r.status);
}

/* 3. اللوحة: المسودة ما بتغيّرش الموقع، والنشر بيغيّره */
let r = await call('/api/admin/login', { method: 'POST', headers: J, body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));

const servedBrands = async () => (await (await call('/assets/data/catalogue.json')).json()).brands;
const before = await servedBrands();
ok('3a الموقع بيخدم نفس ماركات الريبو قبل أي تعديل', JSON.stringify(before.map((b) => [b.id, b.ar, b.name])) === JSON.stringify(repoBrands.map((b) => [b.id, b.ar, b.name])));

let g = await (await owner('/api/admin/brands')).json();
ok('3b اللوحة بتعرض كل الماركات', g.ok && g.rows.length === repoBrands.length, g.rows && g.rows.length);
ok('3c مفيش مسودة في الأول', g.hasDraft === false && g.differs === false);

const target = repoBrands[5];
const renamed = 'ماركة معدّلة ' + target.id;
let d = await (await owner('/api/admin/brands/draft', { method: 'POST', headers: J, body: JSON.stringify({ names: { [target.id]: { ar: renamed, name: 'Renamed Marque' } }, order: [], marks: {} }) })).json();
ok('3d الحفظ في المسودة بينجح', d.ok === true, d);
let mid = await servedBrands();
ok('3e المسودة ما بتغيّرش الموقع', mid.find((b) => b.id === target.id).ar === target.ar);
g = await (await owner('/api/admin/brands')).json();
ok('3f اللوحة بتعرض المسودة والفرق', g.rows.find((b) => b.id === target.id).ar === renamed && g.differs === true && g.hasDraft === true);
ok('3g اللوحة بتقول اللي على الموقع لسه زي ما هو', g.live.find((b) => b.id === target.id).ar === target.ar);

let p = await (await owner('/api/admin/brands/publish', { method: 'POST', headers: J, body: JSON.stringify({ names: { [target.id]: { ar: renamed, name: 'Renamed Marque' } }, order: [], marks: {} }) })).json();
ok('3h النشر بينجح', p.ok === true, p);
const after = await servedBrands();
ok('3i الاسم المنشور بيوصل للموقع', after.find((b) => b.id === target.id).ar === renamed && after.find((b) => b.id === target.id).name === 'Renamed Marque');
ok('3j نفس عدد الماركات ونفس الـids', after.length === repoBrands.length && after.map((b) => b.id).sort().join() === repoBrands.map((b) => b.id).sort().join());
ok('3k الماركات التانية ما اتغيرتش', after.filter((b) => b.id !== target.id).every((b) => { const o = repoBrands.find((x) => x.id === b.id); return o && o.ar === b.ar && o.name === b.name; }));
{
  const html = await (await call('/brands')).text();
  ok('3l صفحة الماركات بتعرض الاسم المنشور', html.includes(renamed), renamed);
  const bpage = await (await call('/brands/' + target.id)).text();
  ok('3m صفحة الماركة نفسها بتعرض الاسم المنشور', bpage.includes(renamed));
  const home = await (await call('/')).text();
  ok('3n الرئيسية بتعرض الاسم المنشور', home.includes(renamed));
}

/* 4. الترتيب */
{
  const order = repoBrands.map((b) => b.id).slice().reverse();
  const j = await (await owner('/api/admin/brands/publish', { method: 'POST', headers: J, body: JSON.stringify({ names: {}, order: order, marks: {} }) })).json();
  ok('4a نشر الترتيب بينجح', j.ok === true, j);
  const s = await servedBrands();
  ok('4b الموقع بيخدم الترتيب الجديد', s.map((b) => b.id).join() === order.join());
  const html = await (await call('/brands')).text();
  ok('4c صفحة الماركات بترتيبها الجديد', html.indexOf(order[0]) > -1 && html.indexOf(order[0]) < html.indexOf(order[order.length - 1]));
}

/* 5. العلامة: اللي بيرفع من اللوحة بيتخدم من التخزين */
{
  const up = await (await owner('/api/admin/upload?dest=brand', { method: 'POST', headers: { 'content-type': 'image/png', 'x-inshield': '1' }, body: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]) })).json();
  ok('5a الرفع بيرجع مسار الماركات', up.ok === true && String(up.path || '').startsWith('assets/img/brands/admin-'), up);
  const j = await (await owner('/api/admin/brands/publish', { method: 'POST', headers: J, body: JSON.stringify({ names: {}, order: [], marks: { [target.id]: up.path } }) })).json();
  ok('5b نشر العلامة بينجح', j.ok === true, j);
  const logos = await (await call('/assets/data/brand-logos.json')).json();
  ok('5c ملف العلامات بيخدم العلامة الجديدة', logos.brands[target.id].file === up.path, logos.brands[target.id]);
  const img = await call('/' + up.path);
  ok('5d الصورة المرفوعة بتتخدم من الموقع', img.status === 200, img.status);
  const back = await (await owner('/api/admin/brands/publish', { method: 'POST', headers: J, body: JSON.stringify({ names: {}, order: [], marks: { [target.id]: logoDoc.brands[target.id].file } }) })).json();
  ok('5e الرجوع للأصلية بينجح', back.ok === true);
  const logos2 = await (await call('/assets/data/brand-logos.json')).json();
  ok('5f العلامة الأصلية رجعت', logos2.brands[target.id].file === logoDoc.brands[target.id].file);
}

/* 6. «رجّع المنشور» بيرجّع اللي على الموقع، والمسح بيمسح */
{
  const order = repoBrands.map((b) => b.id);
  await owner('/api/admin/brands/publish', { method: 'POST', headers: J, body: JSON.stringify({ names: { [target.id]: { ar: renamed, name: 'Renamed Marque' } }, order: order, marks: {} }) });
  await owner('/api/admin/brands/draft', { method: 'POST', headers: J, body: JSON.stringify({ names: { [target.id]: { ar: 'حاجة غلط', name: 'Wrong' } }, order: [], marks: {} }) });
  const rz = await (await owner('/api/admin/brands/reset', { method: 'POST', headers: J, body: '{}' })).json();
  ok('6a الرجوع بينجح', rz.ok === true);
  const g2 = await (await owner('/api/admin/brands')).json();
  ok('6b الرجوع بيرجّع اللي على الموقع مش اللي في الريبو', g2.rows.find((b) => b.id === target.id).ar === renamed, g2.rows.find((b) => b.id === target.id).ar);
  ok('6c والمسودة لسه موجودة', g2.hasDraft === true);
  await owner('/api/admin/brands/discard', { method: 'POST', headers: J, body: '{}' });
  const g3 = await (await owner('/api/admin/brands')).json();
  ok('6d المسح بيرجّع الشاشة لللي على الموقع', g3.hasDraft === false && g3.differs === false);
  const still = await servedBrands();
  ok('6e والموقع ما اتغيرش من المسح', still.find((b) => b.id === target.id).ar === renamed);
}

/* 7. الأخطاء بترجع بالعربي وبتوقف الحفظ */
{
  const bad = await owner('/api/admin/brands/draft', { method: 'POST', headers: J, body: JSON.stringify({ names: { [target.id]: { ar: '', name: 'X' } }, order: [], marks: {} }) });
  const j = await bad.json();
  ok('7a الاسم الفاضي بيرجع 400 وبعربي', bad.status === 400 && typeof j.error === 'string' && j.error.length > 3, j);
  const badMark = await owner('/api/admin/brands/draft', { method: 'POST', headers: J, body: JSON.stringify({ names: {}, order: [], marks: { [target.id]: 'https://evil.example/x.png' } }) });
  ok('7b علامة من بره اللوحة بترفض', badMark.status === 400);
}

console.log(fails ? ('\n' + fails + ' FAILED') : '\nall brands checks passed');
if (fails) process.exit(1);
