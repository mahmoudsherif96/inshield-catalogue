import fs from 'node:fs';
import path from 'node:path';

/* السلايدر: الشرائح بيانات، و index.html بيتولد منها، والنشر بيكتب الاتنين مع بعض.
   Run: HASH=... PW=... SESS=... node test/slides.test.mjs */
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
  async get(k, t) { if (t && typeof t === "object") t = t.type;
    if (!store.has(k)) return null;
    const v = store.get(k);
    if (t === 'json') return JSON.parse(new TextDecoder().decode(v));
    if (t === 'arrayBuffer') return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength);
    return new TextDecoder().decode(v);
  },
  async put(k, v) { store.set(k, typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v)); },
  async delete(k) { store.delete(k); }
};
let lastTree = null;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('https://api.github.com')) {
    const u = new URL(url);
    const body = init && init.body ? JSON.parse(init.body) : null;
    if (u.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ object: { sha: 'h' } }));
    if (u.pathname.includes('/git/commits/h')) return new Response(JSON.stringify({ sha: 'h', tree: { sha: 't' } }));
    if (u.pathname.endsWith('/git/blobs')) return new Response(JSON.stringify({ sha: 'b' + Math.random().toString(36).slice(2, 8) }));
    if (u.pathname.endsWith('/git/trees')) { lastTree = body; return new Response(JSON.stringify({ sha: 't2' })); }
    if (u.pathname.endsWith('/git/commits')) return new Response(JSON.stringify({ sha: 'c' }));
    if (u.pathname.endsWith('/git/refs/heads/main')) return new Response(JSON.stringify({ ok: true }));
    return new Response('Not found', { status: 404 });
  }
  return new Response('blocked', { status: 502 });
};

const env = { ASSETS, CATALOGUE_KV: KV, ADMIN_USER: 'admin', ADMIN_PASS_HASH: process.env.HASH, SESSION_SECRET: process.env.SESS, GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const mod = await import(path.join(ROOT, 'worker/index.js'));
const worker = mod.default;
const slidesMod = await import(path.join(ROOT, 'worker/slides.js'));

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? '  <<< ' + JSON.stringify(extra) : '')); }
}
function J(x) { return Object.assign({ 'content-type': 'application/json', 'x-inshield': '1' }, x || {}); }
async function call(p, o) { return worker.fetch(new Request('https://x.dev' + p, o), env); }

/* ---------- 1. الملف والصفحة ---------- */
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/slides.json'), 'utf8'));
const v = slidesMod.validateSlides(data.slides);
check('slides.json is valid', v.ok, v.error);
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const want = slidesMod.renderSlider(v.slides);
const start = html.indexOf('    <section class="hslider is-two"');
const end = html.indexOf('    </section>\n', start) + '    </section>\n'.length;
check('index.html carries exactly the rendered slider', html.slice(start, end) === want);
check('every slide is in the page', v.slides.every((s) => html.includes(s.arH) && html.includes(s.href)));
check('the page still has the dots container', html.includes('<div class="hs-dots" id="hsDots"'));
check('the page has one dot per slide', (html.slice(start, end).match(/class="hs-dot(?![s])/g) || []).length === v.slides.length);

/* ---------- 2. التحقق ---------- */
const bad = [
  ['no slides', []],
  ['too many', new Array(9).fill(v.slides[1])],
  ['bad image path', [Object.assign({}, v.slides[0], { img: 'assets/img/elsewhere/x.jpg' })]],
  ['no arabic heading', [Object.assign({}, v.slides[0], { arH: '' })]],
  ['plain with a desktop image', [Object.assign({}, v.slides[0], { imgD: 'assets/img/hero/x.jpg' })]],
  ['photo without a desktop image', [Object.assign({}, v.slides[1], { imgD: '' })]],
  ['bad link', [Object.assign({}, v.slides[0], { href: 'javascript:alert(1)' })]],
  ['bad kind', [Object.assign({}, v.slides[1], { kind: 'nope' })]],
  ['duplicate ids', [v.slides[0], Object.assign({}, v.slides[1], { id: v.slides[0].id })]]
];
for (const [why, list] of bad) {
  const r = slidesMod.validateSlides(list);
  check('rejects: ' + why, r.ok === false, r);
}

/* ---------- 3. الدخول والصلاحيات ---------- */
let r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'admin', p: process.env.PW }) });
let cookie = (r.headers.get('set-cookie') || '').split(';')[0];
check('owner login', r.status === 200 && !!cookie, r.status);
const owner = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie }, (o && o.headers) || {}) }));

