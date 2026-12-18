import fs from 'node:fs';
import path from 'node:path';

/* ترويسات الأمان على كل رد، وصفحة 404 بشكل الموقع، وقفل محاولات الدخول على /admin.
   Run: HASH=... PW=... SESS=... node test/hardening.test.mjs */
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

let pass = 0, fail = 0;
function check(n, c, x) { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? '  <<< ' + JSON.stringify(x) : '')); } }
let ipN = 0;
const hit = (p, o) => worker.fetch(new Request('https://x.dev' + p, Object.assign({ headers: { 'cf-connecting-ip': 'ip-' + ipN } }, o || {})), env);
const html = { headers: { accept: 'text/html' } };

/* 1. ترويسات الأمان على صفحة، على أصل، وعلى 404 */
let r = await hit('/', { headers: { accept: 'text/html', 'cf-connecting-ip': 'ip-h1' } });
const need = ['strict-transport-security', 'x-content-type-options', 'referrer-policy', 'content-security-policy', 'x-frame-options'];
check('the home page carries every security header', need.every((h) => !!r.headers.get(h)), need.filter((h) => !r.headers.get(h)));
check('the policy allows the facebook sdk the reviews need', /script-src[^;]*connect\.facebook\.net/.test(r.headers.get('content-security-policy') || ''), r.headers.get('content-security-policy'));
r = await hit('/assets/css/styles.css', { headers: { accept: 'text/css', 'cf-connecting-ip': 'ip-h2' } });
check('a static asset carries them too', !!r.headers.get('x-content-type-options') && !!r.headers.get('strict-transport-security'));

/* 1b. اللوحة صفحة واحدة سكربتها جواها: سياستها لازم تسمح بالسكربت الداخلي،
   وسياسة الموقع نفسه تفضل مانعاه. ده اللي وقعت فيه اللوحة مرة. */
let ra = await hit('/admin', { headers: { accept: 'text/html', 'cf-connecting-ip': 'ip-csp' } });
let cspA = ra.headers.get('content-security-policy') || '';
let adminHtml = await ra.text();
check('the admin page runs no inline script', adminHtml.indexOf('<script>') === -1, adminHtml.slice(0, 60));
check('its script is a file the strict policy already allows', /<script src="\/admin-login\.js"/.test(adminHtml), adminHtml.slice(-200));
check('so the admin policy needs no inline allowance', !/script-src[^;]*'unsafe-inline'/.test(cspA), cspA.slice(0, 90));
for (const f of ['/admin-login.js', '/admin-panel.js']) {
  const rf = await hit(f, { headers: { accept: '*/*', 'cf-connecting-ip': 'ip-csp3' } });
  const body = await rf.text();
  check('the panel script file is served as javascript: ' + f, rf.status === 200 && /javascript/.test(rf.headers.get('content-type') || '') && body.length > 200, { s: rf.status, ct: rf.headers.get('content-type'), n: body.length });
}
let rh = await hit('/', { headers: { accept: 'text/html', 'cf-connecting-ip': 'ip-csp2' } });
let cspH = rh.headers.get('content-security-policy') || '';
check('the public pages stay strict: no inline scripts', !/script-src[^;]*'unsafe-inline'/.test(cspH), cspH.slice(0, 90));

/* 2. لينك غلط: صفحة الموقع مش صفحة بيضا */
r = await hit('/this-path-does-not-exist', { headers: { accept: 'text/html', 'cf-connecting-ip': 'ip-h3' } });
let body = await r.text();
check('an unknown path answers 404', r.status === 404, r.status);
check('and it is the site page, in Arabic, with a way home', body.indexOf('الصفحة مش موجودة') !== -1 && body.indexOf('href="/"') !== -1 && body.length > 500, body.length);
r = await hit('/assets/img/nope.webp', { headers: { accept: 'image/webp', 'cf-connecting-ip': 'ip-h4' } });
check('a missing asset stays a plain 404', r.status === 404 && (await r.text()).length < 50, r.status);

/* 3. /admin: الباب اللي بيوصل للنشر بيتقفل بعد محاولات */
r = await hit('/admin', { headers: { accept: 'text/html', 'cf-connecting-ip': 'ip-lock' } });
check('a plain visit to the login page is not a failure', r.status === 401, r.status);
let codes = [];
for (let i = 0; i < 8; i++) {
  const rr = await hit('/admin', { headers: { accept: 'text/html', 'authorization': 'Basic ' + Buffer.from('admin:wrong' + i).toString('base64'), 'cf-connecting-ip': 'ip-lock' } });
  codes.push(rr.status);
}
check('wrong basic attempts get 401 then 429', codes[0] === 401 && codes[codes.length - 1] === 429, codes);
const locked = await hit('/admin', { headers: { accept: 'text/html', 'cf-connecting-ip': 'ip-lock' } });
check('the lock holds on a plain load too', locked.status === 429 && !!locked.headers.get('retry-after'), locked.status);

/* 4. شخص تاني على IP تاني مش مقفول، ودخول صح بعد غلطة بيعدي */
r = await hit('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-inshield': '1', 'cf-connecting-ip': 'ip-mistype' }, body: JSON.stringify({ u: 'admin', p: 'wrong-once' }) });
check('a mistyped password is refused', r.status === 401, r.status);
r = await hit('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-inshield': '1', 'cf-connecting-ip': 'ip-mistype' }, body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
check('the retry with the right password goes through', r.status === 200 && !!r.headers.get('set-cookie'), r.status);
const other = await hit('/admin', { headers: { accept: 'text/html', 'cf-connecting-ip': 'ip-other' } });
check('another visitor is not locked by someone else', other.status === 401, other.status);

/* 5. العدّاد المشترك: نفس الـIP على طلبات متفرقة لازم يتقفل، لأن الذاكرة لوحدها
   بتتوزع على أكتر من isolate ومبتقفلش في الإنتاج. */
const codes2 = [];
for (let i = 0; i < 7; i++) {
  const rr = await hit('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-inshield': '1', 'cf-connecting-ip': 'ip-brute' }, body: JSON.stringify({ u: 'admin', p: 'nope' + i }) });
  codes2.push(rr.status);
}
check('repeated wrong passwords end in 429 from the shared counter', codes2[codes2.length - 1] === 429 && codes2[0] === 401, codes2);
const right = await hit('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-inshield': '1', 'cf-connecting-ip': 'ip-brute' }, body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
check('and even the right password waits out the lock', right.status === 429, right.status);
const fresh = await hit('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-inshield': '1', 'cf-connecting-ip': 'ip-fresh' }, body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
check('a different IP signs in normally', fresh.status === 200, fresh.status);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
