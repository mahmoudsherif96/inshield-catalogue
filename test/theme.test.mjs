import fs from 'node:fs';
import path from 'node:path';

/* Colours stage checks, run against dist/ with a stubbed KV and GitHub API.
   Usage: HASH=... PW=... node test/theme.test.mjs */
const ROOT = path.resolve('.');
const dist = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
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
  async get(k, t) { if (t && typeof t === "object") t = t.type; if (!store.has(k)) return null; const v = store.get(k); if (t === 'json') return JSON.parse(new TextDecoder().decode(v)); if (t === 'arrayBuffer') return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength); return new TextDecoder().decode(v); },
  async put(k, v) { store.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); },
  async delete(k) { store.delete(k); }
};
const captured = { blobs: [], commit: null, tree: null };
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    const body = init && init.body ? JSON.parse(init.body) : null;
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'headsha123' } }));
    if (u.pathname.includes('/git/commits/headsha123')) return new Response(JSON.stringify({ sha: 'headsha123', tree: { sha: 'basetree' } }));
    if (u.pathname.endsWith('/git/blobs')) { const id = 'blob' + captured.blobs.length; captured.blobs.push({ id, body }); return new Response(JSON.stringify({ sha: id })); }
    if (u.pathname.endsWith('/git/trees')) { captured.tree = body; return new Response(JSON.stringify({ sha: 'newtree' })); }
    if (u.pathname.endsWith('/git/commits')) { captured.commit = body; return new Response(JSON.stringify({ sha: 'newcommit' })); }
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
    if (u.pathname.includes('/contents/')) return new Response('Not found', { status: 404 });
  }
  return new Response('blocked', { status: 502 });
};

const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS || 's', GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
let cookie = '';
async function call(p, o = {}) { const r = await worker.fetch(new Request('https://x.dev' + p, o), env); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r; }
const jh = (x = {}) => Object.assign({ 'content-type': 'application/json', 'x-inshield': '1', cookie }, x);

let fails = 0;
function ok(name, cond, extra) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  <<< ' + JSON.stringify(extra))); if (!cond) fails++; }

const shipped = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/theme.json'), 'utf8')).tokens;
const cssNow = fs.readFileSync(path.join(ROOT, 'assets/css/styles.css'), 'utf8');

