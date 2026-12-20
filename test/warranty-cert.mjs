/* شهادة الضمان: رقم، ترقية السجلات القديمة، ورسم الـPDF الجديد.
   بيشتغل على KV وهمي وأصول من نفس الريبو - مفيش أي اتصال بكلاودفلير. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve('.');
const MIME = { '.ttf': 'font/ttf', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };

const reads = [];
const writes = [];
function makeKV() {
  const map = new Map();
  return {
    map,
    async get(key, type) {
      reads.push(key);
      if (type && typeof type === 'object') type = type.type;
      if (!map.has(key)) return null;
      const v = map.get(key);
      if (type === 'json') return JSON.parse(new TextDecoder().decode(v));
      if (type === 'arrayBuffer') return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength);
      return new TextDecoder().decode(v);
    },
    async put(key, val) {
      writes.push(key);
      if (typeof val === 'string') map.set(key, new TextEncoder().encode(val));
      else if (val instanceof ArrayBuffer) map.set(key, new Uint8Array(val));
      else map.set(key, new Uint8Array(val));
    },
    async delete(key) { writes.push('del:' + key); map.delete(key); }
  };
}
const ASSETS = {
  async fetch(req) {
    const url = new URL(req.url);
    const file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return new Response('nf', { status: 404 });
    return new Response(fs.readFileSync(file), { headers: { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' } });
  }
};

/* كلمة مرور الاختبار بنفس صيغة الريبو */
const PW = 'test-pass-123';
const salt = crypto.randomBytes(12);
const hash = crypto.pbkdf2Sync(PW, salt, 50000, 32, 'sha256');
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const HASH = 'pbkdf2$sha256$50000$' + b64u(salt) + '$' + b64u(hash);

const kv = makeKV();
/* سجلين قديمين: من غير رقم متخزن، زي اللي في التخزين النهارده */
const legacy = [
  { id: 'w' + 'a1b2c3', at: '2026-03-15T00:00:00.000Z', name: 'محمد أحمد', phone: '01212424490', plate: 'ط ص ل 4821', model: 'Geely EX2', year: '2025', vin: 'L6T7844Z0RV000000', kit: 'كيت الحماية الداخلية — الطقم الكامل', pieces: 'الشاشة، العدادات، الكونسول الوسطى', installer: 'أحمد — فرع مدينة نصر' },
  { id: 'w' + 'd4e5f6', at: '2025-11-02T00:00:00.000Z', name: 'سارة محمود', phone: '01098765432', plate: 'ر ن ب 9032', model: 'BYD Seal', year: '2024', vin: '', kit: '', pieces: 'الكابوت، السقف', installer: '' }
];
await kv.put('warranty:v1', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items: legacy }));

const env = { ASSETS, CATALOGUE_KV: kv, ADMIN_USER: 'admin', ADMIN_PASS_HASH: HASH, SESSION_SECRET: 'test-secret', GITHUB_TOKEN: 'fake', GITHUB_REPO: 'o/r' };
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
let cookie = '';
async function call(p, opts) {
  const r = await worker.fetch(new Request('https://inshield-catalogue.inshield-eg.workers.dev' + p, opts || {}), env);
  const sc = r.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  return r;
}
const J = { 'content-type': 'application/json', 'x-inshield': '1' };
const out = [];
const log = (k, v) => { out.push(k + ': ' + v); console.log(k + ': ' + v); };

let r = await call('/api/admin/login', { method: 'POST', headers: J, body: JSON.stringify({ u: 'admin', p: PW }) });
log('login', r.status);

const beforeKeys = [...kv.map.keys()].sort();
reads.length = 0; writes.length = 0;
r = await call('/api/admin/warranty', { headers: Object.assign({ cookie }, J) });
let j = await r.json();
log('admin list', r.status + ' count=' + j.count + ' numbered=' + JSON.stringify(j.numbered));
log('numbers', j.items.map((x) => x.num).join(', '));
log('kv ops on first admin read', 'reads=' + reads.length + ' [' + reads.join(',') + '] writes=' + writes.length + ' [' + writes.join(',') + ']');

const nums1 = j.items.map((x) => x.num);
reads.length = 0; writes.length = 0;
r = await call('/api/admin/warranty', { headers: Object.assign({ cookie }, J) });
j = await r.json();
log('second admin read numbers', j.items.map((x) => x.num).join(', ') + ' same=' + (JSON.stringify(j.items.map((x) => x.num)) === JSON.stringify(nums1)));
log('kv ops on second read', 'reads=' + reads.length + ' writes=' + writes.length);

