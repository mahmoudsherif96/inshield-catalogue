import fs from 'node:fs';
import path from 'node:path';

/* الصلاحيات: كل مسار بيعلن اللي بيحتاجه، ومحدش بيعدي من غيرها.
   Run: HASH=... PW=... SESS=... node test/perms.test.mjs */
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

const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const mod = await import(path.join(ROOT, 'worker/index.js'));
const worker = mod.default;
const ROUTE_PERMS = mod.ROUTE_PERMS;
const PERMS = mod.PERMS;
const OWNER_ONLY = mod.OWNER_ONLY;

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? '  <- ' + extra : '')); }
}
function req(p, o) { return new Request('https://x.workers.dev' + p, o); }
function J(extra) { return Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, extra || {}); }
async function call(p, o) { return worker.fetch(req(p, o), env); }

/* ---------- 1. المسارات والصلاحيات ---------- */
const src = fs.readFileSync(path.join(ROOT, 'worker/index.js'), 'utf8');
const found = new Set();
const re = /if \(path === '([^']+)' && method === '([A-Z]+)'\)/g;
let m;
while ((m = re.exec(src))) found.add(m[2] + ' ' + m[1]);
const declared = new Set(Object.keys(ROUTE_PERMS));
const undeclared = [...found].filter((k) => !declared.has(k));
const phantom = [...declared].filter((k) => !found.has(k));
check('every route in the worker declares a permission', undeclared.length === 0, undeclared.join(' | '));
check('the permission table has no route that does not exist', phantom.length === 0, phantom.join(' | '));
check('route table is not empty', found.size >= 20, 'routes=' + found.size);
check('every declared permission id is real', Object.values(ROUTE_PERMS).every((v) => v === null || v.every((p) => PERMS.some((x) => x.id === p))), JSON.stringify(ROUTE_PERMS));

/* ---------- 2. الدخول ---------- */
let ownerCookie = '';
let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
ownerCookie = (r.headers.get('set-cookie') || '').split(';')[0];
check('owner login', r.status === 200 && !!ownerCookie, 'status=' + r.status);
const sessParts = ownerCookie.split('=')[1].split('.');
check('session carries user and epoch (4 parts)', sessParts.length === 4, ownerCookie);

async function ownerCall(p, o) {
  const res = await call(p, Object.assign({}, o, { headers: Object.assign({ cookie: ownerCookie }, (o && o.headers) || {}) }));
  const sc = res.headers.get('set-cookie');
  if (sc) ownerCookie = sc.split(';')[0];
  return res;
}
r = await ownerCall('/api/admin/state');
let st = await r.json();
check('owner state has perms and me', st.ok && st.me && st.me.perms.indexOf('*') !== -1 && Array.isArray(st.perms), JSON.stringify(st.me));
check('owner state lists all ' + PERMS.length + ' permissions', st.perms.length === PERMS.length);

/* ---------- 3. من غير جلسة: 401 على كل مسار ---------- */
for (const key of found) {
  const [method, p] = key.split(' ');
  if (p === 'login' || p === 'logout') continue;
  const res = await call('/api/admin/' + p, { method, headers: method === 'GET' ? {} : J(), body: method === 'GET' ? undefined : '{}' });
  check('no session -> 401 on ' + key, res.status === 401, 'got ' + res.status);
}

/* ---------- 4. من غير الهيدر: 403 على كل كتابة ---------- */
for (const key of found) {
  const [method, p] = key.split(' ');
  if (method === 'GET' || p === 'login' || p === 'logout') continue;
  const res = await ownerCall('/api/admin/' + p, { method, headers: { 'content-type': 'application/json' }, body: '{}' });
  check('no x-inshield -> 403 on ' + key, res.status === 403, 'got ' + res.status);
}

/* ---------- 5. صاحب الحساب بيعدي من كل حاجة ---------- */
for (const key of found) {
  const [method, p] = key.split(' ');
  if (p === 'login' || p === 'logout') continue;
  const res = await ownerCall('/api/admin/' + p, { method, headers: method === 'GET' ? {} : J(), body: method === 'GET' ? undefined : '{}' });
  check('owner is not refused on ' + key, res.status !== 403 || (await res.clone().json()).code !== 'no_perm', 'got ' + res.status);
}

