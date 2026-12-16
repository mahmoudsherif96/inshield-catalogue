/* InShield catalogue — admin worker.
   Serves the static site from ./dist and adds, on top of it:
     - a signed-cookie admin session (no password ever lives in this file)
     - the admin panel at /admin
     - an overlay of panel-published models on catalogue.json, pages-manifest.json
       and the uploaded kit drawings under /assets/img/pages/admin-*
   Secrets used: ADMIN_USER, ADMIN_PASS_HASH, SESSION_SECRET.
   Storage: KV namespace bound as CATALOGUE_KV (keys: live:v1, draft:v1, img:<file>).
*/
import { loginPage, panelPage } from './ui.js';

const COOKIE = 'inshield_admin';
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const FAIL_LIMIT = 5;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const MAX_UPLOAD = 6 * 1024 * 1024;

const enc = new TextEncoder();
const fails = new Map();
let globalFails = { n: 0, at: 0, lockedUntil: 0 };

function jsonResp(obj, status = 200, headers = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, headers)
  });
}

function b64u(buf) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(str) {
  const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
function eqBytes(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

async function pbkdf2(pw, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  return new Uint8Array(bits);
}

/* ADMIN_PASS_HASH = pbkdf2$sha256$<iterations>$<salt b64url>$<hash b64url> */
function normPass(p) {
  try { return String(p == null ? '' : p).normalize('NFKC').trim(); }
  catch (e) { return String(p == null ? '' : p).trim(); }
}

/* The panel can change its own password, so the hash lives in KV; the Worker
   secret is the seed that a fresh deploy or a wiped KV falls back to. */
async function effectiveHash(env) {
  try {
    if (env.CATALOGUE_KV) {
      const stored = await env.CATALOGUE_KV.get('admin:pass');
      if (stored && stored.indexOf('pbkdf2$') === 0) return stored;
    }
  } catch (e) {}
  return env.ADMIN_PASS_HASH || '';
}

async function effectiveUser(env) {
  try {
    if (env.CATALOGUE_KV) {
      const u = await env.CATALOGUE_KV.get('admin:user');
      if (u && u.trim()) return u.trim();
    }
  } catch (e) {}
  return String(env.ADMIN_USER || '');
}

async function sessionEpoch(env) {
  try {
    if (env.CATALOGUE_KV) {
      const v = await env.CATALOGUE_KV.get('admin:epoch');
      const n = parseInt(v, 10);
      if (Number.isFinite(n)) return n;
    }
  } catch (e) {}
  return 0;
}

async function hashPassword(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 100000;
  const bits = await pbkdf2(normPass(pw), salt, iterations);
  return 'pbkdf2$sha256$' + iterations + '$' + b64u(salt) + '$' + b64u(bits);
}

async function verifyPassword(pw, stored) {
  const p = String(stored || '').split('$');
  if (p.length !== 5 || p[0] !== 'pbkdf2' || p[1] !== 'sha256') return false;
  const iterations = parseInt(p[2], 10);
  if (!iterations || iterations < 1000) return false;
  const got = await pbkdf2(normPass(pw), unb64u(p[3]), iterations);
  return eqBytes(got, unb64u(p[4]));
}

async function sign(secret, data) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}

function cookieValue(req, name) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

async function sessionFrom(req, env) {
  if (!env.SESSION_SECRET) return null;
  const raw = cookieValue(req, COOKIE);
  const parts = raw.split('.');
  if (parts.length !== 3) return null;
  const exp = parseInt(parts[0], 10);
  const ep = parseInt(parts[1], 10);
  if (!exp || exp < Math.floor(Date.now() / 1000)) return null;
  if (!Number.isFinite(ep)) return null;
  const want = await sign(env.SESSION_SECRET, 'v2.' + exp + '.' + ep);
  if (!eqBytes(enc.encode(want), enc.encode(parts[2]))) return null;
  if (ep !== (await sessionEpoch(env))) return null;
  return { exp, ep };
}

async function issueSession(env, res) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const ep = await sessionEpoch(env);
  const token = exp + '.' + ep + '.' + (await sign(env.SESSION_SECRET, 'v2.' + exp + '.' + ep));
  return jsonResp(res, 200, { 'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}` });
}

function clientIp(req) {
  return req.headers.get('cf-connecting-ip') || 'unknown';
}
function tooManyFails(ip) {
  const now = Date.now();
  const rec = fails.get(ip);
  if (!rec) return false;
  if (now - rec.at > FAIL_WINDOW_MS) { fails.delete(ip); return false; }
  return rec.n >= FAIL_LIMIT;
}
function globalLocked() {
  const now = Date.now();
  if (globalFails.lockedUntil && now < globalFails.lockedUntil) return true;
  if (globalFails.lockedUntil && now >= globalFails.lockedUntil) globalFails = { n: 0, at: 0, lockedUntil: 0 };
  if (globalFails.at && now - globalFails.at > 60 * 60 * 1000) globalFails = { n: 0, at: 0, lockedUntil: 0 };
  return false;
}
function noteGlobalFail() {
  const now = Date.now();
  if (!globalFails.at || now - globalFails.at > 60 * 60 * 1000) globalFails = { n: 1, at: now, lockedUntil: 0 };
  else globalFails.n += 1;
  if (globalFails.n >= 25) globalFails.lockedUntil = now + 60 * 60 * 1000;
}
function noteFail(ip) {
  const now = Date.now();
  const rec = fails.get(ip);
  if (!rec || now - rec.at > FAIL_WINDOW_MS) fails.set(ip, { n: 1, at: now });
  else { rec.n += 1; rec.at = now; }
  if (fails.size > 500) fails.clear();
}

async function assetJson(env, request, path) {
  const res = await env.ASSETS.fetch(new Request(new URL(path, request.url).toString(), { headers: { accept: 'application/json' } }));
  if (!res.ok) return null;
  return res.json();
}

function yearsOf(row) {
  if (row.yearFrom && row.yearTo) return [[row.yearFrom, row.yearTo]];
  return [];
}

function b64(bytes) {
  const b = new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

function ghHeaders(env) {
  return {
    authorization: 'Bearer ' + env.GITHUB_TOKEN,
    accept: 'application/vnd.github+json',
    'user-agent': 'inshield-admin-panel',
    'content-type': 'application/json'
  };
}

/* One atomic commit for every file the panel touches, against the live head.
   files: [{path, content}] where content is a string (text) or Uint8Array,
   or {path, content: null} to delete. */
async function commitFiles(env, message, files) {
  const repo = env.GITHUB_REPO || 'mahmoudsherif96/inshield-catalogue';
  const get = async (p) => {
    const r = await fetch('https://api.github.com' + p, { headers: ghHeaders(env) });
    if (!r.ok) throw new Error('github ' + p + ' ' + r.status);
    return r.json();
  };
  const post = async (p, body, method) => {
    const r = await fetch('https://api.github.com' + p, { method: method || 'POST', headers: ghHeaders(env), body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('github ' + p + ' ' + r.status + ' ' + (j.message || ''));
    return j;
  };
  const ref = await get('/repos/' + repo + '/git/ref/heads/main');
  const headSha = ref.object.sha;
  const head = await get('/repos/' + repo + '/git/commits/' + headSha);
  const tree = [];
  for (const f of files) {
    if (f.content === null) { tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null }); continue; }
    const bytes = typeof f.content === 'string' ? new TextEncoder().encode(f.content) : f.content;
    const blob = await post('/repos/' + repo + '/git/blobs', { content: b64(bytes), encoding: 'base64' });
    tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const newTree = await post('/repos/' + repo + '/git/trees', { base_tree: head.tree.sha, tree });
  const commit = await post('/repos/' + repo + '/git/commits', { message, tree: newTree.sha, parents: [headSha] });
  const upd = await fetch('https://api.github.com/repos/' + repo + '/git/refs/heads/main', {
    method: 'PATCH', headers: ghHeaders(env), body: JSON.stringify({ sha: commit.sha, force: false })
  });
  if (!upd.ok) throw new Error('github ref update ' + upd.status);
  return { sha: commit.sha, url: 'https://github.com/' + repo + '/commit/' + commit.sha };
}

/* The repo file the panel owns. The deploy copies it into KV as a cache; the
   worker reads the repo copy first and only falls back to KV. */
const REPO_MODELS = '/assets/data/admin-models.json';

async function readRepoModels(env, request) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(REPO_MODELS, request.url).toString(), { headers: { accept: 'application/json' } }));
    if (res.ok) {
      const j = await res.json();
      if (j && Array.isArray(j.models)) return j;
    }
  } catch (e) {}
  try {
    const cached = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get('repo:admin-models', 'json') : null;
    if (cached && Array.isArray(cached.models)) return cached;
  } catch (e) {}
  /* last resort: read the file straight from the repo, so a stale asset or an
     unseeded KV can never hide a row the panel published */
  try {
    if (env.GITHUB_TOKEN) {
      const repo = env.GITHUB_REPO || 'mahmoudsherif96/inshield-catalogue';
      const r = await fetch('https://api.github.com/repos/' + repo + '/contents/assets/data/admin-models.json', {
        headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github.raw', 'user-agent': 'inshield-admin-panel' }
      });
      if (r.ok) {
        const j = await r.json();
        if (j && Array.isArray(j.models)) return j;
      }
    }
  } catch (e) {}
  return { models: [] };
}