r = await owner('/api/admin/slides');
let got = await r.json();
check('owner reads the slides', r.status === 200 && got.ok && got.slides.length === 4, r.status);
check('the readout carries the shipped set', Array.isArray(got.shipped) && got.shipped.length === 4);
check('the readout carries the kinds', Array.isArray(got.kinds) && got.kinds.length >= 5);
check('no draft yet', got.hasDraft === false && got.differs === false);

r = await call('/api/admin/slides');
check('slides need a session', r.status === 401, r.status);

/* a person with slider.edit only */
await owner('/api/admin/users/add', { method: 'POST', headers: J(), body: JSON.stringify({ user: 'sedit', temp: 'sedittemp123', perms: ['slider.edit'] }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'sedit', p: 'sedittemp123' }) });
let ck = (r.headers.get('set-cookie') || '').split(';')[0];
await call('/api/admin/password', { method: 'POST', headers: Object.assign({ cookie: ck }, J()), body: JSON.stringify({ current: 'sedittemp123', next: 'seditpass1234', again: 'seditpass1234' }) });
r = await call('/api/admin/login', { method: 'POST', headers: J(), body: JSON.stringify({ u: 'sedit', p: 'seditpass1234' }) });
ck = (r.headers.get('set-cookie') || '').split(';')[0];
const editor = (p, o) => call(p, Object.assign({}, o, { headers: Object.assign({ cookie: ck }, (o && o.headers) || {}) }));

r = await editor('/api/admin/slides');
check('slider.edit reads the slides', r.status === 200, r.status);
r = await editor('/api/admin/slides/publish', { method: 'POST', headers: J(), body: '{}' });
check('slider.edit cannot publish', r.status === 403 && (await r.json()).code === 'no_perm', r.status);

/* ---------- 4. مسودة ---------- */
const withNew = v.slides.concat([{
  id: 's5', kind: 'photo', img: 'assets/img/hero/admin-test.webp', imgD: 'assets/img/hero/admin-test-d.webp',
  alt: '', w: 780, h: 1688, href: '#/electric', clearDelivery: false,
  arH: 'شريحة جديدة من الاختبار', enH: 'A new slide', arCta: 'اختار عربيتك', enCta: 'Choose your car'
}]);
r = await editor('/api/admin/slides/draft', { method: 'POST', headers: J(), body: JSON.stringify({ slides: withNew }) });
check('editor saves a draft', r.status === 200 && (await r.clone().json()).ok, r.status);
r = await owner('/api/admin/slides');
got = await r.json();
check('the draft comes back', got.hasDraft === true && got.differs === true && got.slides.length === 5, got.slides.length);
check('the shipped set is untouched by a draft', got.shipped.length === 4);
r = await editor('/api/admin/slides/draft', { method: 'POST', headers: J(), body: JSON.stringify({ slides: bad[3][1] }) });
check('an invalid draft is refused', r.status === 400, r.status);

/* ---------- 5. النشر ---------- */
/* الشرائح المنشورة بقت بتشاور على صورة اترفعت من اللوحة (admin-*) وبتقعد في
   التخزين مش في الريبو لوحده. النشر بيرفض أي صورة admin- مش في التخزين،
   فبنحط صور الملف في التخزين المزيف زي ما هي موجودة في الإنتاج. */
for (const s of data.slides) {
  for (const p of [s.img, s.imgD]) {
    const base = String(p || '').split('/').pop();
    if (!/^admin-/.test(base)) continue;
    const f = path.join(ROOT, String(p));
    if (fs.existsSync(f)) store.set('img:' + base, new Uint8Array(fs.readFileSync(f)));
  }
}
store.set('img:admin-test.webp', new TextEncoder().encode('x'));
store.set('img:admin-test-d.webp', new TextEncoder().encode('y'));
lastTree = null;
r = await owner('/api/admin/slides/publish', { method: 'POST', headers: J(), body: JSON.stringify({ slides: withNew }) });
let pub = await r.json();
check('publish succeeds', r.status === 200 && pub.ok, pub);
const paths = (lastTree.tree || []).map((t) => t.path).sort();
/* الشرائح المنشورة بقت بتشاور على صور اترفعت من اللوحة، والنشر بيحطها في الكوميت
   مع الملفين. فالعدد المتوقع = slides.json + index.html + كل صورة admin- في الشرائح. */