/* ---------- 6. النشر مش بيتوهب ---------- */
r = await ownerCall('/api/admin/users/add', { method: 'POST', headers: J(), body: JSON.stringify({ user: 'pubguy', temp: 'temppass123', perms: ['cars.publish'] }) });
check('cannot grant a publish permission', r.status === 400, 'got ' + r.status);
r = await ownerCall('/api/admin/users/add', { method: 'POST', headers: J(), body: JSON.stringify({ user: 'allguy', temp: 'temppass123', perms: ['*'] }) });
check('cannot grant the owner wildcard', r.status === 400, 'got ' + r.status);
r = await ownerCall('/api/admin/users/add', { method: 'POST', headers: J(), body: JSON.stringify({ user: 'noperms', temp: 'temppass123', perms: [] }) });
check('cannot create a person with no sections', r.status === 400, 'got ' + r.status);
const everyPublish = PERMS.filter((p) => /\.publish$/.test(p.id)).map((p) => p.id);
check('every publish permission is owner-only', everyPublish.length > 0 && everyPublish.every((id) => OWNER_ONLY.indexOf(id) !== -1), { everyPublish: everyPublish, ownerOnly: OWNER_ONLY });
check('owner-only is exactly the publish set', OWNER_ONLY.length === everyPublish.length, OWNER_ONLY.join(','));

/* ---------- 7. مستخدم بصلاحية واحدة: بيعدي من قسمه وبس ---------- */
const grantable = PERMS.filter((p) => !p.ownerOnly && p.id !== 'team.manage').map((p) => p.id);
const sessions = {};
for (const id of grantable) {
  const name = 'u_' + id.replace('.', '_');
  const temp = 'temp' + id.replace('.', '') + '123';
  r = await ownerCall('/api/admin/users/add', { method: 'POST', headers: J(), body: JSON.stringify({ user: name, temp, perms: [id] }) });
  const added = await r.json();
  check('add ' + id, r.status === 200 && added.ok, JSON.stringify(added));
  r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: name, p: temp }) });
  let ck = (r.headers.get('set-cookie') || '').split(';')[0];
  let lj = await r.json();
  check(id + ': first login says change the password', lj.ok && lj.mustChange === true);
  /* قبل التغيير: مقفول على كل حاجة إلا بياناته */
  let res = await call('/api/admin/models', { headers: { cookie: ck } });
  check(id + ': blocked before changing the temporary password', res.status === 403 && (await res.json()).code === 'must_change', 'got ' + res.status);
  const next = 'new' + id.replace('.', '') + '456';
  r = await call('/api/admin/password', { method: 'POST', headers: Object.assign({ cookie: ck }, J()), body: JSON.stringify({ current: temp, next, again: next }) });
  check(id + ': changes its own password', r.status === 200 && (await r.clone().json()).ok, 'got ' + r.status);
  ck = (r.headers.get('set-cookie') || '').split(';')[0];
  sessions[id] = ck;
  res = await call('/api/admin/state', { headers: { cookie: ck } });
  const sj = await res.json();
  check(id + ': state shows exactly its permission', sj.ok && sj.me.perms.length === 1 && sj.me.perms[0] === id, JSON.stringify(sj.me && sj.me.perms));
}

for (const id of grantable) {
  const ck = sessions[id];
  for (const key of found) {
    const [method, p] = key.split(' ');
    if (p === 'login' || p === 'logout') continue;
    const need = ROUTE_PERMS[key];
    const allowed = !need || !need.length || need.indexOf(id) !== -1;
    const res = await call('/api/admin/' + p, { method, headers: Object.assign({ cookie: ck }, method === 'GET' ? {} : J()), body: method === 'GET' ? undefined : '{}' });
    if (allowed) {
      check(id + ' reaches ' + key, res.status !== 403, 'got ' + res.status);
    } else {
      const body = await res.json().catch(() => ({}));
      check(id + ' is refused on ' + key, res.status === 403 && body.code === 'no_perm', 'got ' + res.status + ' ' + JSON.stringify(body));
    }
  }
}

/* ---------- 8. الهاش ما بيطلعش ---------- */
r = await ownerCall('/api/admin/users');
const ut = await r.text();
check('user list never carries a hash', !ut.includes('pbkdf2') && !ut.includes('"hash"'), ut.slice(0, 200));
const ulist = JSON.parse(ut);
check('user list has the owner', ulist.users.some((u) => u.owner), '');