/* Rows the panel published that the last deploy has not picked up yet. */
async function pendingRows(env) {
  try {
    const live = await readLive(env);
    return live.models || [];
  } catch (e) { return []; }
}

async function readLive(env) {
  if (!env.CATALOGUE_KV) return { models: [], publishedAt: null };
  const live = await env.CATALOGUE_KV.get('live:v1', 'json');
  return live && Array.isArray(live.models) ? live : { models: [], publishedAt: null };
}
async function readDraft(env) {
  if (!env.CATALOGUE_KV) return { models: [], updatedAt: null };
  const draft = await env.CATALOGUE_KV.get('draft:v1', 'json');
  return draft && Array.isArray(draft.models) ? draft : { models: [], updatedAt: null };
}

async function mergedCatalogue(env, request) {
  const data = await assetJson(env, request, '/assets/data/catalogue.json');
  if (!data) return env.ASSETS.fetch(request);
  let rows = [];
  try {
    const repoRows = await readRepoModels(env, request);
    rows = rows.concat(repoRows.models || []);
    const pend = await pendingRows(env);
    rows = rows.concat(pend);
  } catch (e) { rows = []; }
  if (!rows.length) {
    data.adminOverlay = { count: 0, publishedAt: null };
    return jsonResp(data);
  }
  try {
  for (const row of rows) {
    let brand = (data.brands || []).find((b) => b.id === row.brandId);
    if (!brand) {
      brand = { id: row.brandId, name: row.brandName, ar: row.brandAr || row.brandName, popular: false, models: [] };
      data.brands.push(brand);
    }
    if (!brand.models) brand.models = [];
    if (!brand.models.some((m) => m.id === row.handle)) {
      brand.models.push({
        id: row.handle,
        name: row.name,
        ar: row.ar,
        years: yearsOf(row),
        trims: [],
        handle: row.handle,
        status: 'has_diagram',
        admin: true,
        addedBy: 'panel'
      });
    }
  }
  data.adminOverlay = { count: rows.length, publishedAt: null };
  } catch (e) {
    /* never let the overlay break the catalogue: fall back to the static file */
  }
  return jsonResp(data);
}