/* ---- 0. the stylesheet itself ---- */
{
  const clean = cssNow.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const decls = [];
  {
    let i = 0, start = 0, stack = [];
    while (i < clean.length) {
      const c = clean[i];
      if (c === '{') { stack.push(clean.slice(start, i).trim()); i++; start = i; continue; }
      if (c === ';' || c === '}') {
        const d = clean.slice(start, i);
        const ci = d.indexOf(':');
        if (ci > 0 && !d.includes('{') && !d.includes('}')) decls.push({ prop: d.slice(0, ci).trim().toLowerCase(), val: d.slice(ci + 1) });
        if (c === '}') stack.pop();
        i++; start = i; continue;
      }
      i++;
    }
  }
  const BG = new Set(['background', 'background-color', 'background-image']);
  const bgs = decls.filter((d) => BG.has(d.prop));
  const noUrl = (v) => v.replace(/url\([^)]*\)/gi, (m) => ' '.repeat(m.length));
  const noFallback = (v) => v.replace(/var\([^()]*\)/g, 'var(--x)');
  const raw = bgs.filter((d) => /#[0-9a-fA-F]{3,8}\b/.test(noFallback(noUrl(d.val))) || /rgba?\(\s*\d/.test(noFallback(noUrl(d.val))));
  ok('background declarations: ' + bgs.length + ', every one reads from a token', raw.length === 0, raw.slice(0, 4));
  const vars = [...cssNow.matchAll(/var\((--[a-z0-9-]+)(,)?/g)];
  const declared = new Set([...cssNow.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  // tokens that only exist in theme.css must carry their original value as a fallback,
  // so a missing /theme.css cannot change the page
  const needsFallback = vars.filter((m) => !m[2] && !declared.has(m[1]) && m[1].indexOf('--sf-') === 0);
  ok('every token that only lives in theme.css carries a fallback', needsFallback.length === 0, [...new Set(needsFallback.map((m) => m[1]))].slice(0, 8));
  const colourish = new Set([...vars.map((m) => m[1])].filter((t) => t.indexOf('--sf-') === 0 || /^--(bg|bg-2|panel|panel-2|line|line-2|accent|accent-hi|accent-rgb|green|green-deep|green-soft|silver|text|muted|ink|ink-2|paper|hair)$/.test(t)));
  const missing = [...colourish].filter((t) => !declared.has(t) && !(t in shipped));
  ok('every colour var() the stylesheet uses is declared or shipped in theme.json', missing.length === 0, missing);
}

/* ---- 1. /theme.css ---- */
let r = await call('/theme.css');
const emittedText = await r.text();
const emitted = new Map();
for (const m of emittedText.matchAll(/(--[a-z0-9-]+):([^;}]+)/gi)) emitted.set(m[1], m[2].trim());
ok('theme.css is served as CSS', r.status === 200 && /text\/css/.test(r.headers.get('content-type') || ''), r.status);
ok('theme.css emits every shipped token (' + Object.keys(shipped).length + ')', Object.keys(shipped).every((t) => emitted.has(t)), Object.keys(shipped).filter((t) => !emitted.has(t)));
const wrong = Object.entries(shipped).filter(([t, v]) => {
  const got = (emitted.get(t) || '').toLowerCase();
  if (t.indexOf('-rgb') > -1) {
    const n = parseInt(v.slice(1), 16);
    return got !== [((n >> 16) & 255), ((n >> 8) & 255), (n & 255)].join(', ');
  }
  return got !== v.toLowerCase();
});
ok('every emitted value equals theme.json', wrong.length === 0, wrong.slice(0, 4));
ok('aliases follow their master', emitted.get('--paper') === emitted.get('--bg') && emitted.get('--green') === emitted.get('--accent') && emitted.get('--ink') === emitted.get('--text'), { paper: emitted.get('--paper'), bg: emitted.get('--bg') });
ok('--accent-rgb is derived from --accent', emitted.get('--accent-rgb') === '47, 180, 90', emitted.get('--accent-rgb'));

/* ---- 2. auth ---- */
r = await call('/api/admin/theme');
ok('theme state needs a session', r.status === 401, r.status);
r = await call('/api/admin/theme', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tokens: {} }) });
ok('anonymous theme write rejected', r.status === 401, r.status);
r = await call('/api/admin/login', { method: 'POST', headers: jh(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
ok('login', r.status === 200, r.status);
r = await call('/api/admin/theme', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: '{}' });
ok('theme write without x-inshield rejected', r.status === 403, r.status);

/* ---- 3. state ---- */
r = await call('/api/admin/theme', { headers: { cookie } });
const st = await r.json();
const nm = (t) => (typeof t === 'string' ? t : t.token);
const groupTokens = (st.groups || []).reduce((a, g) => a.concat(g.tokens.map(nm)), []);
ok('state: nine groups', st.ok && st.groups.length === 9, st.groups && st.groups.map((g) => g.id));
ok('state: groups cover every token exactly once', groupTokens.length === Object.keys(shipped).length && new Set(groupTokens).size === groupTokens.length, { got: groupTokens.length, want: Object.keys(shipped).length });
const sameMap = (a, b) => { const ka = Object.keys(a || {}).sort(), kb = Object.keys(b || {}).sort(); return ka.length === kb.length && ka.every((k, i) => k === kb[i] && String(a[k]).toLowerCase() === String(b[k]).toLowerCase()); };
ok('state: effective equals the shipped defaults', sameMap(st.effective, shipped), { got: Object.keys(st.effective || {}).length, want: Object.keys(shipped).length });
ok('state: no draft yet', st.hasDraft === false, st.hasDraft);

/* ---- 4. bad input ---- */
const badHex = Object.assign({}, shipped, { '--accent': 'red' });
r = await call('/api/admin/theme', { method: 'POST', headers: jh(), body: JSON.stringify({ tokens: badHex }) });
ok('invalid colour rejected', r.status === 400, r.status);
const short = Object.assign({}, shipped, { '--accent': '#f00' });
r = await call('/api/admin/theme', { method: 'POST', headers: jh(), body: JSON.stringify({ tokens: short }) });
ok('3-digit hex rejected', r.status === 400, r.status);
const missing = Object.assign({}, shipped);
delete missing['--sf-light-01'];
r = await call('/api/admin/theme', { method: 'POST', headers: jh(), body: JSON.stringify({ tokens: missing }) });
ok('a missing token is rejected', r.status === 400, r.status);

/* ---- 5. draft never reaches the site ---- */
const draftTokens = Object.assign({}, shipped, { '--bg': '#101010', '--panel': '#202020', '--accent': '#ff0000', '--sf-dark-01': '#333333' });
r = await call('/api/admin/theme', { method: 'POST', headers: jh(), body: JSON.stringify({ tokens: draftTokens }) });
ok('draft saved', r.status === 200 && (await r.json()).ok, r.status);
r = await call('/theme.css');
ok('draft is not live', (await r.text()).includes('--bg:' + shipped['--bg']), 'draft leaked');
r = await call('/api/admin/theme', { headers: { cookie } });
const st2 = await r.json();
ok('state reports a draft', st2.hasDraft === true && st2.differs === true, { d: st2.hasDraft, diff: st2.differs });

/* ---- 6. publish ---- */
await KV.put('draft:v1', JSON.stringify({ models: [{ id: 'x', handle: 'h', name: 'n', ar: 'a', brandName: 'b', brandId: 'b', yearFrom: 2026, yearTo: 2027, file: 'admin-t.png' }], updatedAt: 'now' }));
r = await call('/api/admin/theme/publish', { method: 'POST', headers: jh(), body: JSON.stringify({ tokens: draftTokens }) });
const pub = await r.json();
ok('publish ok', r.status === 200 && pub.ok, pub);
ok('publish commits one file: assets/data/theme.json', captured.tree && captured.tree.tree.length === 1 && captured.tree.tree[0].path === 'assets/data/theme.json', captured.tree && captured.tree.tree.map((t) => t.path));
let doc = null;
try { doc = JSON.parse(Buffer.from(captured.blobs[0].body.content, 'base64').toString('utf8')); } catch (e) {}
ok('committed theme.json is valid and carries the new tokens', doc && doc.tokens && doc.tokens['--accent'] === '#ff0000' && doc.tokens['--bg'] === '#101010' && Object.keys(doc.tokens).length === Object.keys(shipped).length, doc && Object.keys(doc.tokens || {}).length);
ok('commit message names the change', /ألوان الموقع/.test(captured.commit && captured.commit.message), captured.commit && captured.commit.message);
r = await call('/theme.css');
const live = await r.text();
ok('published theme is live before the deploy', live.includes('--bg:#101010') && live.includes('--accent-rgb:255, 0, 0') && live.includes('--paper:#101010'), live.slice(0, 120));
r = await call('/api/admin/state', { headers: { cookie } });
ok('publishing colours leaves the models draft alone', (await r.json()).draftCount === 1);
await KV.delete('draft:v1');

/* ---- 7. reset + discard ---- */
r = await call('/api/admin/theme/reset', { method: 'POST', headers: jh(), body: '{}' });
const reset = await r.json();
ok('reset returns the original palette', reset.ok && reset.tokens['--accent'] === '#2fb45a' && reset.tokens['--bg'] === '#fafaf8', reset.tokens && reset.tokens['--accent']);
r = await call('/theme.css');
ok('reset alone does not change the live site', (await r.text()).includes('--bg:#101010'), 'reset leaked');
r = await call('/api/admin/theme/discard', { method: 'POST', headers: jh(), body: '{}' });
ok('discard ok', (await r.json()).ok === true);
r = await call('/api/admin/theme', { headers: { cookie } });
ok('draft gone after discard', (await r.json()).hasDraft === false);

/* ---- 7b. the panel's own chrome cannot be reached by the site theme ---- */
{
  const panel = await (await call('/admin', { headers: { cookie } })).text();
  ok('panel does not load /theme.css', panel.indexOf('/theme.css') === -1, 'panel links the site theme');
  const styleBlock = (panel.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
  const ownVars = new Set([...styleBlock.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  ok('panel defines its own colour tokens', ownVars.size >= 8 && ![...ownVars].some((v) => v.indexOf('--sf-') === 0), [...ownVars]);
  const themeSheet = await (await call('/theme.css')).text();
  const themeTokens = new Set([...themeSheet.matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]));
  const leaked = [...ownVars].filter((v) => themeTokens.has(v) && v.indexOf('--sf-') === 0);
  ok('panel chrome shares no surface token with the site theme', leaked.length === 0, leaked);
  ok('panel chrome is not written in var() of site surface tokens', !/var\(--sf-/.test(styleBlock), 'panel uses a site surface token');
}

/* ---- 8. pages + deploy ---- */
for (const page of ['index.html', 'credits.html']) {
  const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
  const iTheme = html.indexOf('/theme.css');
  const iStyles = html.indexOf('assets/css/styles.css');
  ok(page + ' loads /theme.css after styles.css', iTheme > 0 && iTheme > iStyles, { iTheme, iStyles });
}
const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/deploy-worker.yml'), 'utf8');
/* الاتجاه اتقلب. الموقع بيقرا الألوان من theme:live في التخزين، والملف اللي في
   الريبو بقى مرآة بتتكتب بعد النشر. يعني الديبلوي ما ينفعش يمسح theme:live،
   وإلا الألوان اللي اتنشرت من اللوحة تتمسح مع أول ديبلوي.
   الشيك القديم كان بيطلب العكس، فبقى بيحرس الغلطة بدل ما يحرس الحاجة. */
ok('deploy does not clear theme:live', !/theme:live/.test(wf));
/* والملف اللي في الريبو مش شرط يتشحن على التخزين: العامل بيرجع لملف الموقع
   نفسه لو repo:theme مش موجود، فالشيك بقى على الغياب ده مش على خطوة في الوركفلو. */
ok('the worker falls back to the shipped theme file', /kvJson\(env, 'repo:theme'\)/.test(fs.readFileSync(path.join(ROOT, 'worker/index.js'), 'utf8')));

console.log(fails ? '\n' + fails + ' FAILED' : '\nall theme checks passed');
process.exit(fails ? 1 : 0);