/* ---------- 9. سحب صلاحية بيمشي فوراً ---------- */
const victim = ulist.users.find((u) => u.user === 'u_views_read');
r = await ownerCall('/api/admin/users/update', { method: 'POST', headers: J(), body: JSON.stringify({ id: victim.id, perms: ['cars.add'] }) });
const upd = await r.json();
check('permissions update', r.status === 200 && upd.ok && upd.changed === true, JSON.stringify(upd));
r = await call('/api/admin/state', { headers: { cookie: sessions['views.read'] } });
check('old session dies the moment the permission changes', r.status === 401, 'got ' + r.status);
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'u_views_read', p: 'newviewsread456' }) });
const relogin = (r.headers.get('set-cookie') || '').split(';')[0];
r = await call('/api/admin/views', { headers: { cookie: relogin } });
check('counter is refused after the permission is taken', r.status === 403 && (await r.json()).code === 'no_perm', 'got ' + r.status);
r = await call('/api/admin/models', { headers: { cookie: relogin } });
check('the new permission works straight away', r.status === 200, 'got ' + r.status);

/* ---------- 10. الشيل ---------- */
const owner = ulist.users.find((u) => u.owner);
r = await ownerCall('/api/admin/users/remove', { method: 'POST', headers: J(), body: JSON.stringify({ id: owner.id }) });
check('the owner cannot be removed', r.status === 400, 'got ' + r.status);
/* صاحب حساب تاني موجود: بيتشال، لكن آخر صاحب حساب ما بيتشالش */
{
  const doc = JSON.parse(new TextDecoder().decode(store.get('admin:users')));
  doc.users.push({ id: 'u2extra', user: 'second-owner', hash: doc.users[0].hash, perms: ['*'], epoch: 0, owner: true, mustChange: false, createdAt: null });
  store.set('admin:users', new TextEncoder().encode(JSON.stringify(doc)));
  r = await ownerCall('/api/admin/users/remove', { method: 'POST', headers: J(), body: JSON.stringify({ id: 'u2extra' }) });
  check('a second owner can be removed', r.status === 200, 'got ' + r.status);
  r = await ownerCall('/api/admin/users/remove', { method: 'POST', headers: J(), body: JSON.stringify({ id: owner.id }) });
  check('the last owner still cannot be removed', r.status === 400, 'got ' + r.status);
}
r = await ownerCall('/api/admin/users/update', { method: 'POST', headers: J(), body: JSON.stringify({ id: owner.id, perms: ['views.read'] }) });
check('the owner cannot be demoted', r.status === 400, 'got ' + r.status);
const gone = ulist.users.find((u) => u.user === 'u_cars_add');
r = await ownerCall('/api/admin/users/remove', { method: 'POST', headers: J(), body: JSON.stringify({ id: gone.id }) });
check('removing a person', r.status === 200, 'got ' + r.status);
r = await call('/api/admin/state', { headers: { cookie: sessions['cars.add'] } });
check('a removed person loses their session', r.status === 401, 'got ' + r.status);
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'u_cars_add', p: 'newcarsadd456' }) });
check('a removed person cannot log in', r.status === 401, 'got ' + r.status);

/* ---------- 11. تغيير الاسم ---------- */
r = await ownerCall('/api/admin/username', { method: 'POST', headers: J(), body: JSON.stringify({ current: process.env.PW, user: 'admin' }) });
check('owner can keep their own username', r.status === 200 && (await r.clone().json()).ok, 'got ' + r.status);
r = await ownerCall('/api/admin/username', { method: 'POST', headers: J(), body: JSON.stringify({ current: process.env.PW, user: 'u_cars_edit' }) });
check('cannot rename onto someone else', r.status === 409, 'got ' + r.status);

/* ---------- 12. مسار غريب ---------- */
r = await ownerCall('/api/admin/nonsense', { method: 'GET' });
check('unknown route -> 404', r.status === 404, 'got ' + r.status);
r = await ownerCall('/api/admin/state', { method: 'POST', headers: J(), body: '{}' });
check('wrong method on a real path -> 404', r.status === 404, 'got ' + r.status);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