async function mergedPages(env, request) {
  const data = await assetJson(env, request, '/assets/data/pages-manifest.json');
  if (!data) return env.ASSETS.fetch(request);
  try {
    const repoRows = await readRepoModels(env, request);
    const pend = await pendingRows(env);
    const rows = (repoRows.models || []).concat(pend);
    if (rows.length) {
      if (!Array.isArray(data.pages)) data.pages = [];
      for (const row of rows) {
        if (!row.file) continue;
        if (!data.pages.some((p) => p.handle === row.handle)) {
          data.pages.push({ handle: row.handle, pageName: row.handle, png: row.file, model: row.name, legend: 'complete', addedBy: 'panel' });
        }
      }
    }
  } catch (e) {
    /* same guard as the catalogue */
  }
  return jsonResp(data);
}

async function serveKit(env, request, path) {
  const file = path.slice('/assets/img/pages/'.length);
  const hit = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get('img:' + file, 'arrayBuffer') : null;
  if (!hit) return env.ASSETS.fetch(request);
  const ext = (file.split('.').pop() || '').toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'application/octet-stream';
  return new Response(hit, {
    headers: { 'content-type': type, 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' }
  });
}

function slug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function api(request, env, url) {
  const path = url.pathname.slice('/api/admin/'.length).replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  if (path === 'login' && method === 'POST') {
    const ip = clientIp(request);
    if (globalLocked()) return jsonResp({ ok: false, error: 'الدخول مقفول مؤقتاً بعد محاولات كتير. جرّب بعد ساعة.' }, 429);
    if (tooManyFails(ip)) return jsonResp({ ok: false, error: 'محاولات كتير. استنى ربع ساعة.' }, 429);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const user = String(body.u || '').trim();
    const pass = normPass(body.p);
    if (!env.ADMIN_USER || !env.SESSION_SECRET || !(await effectiveHash(env))) {
      return jsonResp({ ok: false, error: 'إعداد الأكونت لسه ما اكتملش على السيرفر' }, 503);
    }
    const userOk = eqBytes(enc.encode(user), enc.encode(await effectiveUser(env)));
    const passOk = await verifyPassword(pass, await effectiveHash(env));
    if (!userOk || !passOk) {
      noteFail(ip);
      noteGlobalFail();
      await new Promise((r) => setTimeout(r, 350));
      return jsonResp({ ok: false, error: 'الاسم أو كلمة المرور غلط' }, 401);
    }
    fails.delete(ip);
    globalFails = { n: 0, at: 0, lockedUntil: 0 };
    return issueSession(env, { ok: true, user: await effectiveUser(env) });
  }

  if (path === 'logout' && method === 'POST') {
    return jsonResp({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
  }

  const session = await sessionFrom(request, env);
  if (!session) return jsonResp({ ok: false, error: 'مش مسجل دخول' }, 401);
  if (method !== 'GET' && request.headers.get('x-inshield') !== '1') {
    return jsonResp({ ok: false, error: 'طلب مرفوض' }, 403);
  }

  if (path === 'username' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const current = normPass(body.current);
    const user = String(body.user || '').trim();
    if (!(await verifyPassword(current, await effectiveHash(env)))) return jsonResp({ ok: false, error: 'كلمة المرور الحالية غلط' }, 401);
    if (user.length < 3) return jsonResp({ ok: false, error: 'اسم المستخدم لازم ٣ حروف على الأقل' }, 400);
    if (!/^[A-Za-z0-9._@-]+$/.test(user)) return jsonResp({ ok: false, error: 'حروف إنجليزي وأرقام ونقطة أو شرطة بس' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    await env.CATALOGUE_KV.put('admin:user', user);
    await env.CATALOGUE_KV.put('admin:epoch', String(Date.now()));
    return issueSession(env, { ok: true, changed: true, user });
  }

  if (path === 'password' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const current = normPass(body.current);
    const next = normPass(body.next);
    const again = normPass(body.again);
    if (!(await verifyPassword(current, await effectiveHash(env)))) return jsonResp({ ok: false, error: 'كلمة المرور الحالية غلط' }, 401);
    if (next.length < 8) return jsonResp({ ok: false, error: 'الجديدة لازم ٨ حروف على الأقل' }, 400);
    if (next !== again) return jsonResp({ ok: false, error: 'الجديدة مش متطابقة في الخانتين' }, 400);
    if (next === current) return jsonResp({ ok: false, error: 'الجديدة هي هي القديمة' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    await env.CATALOGUE_KV.put('admin:pass', await hashPassword(next));
    await env.CATALOGUE_KV.put('admin:epoch', String(Date.now()));
    return issueSession(env, { ok: true, changed: true });
  }

  if (path === 'state' && method === 'GET') {
    const [live, draft, cat] = await Promise.all([readLive(env), readDraft(env), assetJson(env, request, '/assets/data/catalogue.json')]);
    let staticCount = 0;
    const brands = [];
    (cat && cat.brands ? cat.brands : []).forEach((b) => {
      staticCount += (b.models || []).length;
      brands.push({ id: b.id, name: b.name, ar: b.ar });
    });
    const seen = new Set(brands.map((b) => b.id));
    const repoRows = await readRepoModels(env, request);
    const allRows = (repoRows.models || []).concat(live.models.filter((r) => !(repoRows.models || []).some((x) => x.handle === r.handle)));
    allRows.forEach((r) => {
      if (!seen.has(r.brandId)) { seen.add(r.brandId); brands.push({ id: r.brandId, name: r.brandName, ar: r.brandAr || r.brandName }); }
    });
    brands.sort((a, b) => String(a.name).localeCompare(String(b.name), 'en'));
    return jsonResp({
      ok: true,
      user: await effectiveUser(env),
      liveCount: allRows.length,
      draftCount: draft.models.length,
      publishedAt: live.publishedAt || null,
      staticCount,
      brands,
      draft: draft.models.map((r) => ({ id: r.id, brandName: r.brandName, name: r.name, ar: r.ar, years: yearsOf(r), file: r.file || null, url: r.file ? '/assets/img/pages/' + r.file : null })),
      live: allRows.map((r) => ({ id: r.id, handle: r.handle, brandId: r.brandId, name: r.name, ar: r.ar, url: r.file ? '/assets/img/pages/' + r.file : null }))
    });
  }

  if (path === 'models' && method === 'GET') {
    const [cat, live] = await Promise.all([assetJson(env, request, '/assets/data/catalogue.json'), readLive(env)]);
    const rows = [];
    ((cat && cat.brands) || []).forEach((b) => {
      (b.models || []).forEach((m) => {
        rows.push({
          brand: b.name, brandAr: b.ar, brandId: b.id, model: m.name, ar: m.ar || '',
          years: (m.years || []).map((y) => Array.isArray(y) ? y.join('-') : y).join(' , '),
          img: !!(m.handle && m.status === 'has_diagram'),
          admin: !!m.admin
        });
      });
    });
    return jsonResp({ ok: true, total: rows.length, rows });
  }

  if (path === 'models' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const name = String(body.name || '').trim();
    const ar = String(body.ar || '').trim();
    const brandName = String(body.brandName || '').trim();
    const brandAr = String(body.brandAr || '').trim() || brandName;
    const yearFrom = parseInt(body.yearFrom, 10);
    const yearTo = parseInt(body.yearTo, 10);
    const file = String(body.file || '').trim();
    if (!name || !ar || !brandName) return jsonResp({ ok: false, error: 'لازم اسم الموديل والماركة والعنوان' }, 400);
    if (!yearFrom || !yearTo || yearTo < yearFrom || yearFrom < 1990 || yearTo > 2100) return jsonResp({ ok: false, error: 'السنين مش مظبوطة' }, 400);
    if (!/^admin-[a-z0-9-]+\.(webp|png|jpg|jpeg|svg)$/.test(file)) return jsonResp({ ok: false, error: 'لازم ترفع صورة الرسم الأول' }, 400);
    const stored = await env.CATALOGUE_KV.get('img:' + file, 'arrayBuffer');
    if (!stored) return jsonResp({ ok: false, error: 'الصورة مش موجودة، ارفعها تاني' }, 400);
    const brandId = String(body.brandId || '').trim() || slug(brandName);
    const draft = await readDraft(env);
    const handle = (String(body.handle || '').trim() || [brandId, slug(name), yearFrom + '-' + yearTo, 'interior-protection-kit'].join('-')).toLowerCase();
    if (draft.models.some((r) => r.handle === handle)) return jsonResp({ ok: false, error: 'فيه موديل بنفس العنوان في المسودة' }, 409);
    const row = {
      id: 'm' + Date.now().toString(36),
      handle, brandId, brandName, brandAr, name, ar, yearFrom, yearTo, file,
      createdAt: new Date().toISOString()
    };
    draft.models.push(row);
    draft.updatedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put('draft:v1', JSON.stringify(draft));
    return jsonResp({ ok: true, row: { id: row.id, handle, name, ar, url: '/assets/img/pages/' + file } });
  }

  if (path === 'delete' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const id = String(body.id || '');
    const draft = await readDraft(env);
    const before = draft.models.length;
    const gone = draft.models.find((r) => r.id === id);
    draft.models = draft.models.filter((r) => r.id !== id);
    if (draft.models.length === before) return jsonResp({ ok: false, error: 'الموديل مش موجود في المسودة' }, 404);
    draft.updatedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put('draft:v1', JSON.stringify(draft));
    if (gone && gone.file) {
      const live = await readLive(env);
      if (!live.models.some((r) => r.file === gone.file)) await env.CATALOGUE_KV.delete('img:' + gone.file);
    }
    return jsonResp({ ok: true });
  }

  if (path === 'upload' && method === 'POST') {
    const type = String(request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const ext = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : type === 'image/svg+xml' ? 'svg' : type === 'image/webp' ? 'webp' : '';
    if (!ext) return jsonResp({ ok: false, error: 'الملف لازم يكون صورة' }, 415);
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return jsonResp({ ok: false, error: 'الملف فاضي' }, 400);
    if (buf.byteLength > MAX_UPLOAD) return jsonResp({ ok: false, error: 'الصورة كبيرة، خليها أقل من ٦ ميجا' }, 413);
    const head = new Uint8Array(buf.slice(0, 16));
    const okPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
    const okJpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    const okWebp = String.fromCharCode(...head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP';
    const okSvg = String.fromCharCode(...head.slice(0, 5)).toLowerCase().includes('<svg') || String.fromCharCode(...head.slice(0, 5)).includes('<?xml');
    if (!(okPng || okJpg || okWebp || okSvg)) return jsonResp({ ok: false, error: 'الملف مش صورة صالحة' }, 415);
    const file = 'admin-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
    await env.CATALOGUE_KV.put('img:' + file, buf);
    return jsonResp({ ok: true, file, url: '/assets/img/pages/' + file, bytes: buf.byteLength });
  }

  if (path === 'unpublish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const handle = String(body.handle || '');
    const repoDoc = await readRepoModels(env, request);
    const inRepo = (repoDoc.models || []).some((r) => r.handle === handle);
    const live = await readLive(env);
    const inPending = live.models.some((r) => r.handle === handle);
    if (!inRepo && !inPending) return jsonResp({ ok: false, error: 'الموديل مش من اللوحة' }, 404);
    let commit = null;
    if (inRepo) {
      const gone = repoDoc.models.find((r) => r.handle === handle);
      const kept = repoDoc.models.filter((r) => r.handle !== handle);
      const files = [{ path: 'assets/data/admin-models.json', content: JSON.stringify({ version: 1, updated: new Date().toISOString(), models: kept }, null, 2) + '\n' }];
      if (gone && gone.file && !kept.some((r) => r.file === gone.file)) files.push({ path: 'assets/img/pages/' + gone.file, content: null });
      commit = await commitFiles(env, 'InShield admin: remove ' + (gone && gone.name ? gone.name : handle) + ' from the catalogue', files);
    }
    if (inPending) {
      live.models = live.models.filter((r) => r.handle !== handle);
      live.publishedAt = new Date().toISOString();
      await env.CATALOGUE_KV.put('live:v1', JSON.stringify(live));
    }
    return jsonResp({ ok: true, handle, commit });
  }

  if (path === 'publish' && method === 'POST') {
    if (!env.GITHUB_TOKEN) return jsonResp({ ok: false, error: 'النشر للسيرفر مش متظبط (توكن GitHub ناقص)' }, 503);
    const draft = await readDraft(env);
    if (!draft.models.length) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة' }, 400);
    for (const r of draft.models) {
      if (!r.handle || !r.name || !r.ar || !r.brandName || !r.file) return jsonResp({ ok: false, error: 'فيه موديل ناقص بيانات' }, 400);
      if (!(await env.CATALOGUE_KV.get('img:' + r.file))) return jsonResp({ ok: false, error: 'صورة ' + r.name + ' مش موجودة' }, 400);
    }
    const repoDoc = await readRepoModels(env, request);
    const models = (repoDoc.models || []).slice();
    for (const r of draft.models) if (!models.some((x) => x.handle === r.handle)) models.push(r);
    const files = [{
      path: 'assets/data/admin-models.json',
      content: JSON.stringify({ version: 1, updated: new Date().toISOString(), models }, null, 2) + '\n'
    }];
    for (const r of draft.models) {
      const buf = await env.CATALOGUE_KV.get('img:' + r.file, 'arrayBuffer');
      if (buf) files.push({ path: 'assets/img/pages/' + r.file, content: new Uint8Array(buf) });
    }
    const names = draft.models.map((r) => r.name).join(', ');
    const commit = await commitFiles(env, 'InShield admin: add ' + names + ' (panel)', files);
    /* keep the new rows visible in the seconds before the deploy lands */
    const live = await readLive(env);
    for (const r of draft.models) if (!live.models.some((x) => x.handle === r.handle)) live.models.push(r);
    live.publishedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put('live:v1', JSON.stringify(live));
    await env.CATALOGUE_KV.put('draft:v1', JSON.stringify({ models: [], updatedAt: live.publishedAt }));
    return jsonResp({
      ok: true,
      commit,
      publishedAt: live.publishedAt,
      count: models.length,
      links: draft.models.map((r) => ({ name: r.name, ar: r.ar, url: '/#/kit/' + r.brandId + '/' + r.handle, image: '/assets/img/pages/' + r.file }))
    });
  }

  return jsonResp({ ok: false, error: 'مسار غير معروف' }, 404);
}


/* الكاش: الملف اللي بيتنادى بـ?v= رقم ثابت مايتغيرش، فبيتخزن سنة immutable.
   الصور اللي من غير نسخة بتتخزن أسبوع، والـjs/css من غير نسخة يوم، والـHTML
   نفسه مايتخزنش عشان أي نشر يبان فوراً. */
function cacheControlFor(pathname, search) {
  if (/[?&]v=\d+/.test(search || '')) return 'public, max-age=31536000, immutable';
  if (/\.(?:webp|jpe?g|png|avif|gif|svg|ico)$/i.test(pathname)) return 'public, max-age=604800';
  if (/\.(?:woff2?|ttf|otf)$/i.test(pathname)) return 'public, max-age=31536000, immutable';
  if (/\.(?:css|js|mjs)$/i.test(pathname)) return 'public, max-age=86400';
  return 'public, max-age=0, must-revalidate';
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    /* أي طلب جاي على http بيتحول لـhttps بـ308 دائم، بنفس المسار والاستعلام. */
    const proto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')).toLowerCase();
    if (proto === 'http') {
      const httpsUrl = new URL(request.url);
      httpsUrl.protocol = 'https:';
      return new Response(null, { status: 308, headers: { location: httpsUrl.toString(), 'cache-control': 'public, max-age=3600' } });
    }
    try {
      if (path.startsWith('/api/admin/')) return await api(request, env, url);
      if (path === '/admin' || path === '/admin/' || path === '/admin/index.html') {
        const session = await sessionFrom(request, env);
        const html = session ? panelPage() : loginPage();
        /* من غير كوكي: الصفحة بتترجع 401 مع فورم الدخول، فالزائر بيشوف الفورم
           والسكانر بيعرف إن المسار مقفول مش مفتوح. */
        return new Response(html, {
          status: session ? 200 : 401,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
            'x-frame-options': 'DENY',
            'x-robots-tag': 'noindex, nofollow',
            'referrer-policy': 'same-origin'
          }
        });
      }
      if (path.startsWith('/assets/img/pages/admin-')) return await serveKit(env, request, path);
      if (path === '/assets/data/catalogue.json') return await mergedCatalogue(env, request);
      if (path === '/assets/data/pages-manifest.json') return await mergedPages(env, request);
      const res = await env.ASSETS.fetch(request);
      const out = new Response(res.body, res);
      out.headers.set('cache-control', cacheControlFor(path, url.search));
      return out;
    } catch (err) {
      return new Response('Server error: ' + (err && err.message ? err.message : 'unknown'), { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
  }
};