const adminImgs = new Set();
for (const s of withNew) for (const q of [s.img, s.imgD]) { const b = String(q || '').split('/').pop(); if (/^admin-/.test(b)) adminImgs.add('assets/img/hero/' + b); }
check('publish commits the data, the page and every admin- image the slides use', !!lastTree && lastTree.tree.length === 2 + adminImgs.size && [...adminImgs].every((q) => paths.indexOf(q) !== -1), lastTree && lastTree.tree.map((t) => t.path));
check('the commit writes slides.json and index.html', paths.indexOf('assets/data/slides.json') !== -1 && paths.indexOf('index.html') !== -1, paths);
check('the new images go to assets/img/hero/', paths.indexOf('assets/img/hero/admin-test.webp') !== -1 && paths.indexOf('assets/img/hero/admin-test-d.webp') !== -1, paths);
check('the draft is cleared after publishing', !store.has('slides:draft'));

r = await owner('/api/admin/slides/publish', { method: 'POST', headers: J(), body: JSON.stringify({ slides: bad[6][1] }) });
check('publish refuses a bad link', r.status === 400, r.status);

/* ---------- 6. الرفع للهيرو ---------- */
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
r = await owner('/api/admin/upload?dest=hero', { method: 'POST', headers: Object.assign({ cookie }, { 'content-type': 'image/png', 'x-inshield': '1' }), body: png });
const up = await r.json();
check('upload to the hero folder', r.status === 200 && /^assets\/img\/hero\/admin-[a-z0-9-]+\.png$/.test(up.path || ''), up);