/* البحث في اللوحة: العميل بيدوّر باللوحة أو التليفون أو الرقم */
const rec0 = j.items[0];
r = await call('/api/warranty/check', { method: 'POST', headers: J, body: JSON.stringify({ q: rec0.plate }) });
let ck = await r.json();
log('lookup by plate', ck.found + ' num=' + (ck.rec && ck.rec.num));
r = await call('/api/warranty/check', { method: 'POST', headers: J, body: JSON.stringify({ q: rec0.num }) });
let ck2 = await r.json();
log('lookup by certificate number', ck2.found + ' num=' + (ck2.rec && ck2.rec.num));

/* الشهادة نفسها */
const t = (ck2.cert || '').split('t=')[1];
r = await call('/api/cert.pdf?id=' + encodeURIComponent(rec0.id) + '&t=' + encodeURIComponent(t));
const pdf = new Uint8Array(await r.arrayBuffer());
fs.writeFileSync('/tmp/live-cert.pdf', pdf);
log('cert.pdf', r.status + ' type=' + r.headers.get('content-type') + ' bytes=' + pdf.length + ' name=' + r.headers.get('content-disposition'));

/* سجل جديد: لازم ياخد ٣٤١٣١٣ */
r = await call('/api/admin/warranty/save', { method: 'POST', headers: Object.assign({ cookie }, J), body: JSON.stringify({ item: { name: 'عميل جديد', phone: '01112223344', plate: 'س ع د 1234', model: 'Chery Tiggo 8', year: '2026', vin: 'LVVDB21B0RD000000', kit: 'كيت الحماية الداخلية — الطقم الكامل', pieces: 'الشاشة، العدادات', installer: 'فرع المعادي' } }) });
let sv = await r.json();
log('new record', sv.ok + ' num=' + (sv.item && sv.item.num));

/* تعديل السجل نفسه: الرقم مبيتغيّرش */
r = await call('/api/admin/warranty/save', { method: 'POST', headers: Object.assign({ cookie }, J), body: JSON.stringify({ id: sv.item.id, item: { name: 'عميل جديد', phone: '01112223344', plate: 'س ع د 9999', model: 'Chery Tiggo 8', year: '2026', vin: 'LVVDB21B0RD000000', kit: 'كيت الحماية الداخلية — الطقم الكامل', pieces: 'الشاشة', installer: 'فرع المعادي' } }) });
let ed = await r.json();
log('edit keeps number', ed.ok + ' before=' + sv.item.num + ' after=' + (ed.item && ed.item.num) + ' plate=' + (ed.item && ed.item.plate));

/* تاريخ التركيب: تعديل مش بيلمس التاريخ بيسيبه، وتعديل بيصححه بيغيّره - والرقم ثابت */
const at0 = sv.item.at;
r = await call('/api/admin/warranty/save', { method: 'POST', headers: Object.assign({ cookie }, J), body: JSON.stringify({ id: sv.item.id, item: { name: 'عميل جديد', phone: '01112223344', plate: 'س ع د 9999', model: 'Chery Tiggo 8' } }) });
let ed2 = await r.json();
const at2 = ed2.item && ed2.item.at;
log('edit without a date keeps the fitting date', String(at2 === at0) + ' was=' + at0 + ' now=' + at2 + ' num=' + (ed2.item && ed2.item.num));
r = await call('/api/admin/warranty/save', { method: 'POST', headers: Object.assign({ cookie }, J), body: JSON.stringify({ id: sv.item.id, at: '2026-01-20', item: { name: 'عميل جديد', phone: '01112223344', plate: 'س ع د 9999', model: 'Chery Tiggo 8' } }) });
let ed3 = await r.json();
log('edit with a corrected date moves it', (ed3.item && String(ed3.item.at).slice(0, 10)) + ' num=' + (ed3.item && ed3.item.num) + ' moved=' + ((ed3.item && ed3.item.at) !== at0));

const afterKeys = [...kv.map.keys()].sort();
log('kv keys added', afterKeys.filter((k) => beforeKeys.indexOf(k) < 0).join(', ') || 'none');
log('kv keys removed', beforeKeys.filter((k) => afterKeys.indexOf(k) < 0).join(', ') || 'none');

fs.writeFileSync('/tmp/cert-test-out.txt', out.join('\n') + '\n');
