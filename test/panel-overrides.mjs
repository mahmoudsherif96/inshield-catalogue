/* Panel overrides survive a deploy without any GitHub token.
   A panel publish writes its change into published:v1, which the deploy never touches,
   and the served catalogue is the repo catalogue with those overrides applied on top.
   The two cases that are the whole design: an override still wins after a deploy that
   rewrites the base catalogue, and removing it restores the base value. Plus the one
   that stops this hiding a failure: if the repo changed the value under the override,
   the override must not win - the repo wins and the panel is told there is a conflict.

   Run: node test/panel-overrides.mjs   (no network, no dist, no credentials) */
import worker from '../worker/index.js';
const enc = new TextEncoder();
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  <<< ' + JSON.stringify(extra))); };

function makeKV(seed) {
  const map = new Map(Object.entries(seed || {}).map(([k, v]) => [k, enc.encode(v)]));
  return {
    map,
    async get(k, t) { if (t && typeof t === "object") t = t.type; if (!map.has(k)) return null; const v = map.get(k); if (t === 'json') return JSON.parse(new TextDecoder().decode(v)); return new TextDecoder().decode(v); },
    async put(k, v) { map.set(k, typeof v === 'string' ? enc.encode(v) : new Uint8Array(v)); },
    async delete(k) { map.delete(k); },
    async list() { return { keys: [...map.keys()].map((name) => ({ name })), list_complete: true }; },
    async getWithMetadata(k) { return { value: await this.get(k), metadata: null }; }
  };
}
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function cookie(secret) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64u(await crypto.subtle.sign('HMAC', k, enc.encode('v3.' + exp + '.u1.0')));
  return 'inshield_admin=' + exp + '.u1.0.' + sig;
}
const CAT = {
  version: 7, brands: [{ id: 'acme', name: 'Acme', ar: 'أكمي', models: [
    { id: 'acme-one-2024', handle: 'acme-one-2024-kit', name: 'One', ar: 'ون', years: [[2024, 2024]], pieces: [{ n: '1', en: 'Screen', ar: 'شاشة' }], interior: 'assets/img/interiors/acme-one-2024.jpg' }
  ] }]
};
function envFor(kv, catText) {
  globalThis.fetch = async () => new Response('blocked', { status: 502 });
  return {
    CATALOGUE_KV: kv, SESSION_SECRET: 's', ADMIN_USER: 'owner',
    ADMIN_PASS_HASH: 'pbkdf2$sha256$100000$c2FsdA$hash', GITHUB_TOKEN: 'dead',
    ASSETS: { fetch: async (req) => {
      const u = new URL(typeof req === 'string' ? req : req.url);
      if (u.pathname.endsWith('/catalogue.json')) return new Response(catText, { headers: { 'content-type': 'application/json' } });
      const docs = { 'slides.json': { slides: [{ arH: 'original', enH: 'original' }] }, 'gallery.json': { items: [] }, 'reviews.json': { rating: 4.9, count: 27 } };
      for (const k of Object.keys(docs)) if (u.pathname.endsWith('/' + k)) return new Response(JSON.stringify(docs[k]), { headers: { 'content-type': 'application/json' } });
      return new Response('{}', { headers: { 'content-type': 'application/json' } });
    } }
  };
}
const COOKIE = await cookie('s');
async function call(env, path, method, body) {
  const r = await worker.fetch(new Request('https://x.workers.dev/api/admin/' + path, {
    method: method || 'GET', headers: { cookie: COOKIE, 'content-type': 'application/json', 'x-inshield': '1' },
    body: body ? JSON.stringify(body) : undefined
  }), env, {});
  return { status: r.status, json: await r.json().catch(() => null) };
}
const served = async (env) => {
  const r = await worker.fetch(new Request('https://x.workers.dev/assets/data/catalogue.json'), env, {});
  return r.json();
};

/* 1. publish a piece edit; it is served without any commit (token is dead) */
const kv = makeKV();
const env = envFor(kv, JSON.stringify(CAT));
const pub = await call(env, 'cars/pieces/publish', 'POST', { items: [{ id: 'acme-one-2024', pieces: [{ n: '1', en: 'Screen', ar: 'شاشة' }, { n: '2', en: 'Console', ar: 'كونسول' }] }] });
ok('publish answers', pub.status === 200 && pub.json && pub.json.ok === true, pub.json);
ok('the commit failed, as expected with a dead token', !!(pub.json && pub.json.commitError), pub.json && pub.json.commitError);
let cat = await served(env);
let row = cat.brands[0].models[0];
ok('the edit is served with no commit at all', row.pieces.length === 2, row.pieces);