/* ---------- 7. التوليد ---------- */
check('rendering is stable', slidesMod.renderSlider(v.slides) === slidesMod.renderSlider(v.slides));
const six = slidesMod.renderSlider(withNew);
check('a fifth slide adds a fifth dot', (six.match(/class="hs-dot(?![s])/g) || []).length === 5);
check('the first slide is the only one marked on', (six.match(/hs-slide is-on/g) || []).length === 1);
check('only the first slide is eager', (six.match(/fetchpriority="high"/g) || []).length === 1);

/* اللف التلقائي: القرار المحفوظ إن السلايدر بيلف لوحده افتراضيًا (3 ثواني)،
   وإن الحاجة الوحيدة اللي توقفه هي طلب الزائر نفسه: إيده على السلايدر، أو
   نظام بيطلب حركة أقل. الاختبارات دي بتقفل الاتنين، وبتحرس إن مفيش وقف تالت
   يتزحلق من غير ما حد ياخد باله. */
const appJs = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
const sliderJs = appJs.slice(appJs.indexOf('function initSlider'), appJs.indexOf('/* ---------------- init ----------------'));
check('the hero slider does not stop when the mouse is over it', sliderJs.indexOf("'mouseenter'") === -1 && sliderJs.indexOf("'mouseleave'") === -1, 'mouse pause is back');
/* سلوك حقيقي مش نص: بنشغّل initSlider على DOM مستعار وبنعدّي الوقت بنفسنا،
   عشان الاختبار يقول «بيلف» أو «مش بيلف» مش «فيه سطر فيه كلمة». */
function runSlider(opts) {
  const handlers = {};
  const mk = (tag) => {
    const cl = new Set();
    return {
      classList: {
        toggle(c, on) { if (on) cl.add(c); else cl.delete(c); },
        add(c) { cl.add(c); },
        remove(...cs) { cs.forEach((c) => cl.delete(c)); },
        contains(c) { return cl.has(c); }
      },
      setAttribute() {}, getAttribute() { return null; },
      addEventListener(t, f) { (handlers[tag + ':' + t] = handlers[tag + ':' + t] || []).push(f); },
      _cl: cl
    };
  };
  const slides = [0, 1, 2, 3].map(() => mk('slide'));
  const dots = [0, 1, 2, 3].map(() => mk('dot'));
  const root = mk('root');
  root.querySelectorAll = (sel) => (sel === '.hs-slide' ? slides : sel === '.hs-dot' ? dots : []);
  const doc = {
    getElementById: () => root,
    addEventListener(t, f) { (handlers['doc:' + t] = handlers['doc:' + t] || []).push(f); },
    hidden: false
  };
  const win = { matchMedia: () => ({ matches: !!opts.reduced, addEventListener() {}, addListener() {} }) };
  const loc = { href: opts.still ? 'https://x.dev/?still=1' : 'https://x.dev/' };
  let timer = null;
  const setI = (fn, ms) => { timer = { fn, ms }; return 1; };
  const clrI = () => { timer = null; };
  const run = new Function('document', 'window', 'location', 'setInterval', 'clearInterval', sliderJs + '\nreturn initSlider();');
  run(doc, win, loc, setI, clrI);
  return {
    slides, dots, handlers,
    timer: () => timer,
    tick(n) { for (let i = 0; i < n; i++) if (timer) timer.fn(); },
    clickDot(k) { const h = handlers['dot:click']; if (h && h[k]) h[k]({}); },
    key(k) { const h = handlers['root:keydown']; if (h && h[0]) h[0]({ key: k }); },
    onSlide() { return slides.findIndex((s) => s._cl.has('is-on')); }
  };
}

const normal = runSlider({ reduced: false });
check('by default the slider runs on a 3s interval', !!normal.timer() && normal.timer().ms === 3000, normal.timer() && normal.timer().ms);
const before = normal.onSlide();
normal.tick(1);
check('by default each tick advances one slide', normal.onSlide() === (before + 1) % 4, { before, after: normal.onSlide() });
normal.tick(3);
check('by default it keeps rotating past the last slide', normal.onSlide() === before, normal.onSlide());

const calm = runSlider({ reduced: true });
check('under prefers-reduced-motion the slider does not auto-advance', calm.timer() === null, calm.timer());
calm.clickDot(2);
check('under prefers-reduced-motion the dots still change the slide', calm.onSlide() === 2, calm.onSlide());
calm.key('ArrowLeft');
check('under prefers-reduced-motion the keyboard still changes the slide', calm.onSlide() === 3, calm.onSlide());

const stilled = runSlider({ reduced: false, still: true });
check('the still=1 escape hatch keeps the timer off', stilled.timer() === null, stilled.timer());

/* الحارس الأصلي: مفيش مسار تالت يوقف المؤقت من غير ما الزائر يطلبه. */
const stopLines = sliderJs.split('\n').map((l) => l.trim()).filter((l) => /stop\(\)/.test(l) && !/^function stop/.test(l));
/* المسارات المسموحة: المؤقت بيقف لما الزائر يحط إيده (pointerdown)، ولما
   يغيّر التاب (visibilitychange)، ولما نظامه يطلب حركة أقل (reduce). أي وقف
   تاني — زي الماوس وهو فوق السلايدر — كان بيخلي السلايدر يبان واقف من غير سبب. */
const allowedStop = /(pointerdown|visibilitychange|if \(reduce\))/;
const okStop = stopLines.every((l) => l === 'stop();' || allowedStop.test(l));
check('no code path stops the timer outside the ones the visitor triggers', okStop && sliderJs.indexOf('mouseenter') === -1 && sliderJs.indexOf('mouseleave') === -1, stopLines);
check('the hero slider stops while a finger or pointer is on it', sliderJs.indexOf("'pointerdown'") !== -1 && sliderJs.indexOf("'pointerup'") !== -1);
check('the hero slider still stops while the tab is hidden', sliderJs.indexOf('visibilitychange') !== -1 && sliderJs.indexOf('document.hidden') !== -1);
check('the still=1 escape hatch is kept', sliderJs.indexOf('still=1') !== -1);
check('the dots and the keyboard are kept', sliderJs.indexOf("'ArrowLeft'") !== -1 && sliderJs.indexOf('hs-dot') !== -1);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
