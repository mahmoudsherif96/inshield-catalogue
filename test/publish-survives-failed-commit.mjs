/* A publish survives a failed commit.
   A panel publish writes its change into KV (published:v1 and the per-area keys) and
   then tries to commit the same change to the repo. The commit is a bonus: with a dead
   token the publish still succeeds and the change still stays live, because the deploy
   never touches those keys and the site merges the override over the repo catalogue.
   These checks pin that: a failed commit keeps the change, reports the error, and a
   working commit keeps it too.

   Run: node test/publish-survives-failed-commit.mjs
   Supersedes the 0f6c8fe rollback guard, which was removed in a1a432d: that guard restored
   KV when the commit failed, which would undo exactly the publish the overlay is there to keep.      (no dist, no network, no credentials) */
import worker from '../worker/index.js';
const enc = new TextEncoder();
let fails = 0;
const ok = (name, cond, extra) => {
  if (!cond) fails++;
  console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  <<< ' + JSON.stringify(extra)));
};

function makeKV(seed) {
  const map = new Map(Object.entries(seed || {}).map(([k, v]) => [k, enc.encode(v)]));
  return {
    map,
    async get(k, t) { if (t && typeof t === "object") t = t.type;
      if (!map.has(k)) return null;
      const v = map.get(k);
      if (t === 'json') return JSON.parse(new TextDecoder().decode(v));
      if (t === 'arrayBuffer') return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength);
      return new TextDecoder().decode(v);
    },
    async put(k, v) { map.set(k, typeof v === 'string' ? enc.encode(v) : new Uint8Array(v)); },
    async delete(k) { map.delete(k); },
    async list() { return { keys: [...map.keys()].map((name) => ({ name })), list_complete: true }; },
    async getWithMetadata(k) { return { value: await this.get(k), metadata: null }; }
  };
}
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sessionCookie(secret) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64u(await crypto.subtle.sign('HMAC', k, enc.encode('v3.' + exp + '.u1.0')));
  return 'inshield_admin=' + exp + '.u1.0.' + sig;
}
function envFor(kv, gh) {
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.startsWith('https://api.github.com')) return gh(url);
    return new Response('blocked', { status: 502 });
  };
  return {
    CATALOGUE_KV: kv, SESSION_SECRET: 'test-secret', ADMIN_USER: 'owner',
    ADMIN_PASS_HASH: 'pbkdf2$sha256$100000$c2FsdA$hash', GITHUB_TOKEN: 'a-dead-token',
    ASSETS: { fetch: async () => new Response('nf', { status: 404 }) }
  };
}
const COOKIE = await sessionCookie('test-secret');
async function call(env, path) {
  const r = await worker.fetch(new Request('https://example.workers.dev/api/admin/' + path, {
    method: 'POST',
    headers: { cookie: COOKIE, 'content-type': 'application/json', 'x-inshield': '1' },
    body: '{}'
  }), env, {});
  return { status: r.status, json: await r.json().catch(() => null) };
}
const deadGH = async () => new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 });
const liveGH = async (url) => {
  if (url.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'headsha' } }));
  if (url.includes('/git/commits/headsha')) return new Response(JSON.stringify({ sha: 'headsha', tree: { sha: 'basetree' } }));
  if (url.endsWith('/git/blobs')) return new Response(JSON.stringify({ sha: 'blob1' }));
  if (url.endsWith('/git/trees')) return new Response(JSON.stringify({ sha: 'newtree' }));
  if (url.endsWith('/git/commits')) return new Response(JSON.stringify({ sha: 'newcommit' }));
  if (url.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
  return new Response('Not Found', { status: 404 });
};
const snap = (kv) => JSON.stringify([...kv.map.entries()].map(([k, v]) => [k, new TextDecoder().decode(v)]).sort());

/* a dead token: the publish must still land, and the failure must be reported */
/* slides is left out on purpose: its draft reset reads the published slider first,
   and a bare test env has none. gallery is the one that deletes its draft after the
   commit attempt, which is the case that exposed the rollback hole. */
for (const stage of ['theme', 'gallery']) {
  const kv = makeKV();
  const env = envFor(kv, deadGH);
  const draft = await call(env, stage + '/reset');
  ok(stage + ': draft stage answers', draft.status === 200 && draft.json && draft.json.ok === true, draft);
  const before = snap(kv);
  const r = await call(env, stage + '/publish');
  ok(stage + ': failed commit is reported', !!(r.json && r.json.commitError), r.json);
  ok(stage + ': the change is kept anyway', snap(kv) !== before, { before: before.slice(0, 80) });
}

/* a working token: the publish must stick */
{
  const kv = makeKV();
  const env = envFor(kv, liveGH);
  await call(env, 'theme/reset');
  const before = snap(kv);
  const r = await call(env, 'theme/publish');
  ok('good token: no commit error', !!(r.json && !r.json.commitError), r.json);
  ok('good token: the published value is kept', snap(kv) !== before);
}

console.log(fails ? '\n' + fails + ' check(s) failed' : '\nall rollback checks passed');
process.exit(fails ? 1 : 0);