/* 2. simulate a deploy: the base catalogue is rewritten from the repo, KV prefix untouched */
const deployEnv = envFor(kv, JSON.stringify(CAT));
cat = await served(deployEnv);
row = cat.brands[0].models[0];
ok('the override survives a deploy that rewrites the base', row.pieces.length === 2, row.pieces);

/* 3. the panel says it is unpushed */
let st = await call(deployEnv, 'state', 'GET');
ok('state reports one override, unpushed', st.json && st.json.overrides && st.json.overrides.total === 1 && st.json.overrides.unpushed === 1, st.json && st.json.overrides);

/* 4. the repo now changes the same row: the repo wins and the panel is told */
const CAT2 = JSON.parse(JSON.stringify(CAT));
CAT2.brands[0].models[0].pieces = [{ n: '1', en: 'Screen', ar: 'شاشة' }, { n: '2', en: 'Console', ar: 'كونسول' }, { n: '3', en: 'Trim', ar: 'تريم' }];
const conflictEnv = envFor(kv, JSON.stringify(CAT2));
cat = await served(conflictEnv);
row = cat.brands[0].models[0];
ok('a changed base wins over the stale override', row.pieces.length === 3, row.pieces);
st = await call(conflictEnv, 'state', 'GET');
ok('the conflict is surfaced to the panel', st.json && st.json.overrides.conflicts.length === 1, st.json && st.json.overrides);

/* 4b. slider, gallery and reviews overrides are counted too, not just the catalogue ones */
{
  const kv2 = makeKV();
  const env2 = envFor(kv2, JSON.stringify(CAT));
  const canon = (v) => JSON.stringify(v === undefined ? null : v);
  const sha = async (v) => {
    const b = await crypto.subtle.digest('SHA-256', enc.encode(canon(v)));
    return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
  };
  const docs = { slides: { slides: [{ arH: 'original', enH: 'original' }] }, gallery: { items: [] }, reviews: { rating: 4.9, count: 27 } };
  await kv2.put('published:v1', JSON.stringify({
    version: 1, updatedAt: new Date().toISOString(),
    slides: { slides: [{ arH: 'edited', enH: 'edited' }] },
    gallery: { items: [] },
    reviews: { rating: 4.9, count: 27 },
    base: { slides: await sha(docs.slides), gallery: await sha(docs.gallery), reviews: await sha(docs.reviews) }
  }));
  let st2 = await call(env2, 'state', 'GET');
  ok('a slider edit is counted', st2.json && st2.json.overrides.total === 3, st2.json && st2.json.overrides);
  ok('the slider edit reads as unpushed', st2.json && st2.json.overrides.unpushed === 1, st2.json && st2.json.overrides);
  ok('no conflict while the base matches', st2.json && st2.json.overrides.conflicts.length === 0, st2.json && st2.json.overrides);
  /* a stamp that moved is not a difference: same content, new updatedAt */
  const kv3 = makeKV();
  const env3 = envFor(kv3, JSON.stringify(CAT));
  const same = { slides: [{ arH: 'original', enH: 'original' }] };
  await kv3.put('published:v1', JSON.stringify({
    version: 1, updatedAt: '2026-12-18T00:00:00.000Z',
    slides: Object.assign({}, same, { updatedAt: '2026-12-18T01:00:00.000Z' }),
    base: { slides: await sha(docs.slides) }
  }));
  const st3 = await call(env3, 'state', 'GET');
  ok('an identical doc with a new stamp reads as pushed', st3.json && st3.json.overrides.unpushed === 0, st3.json && st3.json.overrides);
  /* and a stamp nested inside a slide is not a difference either */
  const kv4 = makeKV();
  const env4 = envFor(kv4, JSON.stringify(CAT));
  await kv4.put('published:v1', JSON.stringify({
    version: 1,
    slides: { slides: [{ arH: 'original', enH: 'original', updatedAt: '2026-12-18T02:00:00.000Z' }] },
    base: { slides: await sha(docs.slides) }
  }));
  const st4 = await call(env4, 'state', 'GET');
  ok('a nested stamp does not make a doc unpushed', st4.json && st4.json.overrides.unpushed === 0, st4.json && st4.json.overrides);
}

/* 5. removing the override restores the base value */
await kv.put('published:v1', JSON.stringify({ version: 1, updatedAt: new Date().toISOString() }));
cat = await served(envFor(kv, JSON.stringify(CAT)));
ok('removing the override restores the base', cat.brands[0].models[0].pieces.length === 1, cat.brands[0].models[0].pieces);

console.log(fails ? '\n' + fails + ' check(s) failed' : '\nall overlay checks passed');
process.exit(fails ? 1 : 0);
