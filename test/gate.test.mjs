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

function b64u(buf) { return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
/* الجلسة بقت exp.uid.epoch.sig — الكوكي بيقول مين كمان، والـepoch بقى لكل
   مستخدم. التوقيع بيتحسب على v3.exp.uid.epoch. */
function sign(exp, ep, uid = 'u1', secret = SECRET) {
  const mac = crypto.createHmac('sha256', secret).update('v3.' + exp + '.' + uid + '.' + ep).digest();
  return exp + '.' + uid + '.' + ep + '.' + b64u(mac);
}
const now = () => Math.floor(Date.now() / 1000);
const live = sign(now() + 3600, 0);

/* the writes an attacker would want */
const WRITES = ['/api/admin/theme', '/api/admin/theme/publish', '/api/admin/theme/reset', '/api/admin/theme/discard', '/api/admin/publish', '/api/admin/models', '/api/admin/upload', '/api/admin/password', '/api/admin/username', '/api/admin/unpublish', '/api/admin/delete'];

/* 1. no session at all */
for (const p of WRITES) {
  const r = await call(p, { method: 'POST', headers: H(), body });
  ok('no cookie -> 401 ' + p, r.status === 401, r.status);
}
for (const p of ['/api/admin/theme', '/api/admin/state', '/api/admin/models']) {
  const r = await call(p, { headers: {} });
  ok('no cookie -> 401 ' + p, r.status === 401, r.status);
}
ok('/admin without a session is the login form, 401', (await call('/admin')).status === 401);

/* 2. forged and tampered cookies */
const forged = [
  ['signed with the wrong secret', sign(now() + 3600, 0, 'not-the-secret')],
  ['expiry pushed out, old signature', sign(now() + 9999, 0).replace(/^\d+/, String(now() + 99999))],
  ['epoch swapped', sign(now() + 3600, 0).replace(/\.0\./, '.7.')],
  ['user swapped for someone else', sign(now() + 3600, 0, 'u2')],
  ['epoch pushed out on a real user', sign(now() + 3600, 999999)],
  ['expired but correctly signed', sign(now() - 10, 0)],
  ['unsigned garbage', 'abc.def'],
  ['empty', '']
];
for (const [why, cookie] of forged) {
  const r = await call('/api/admin/theme/publish', { method: 'POST', headers: H({ cookie: 'inshield_admin=' + cookie }), body });
  ok('cookie rejected: ' + why, r.status === 401, r.status);
}

/* 3. valid session, no CSRF header */
for (const p of ['/api/admin/theme', '/api/admin/theme/publish', '/api/admin/theme/reset']) {
  const r = await call(p, { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'inshield_admin=' + live }, body });
  ok('valid session but no x-inshield -> 403 ' + p, r.status === 403, r.status);
}

/* 4. the header alone is not enough */
{
  const r = await call('/api/admin/theme/publish', { method: 'POST', headers: H({ cookie: 'inshield_admin=garbage' }), body });
  ok('x-inshield without a session is still 401', r.status === 401, r.status);
}

/* 5. control: the real thing works */
{
  const r = await call('/api/admin/theme/publish', { method: 'POST', headers: H({ cookie: 'inshield_admin=' + live }), body: JSON.stringify({ tokens: JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/theme.json'), 'utf8')).tokens }) });
  ok('valid session + header -> publish accepted', r.status === 200, r.status);
}



/* 6b. the session cookie is short lived, and logout kills it on the server */
{
  const login = await call('/api/admin/login', { method: 'POST', headers: H(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
  const raw = login.headers.get('set-cookie') || '';
  ok('the session cookie lasts seven days', /Max-Age=604800/.test(raw), raw);
  ok('the session cookie is HttpOnly, Secure and SameSite=Lax', /HttpOnly/.test(raw) && /Secure/.test(raw) && /SameSite=Lax/.test(raw), raw);
  const cookie = raw.split(';')[0];
  const out = await call('/api/admin/logout', { method: 'POST', headers: H({ cookie }), body: '{}' });
  ok('logout answers ok', out.status === 200, out.status);
  const after = await call('/api/admin/theme', { headers: { cookie } });
  ok('a copied cookie is dead on the server after logout', after.status === 401, after.status);
}

/* 6. a password change invalidates every issued session */
{
  const login = await call('/api/admin/login', { method: 'POST', headers: H(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  ok('login issues a session', login.status === 200 && cookie.indexOf('inshield_admin=') === 0, login.status);
  const before = await call('/api/admin/theme', { headers: { cookie } });
  ok('that session reads the theme', before.status === 200, before.status);
  const ch = await call('/api/admin/password', { method: 'POST', headers: H({ cookie }), body: JSON.stringify({ current: process.env.PW, next: 'another-pass-123', again: 'another-pass-123' }) });
  ok('password changed', ch.status === 200, ch.status);
  const after = await call('/api/admin/theme', { method: 'POST', headers: H({ cookie }), body });
  ok('old cookie dead after a password change', after.status === 401, after.status);
  store.delete('admin:pass'); store.delete('admin:epoch');
}

/* 7. the public stylesheet cannot be used to write */
{
  const before = JSON.stringify([...store.keys()]);
  const r = await call('/theme.css', { method: 'POST', headers: H(), body: '{"tokens":{"--bg":"#000000"}}' });
  await r.text();
  ok('/theme.css ignores a POST body', JSON.stringify([...store.keys()]) === before, [...store.keys()]);
}

/* 8. login throttling */
{
  let last = 0;
  for (let i = 0; i < 6; i++) {
    const r = await call('/api/admin/login', { method: 'POST', headers: H({ 'cf-connecting-ip': '203.0.113.9' }), body: JSON.stringify({ u: 'admin', p: 'wrong-' + i }) });
    last = r.status;
  }
  ok('six bad logins from one IP -> throttled', last === 429, last);
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nall gate checks passed');
process.exit(fails ? 1 : 0);
