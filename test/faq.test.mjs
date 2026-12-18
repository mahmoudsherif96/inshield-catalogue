import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/* What stops a stranger from repainting or resetting the catalogue.
   Run: HASH=... PW=... SESS=... node test/gate.test.mjs */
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
  async get(k, t) { if (t && typeof t === "object") t = t.type; if (!store.has(k)) return null; const v = store.get(k); if (t === 'json') return JSON.parse(new TextDecoder().decode(v)); return new TextDecoder().decode(v); },
  async put(k, v) { store.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); },
  async delete(k) { store.delete(k); }
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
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

const SECRET = process.env.SESS || 's';
const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: SECRET, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
async function call(p, o = {}) { return worker.fetch(new Request('https://x.dev' + p, o), env); }
const H = (extra = {}) => Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, extra);
const body = '{"tokens":{}}';


let fails = 0;
function ok(name, cond, extra) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  <<< ' + JSON.stringify(extra))); if (!cond) fails++; }
const J = () => ({ 'content-type': 'application/json', 'x-inshield': '1' });
let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));
const home = async () => (await call('/')).text();
const faqMod = await import(path.join(ROOT, 'worker/faq.js'));
const shipped = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/faq.json'), 'utf8')).items;

/* 1. الملف والصفحة زي بعض حرف بحرف، وكلامه زي ما هو */
{
  const baseHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('index.html carries exactly the rendered FAQ', baseHtml.indexOf(faqMod.renderFaq(shipped)) > -1);
  ok('the page still has the five questions he wrote', shipped.length === 5, shipped.length);
  ok('his first question is untouched', shipped[0].q === 'فيه أسعار على الموقع؟', shipped[0].q);
  const html = await home();
  ok('the served page shows them', html.indexOf('فيه أسعار على الموقع؟') > -1 && html.indexOf('ضمان 5 سنين') > -1);
  ok('question-only rows: no open attribute is rendered', html.indexOf('<details class="faq" open') === -1);
}

/* 1b. الإنجليزي لسه شغّال على الأسئلة اللي عنده، بالمفتاح العربي */
{
  const app = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
  let missing = [];
  for (const it of shipped) {
    for (const text of [it.q, it.a]) {
      const lit = "'" + text.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
      if (app.indexOf(lit + ': [') === -1) missing.push(text);
    }
  }
  ok('every question and answer he already has still has its English', missing.length === 0, missing);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('the rows carry the Arabic text as the translation key', html.indexOf('data-i18n="' + shipped[0].q + '"') > -1);
  const mod = faqMod.renderFaq([{ id: 'faq-x', q: 'سؤال جديد من عنده', a: 'جواب جديد' }]);
  ok('a question with no translation is keyed by its own Arabic, so it shows Arabic rather than a stale English', mod.indexOf('data-i18n="سؤال جديد من عنده"') > -1);
}

/* 2. المسودة ما بتغيّرش الموقع */
{
  const edited = shipped.map((x) => Object.assign({}, x));
  edited[0] = Object.assign({}, edited[0], { q: 'سؤال متغيّر من اللوحة؟' });
  r = await owner('/api/admin/faq/draft', { method: 'POST', headers: J(), body: JSON.stringify({ items: edited }) });
  const d = await r.json();
  ok('a draft saves', r.status === 200 && d.ok && d.items[0].q === 'سؤال متغيّر من اللوحة؟', d);
  ok('the served page does not change on a draft', (await home()).indexOf('سؤال متغيّر من اللوحة؟') === -1);
  const g = await (await owner('/api/admin/faq')).json();
  ok('the panel readout shows the draft', g.hasDraft === true && g.differs === true && g.items[0].q === 'سؤال متغيّر من اللوحة؟', { hasDraft: g.hasDraft, differs: g.differs });
}

/* 3. النشر */
{
  r = await owner('/api/admin/faq/publish', { method: 'POST', headers: J(), body: '{}' });
  const p = await r.json();
  ok('publish takes the draft', r.status === 200 && p.ok && p.items[0].q === 'سؤال متغيّر من اللوحة؟', p);
  const html = await home();
  ok('the served page carries the published question', html.indexOf('سؤال متغيّر من اللوحة؟') > -1);
  ok('and drops the old one', html.indexOf('فيه أسعار على الموقع؟') === -1);
  const g = await (await owner('/api/admin/faq')).json();
  ok('after publishing the panel shows what it published, not the repo file', g.hasDraft === false && g.published && g.published[0].q === 'سؤال متغيّر من اللوحة؟' && g.items[0].q === 'سؤال متغيّر من اللوحة؟', { items: g.items && g.items[0] });
  ok('and it does not claim there are unpublished changes', g.differs === false, g.differs);
}

/* 4. الرجوع بيرجّع اللي على الموقع */
{
  r = await owner('/api/admin/faq/reset', { method: 'POST', headers: J(), body: '{}' });
  const d = await r.json();
  ok('reset restores what is live, not what is in the repo', r.status === 200 && d.ok && d.items[0].q === 'سؤال متغيّر من اللوحة؟', d.items && d.items[0]);
  r = await owner('/api/admin/faq/discard', { method: 'POST', headers: J(), body: '{}' });
  ok('discard clears the draft', r.status === 200 && (await r.json()).ok);
}

/* 5. الصف الفاضي ما بيتحفظش */
{
  const cases = [
    [{ id: 'faq-1', q: '', a: 'جواب' }, 'empty question'],
    [{ id: 'faq-1', q: 'سؤال', a: '' }, 'empty answer'],
    [{ id: 'faq-1', q: '   ', a: 'جواب' }, 'whitespace question'],
    [{} , 'a row with nothing in it'],
    [{ id: 'faq-1', q: 'سؤال' }, 'a row with a question and no answer']
  ];
  for (const [item, why] of cases) {
    r = await owner('/api/admin/faq/draft', { method: 'POST', headers: J(), body: JSON.stringify({ items: [item] }) });
    const b = await r.json();
    ok('refused: ' + why, r.status === 400 && !!b.error, { status: r.status, error: b.error });
  }
  r = await owner('/api/admin/faq/draft', { method: 'POST', headers: J(), body: JSON.stringify({ items: [] }) });
  ok('refused: no rows at all', r.status === 400, r.status);
}

/* 6. الحاجات اللي لازم تتعمل escape */
{
  const v = faqMod.validateFaq([{ id: 'faq-1', q: 'سؤال <script>alert(1)</script>', a: 'جواب & كلام' }]);
  const html = faqMod.renderFaq(v.items);
  ok('markup in a question is escaped, not rendered', html.indexOf('<script>') === -1 && html.indexOf('&lt;script&gt;') > -1, html);
  ok('ampersands are escaped', html.indexOf('&amp;') > -1);
}

/* 7. الحد الأقصى والصلاحيات */
{
  const many = [];
  for (let i = 0; i < faqMod.MAX_FAQ + 1; i++) many.push({ id: 'faq-' + i, q: 'سؤال ' + i, a: 'جواب ' + i });
  r = await owner('/api/admin/faq/draft', { method: 'POST', headers: J(), body: JSON.stringify({ items: many }) });
  ok('too many rows are refused', r.status === 400, r.status);
  r = await call('/api/admin/faq', { headers: {} });
  ok('the readout needs a session', r.status === 401, r.status);
  r = await call('/api/admin/faq/publish', { method: 'POST', headers: J(), body: '{}' });
  ok('publishing needs a session', r.status === 401, r.status);
}

console.log('\n' + (fails ? fails + ' FAILED' : 'all faq checks passed'));
if (fails) process.exit(1);
