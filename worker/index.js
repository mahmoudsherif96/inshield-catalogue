/* InShield catalogue — admin worker.
   Serves the static site from ./dist and adds, on top of it:
     - a signed-cookie admin session (no password ever lives in this file)
     - the admin panel at /admin
     - an overlay of panel-published models on catalogue.json, pages-manifest.json
       and the uploaded kit drawings under /assets/img/pages/admin-*
   Secrets used: ADMIN_USER, ADMIN_PASS_HASH, SESSION_SECRET.
   Storage: KV namespace bound as CATALOGUE_KV (keys: live:v1, draft:v1, img:<file>).
*/
import { loginPage, panelPage, LOGIN_JS, PANEL_JS, WARRANTY_JS, GARAGE_JS } from './ui.js';
import { buildPdfFromJpeg } from './certpdf.js';
import { certPdfData } from './certdata.js';
import { warrantyWindow, cairoToday } from './certdates.js';
import { piecesPhrase, homeBlocks, fillHome } from './ssr.js';
import { validateSlides, replaceSlider, KINDS as SLIDE_KINDS, MAX_SLIDES } from './slides.js';
import { validateFaq, replaceFaq, MAX_FAQ } from './faq.js';
import { shippedBrands, validateBrands, applyBrands, applyBrandMarks, validateMarks, isUploadedMark, MAX_BRAND_NAME } from './brands.js';
import { FONT_FAMILIES, FONT_WEIGHTS, FONT_LINES, FONT_SCALE_MIN, FONT_SCALE_MAX, FONT_DEFAULT, normalizeFonts, fontsFromDoc, fontsCss } from './fonts.js';
import { GUIDES, GUIDE_PATHS } from './guides.js';
import { commitFiles, ghHeaders } from './commit.js';
import { validateItems, MAX_ITEMS } from './gallery.js';
import { pathFor, brandPath, buildIndex, resolve as resolvePath, SECTIONS } from './routes.js';
import { buildSsr } from './ssr.js';
import { findModel, rowsForPicker, piecesOf, validatePieces, writePieces, photoEntry, readLedger, upsertLedger, removeFromLedger, PHOTO_LEDGER } from './cars.js';
import { validateAggregate, validateCards, buildFiles } from './reviews.js';
export { ViewCounter } from './views.js';

const COOKIE = 'inshield_admin';
/* الجلسة أسبوع. كانت ٣٠ يوم، وده أطول من اللازم للوحة فيها كل حاجة. */
const SESSION_SECONDS = 7 * 24 * 60 * 60;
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

/* ================= الصلاحيات والمستخدمين =================
   كل قسم في اللوحة له صلاحية، وكل مسار على السيرفر بيعلن الصلاحية اللي بيحتاجها
   في ROUTE_PERMS تحت. مسار مش معلن = مسار مش بيتنفذ.
   الصلاحيات بتتقرا من التخزين مع كل طلب، مش من الكوكي: الكوكي بيقول «مين»،
   والتخزين بيقول «ليه إيه». عشان كده سحب صلاحية من حد بيمشي من أول طلب بعده. */
export const PERMS = [
  { id: 'sections.edit', ar: 'الأقسام', desc: 'يضيف قسم جديد ويعدّل عنوانه ونصه وصوره وترتيبه، ويخفي قسم أو يظهره. القسم المخفي بيطلع من القائمة وصفحته بترجع 404.' },
  { id: 'banners.edit', ar: 'البانرات', desc: 'يضيف بانر، ويغيّر صورته ولينكه ومكانه ونطاقه، ويشغّله أو يوقفه.' },
  { id: 'banners.publish', ar: 'تشغيل وإيقاف كل البانرات', desc: 'المفتاح الواحد اللي بيطفي كل البانرات على الموقع مرة واحدة.', ownerOnly: true },
  { id: 'cars.add', ar: 'إضافة عربية أو ماركة', desc: 'يضيف عربية جديدة أو ماركة جديدة، وتفضل مسودة لحد ما حد ينشرها.' },
  { id: 'cars.edit', ar: 'تعديل بيانات عربية أو ماركة', desc: 'يغيّر اسم عربية موجودة أو ماركة موجودة، وعنوانها وسنينها وفئاتها.' },
  { id: 'cars.remove', ar: 'شيل عربية أو ماركة', desc: 'يشيل عربية أو ماركة من الموقع. الشيل بيفضل في المسودة الأول، والرجوع عنه دوسة واحدة.' },
  { id: 'cars.media', ar: 'صور ورسومات العربيات', desc: 'يغيّر رسمة الكيت وصورة الداخلية، ويحطها أو يشيلها.' },
  { id: 'cars.pieces', ar: 'قطع الكيت', desc: 'يعدّل قايمة القطع اللي بتظهر على صفحة العربية.' },
  { id: 'cars.publish', ar: 'نشر العربيات على الموقع', desc: 'ينشر اللي في المسودة على الموقع، ويشيل عربية منه.', ownerOnly: true },
  { id: 'theme.edit', ar: 'ألوان الموقع', desc: 'يغيّر ألوان الموقع ويحفظها في مسودة، من غير ما حد يشوفها.' },
  { id: 'theme.publish', ar: 'نشر الألوان', desc: 'ينشر الألوان على الموقع.', ownerOnly: true },
  { id: 'fonts.edit', ar: 'خطوط الموقع', desc: 'يغيّر خط الموقع وحجم النص ووزن العناوين، ويحفظها في مسودة.' },
  { id: 'fonts.publish', ar: 'نشر الخطوط', desc: 'ينشر الخطوط على الموقع.', ownerOnly: true },
  { id: 'faq.edit', ar: 'الأسئلة الشائعة', desc: 'يضيف سؤال ويعدّل جوابه ويرتّبهم ويشيلهم، ويحفظهم في مسودة.' },
  { id: 'faq.publish', ar: 'نشر الأسئلة الشائعة', desc: 'ينشر الأسئلة على الموقع.', ownerOnly: true },
  { id: 'brands.edit', ar: 'الماركات', desc: 'يعدّل اسم الماركة بالعربي واللاتيني، ويرتّبهم، ويغيّر العلامة، ويحفظ في مسودة.' },
  { id: 'brands.publish', ar: 'نشر الماركات', desc: 'ينشر تعديلات الماركات على الموقع.', ownerOnly: true },
  { id: 'slider.edit', ar: 'السلايدر', desc: 'يضيف شريحة ويعدّل صورتها ونصها ويرتّبها ويشيلها.' },
  { id: 'slider.publish', ar: 'نشر السلايدر', desc: 'ينشر السلايدر على الموقع.', ownerOnly: true },
  { id: 'gallery.edit', ar: 'سابقة الأعمال', desc: 'يضيف شغل جديد بصورته ولينكه، ويرتّبه، ويشيله.' },
  { id: 'gallery.publish', ar: 'نشر سابقة الأعمال', desc: 'ينشر سابقة الأعمال على الموقع.', ownerOnly: true },
  { id: 'reviews.edit', ar: 'التقييمات', desc: 'يعدّل كروت آراء العملاء، ورقم التقييم وعدده اللي من جوجل.' },
  { id: 'reviews.publish', ar: 'نشر التقييمات', desc: 'ينشر التقييمات على الموقع.', ownerOnly: true },
  { id: 'featured.edit', ar: 'الأكثر مبيعاً وقسم الكهربا', desc: 'يغيّر شريط الأكثر مبيعاً وترتيبه، وقايمة قسم الكهربا.' },
  { id: 'featured.publish', ar: 'نشر الأكثر مبيعاً', desc: 'ينشر الشريط وقسم الكهربا على الموقع.', ownerOnly: true },
  { id: 'views.read', ar: 'عدّاد فتح العربيات', desc: 'يشوف عدّاد فتح صفحات العربيات. قراءة بس.' },
  { id: 'home.edit', ar: 'أقسام الصفحة الرئيسية', desc: 'يعدّل نص قسم من أقسام الرئيسية ويحفظه مسودة.' },
  { id: 'home.publish', ar: 'نشر أقسام الرئيسية', desc: 'ينشر تعديل الأقسام على الموقع.', ownerOnly: true },
  { id: 'team.manage', ar: 'المستخدمين والصلاحيات', desc: 'يضيف حد ويحدد هو يشوف إيه، ويغيّر صلاحياته، ويشيله.' }
];
export const PERM_IDS = PERMS.map(function (p) { return p.id; });
const OWNER = '*';
/* النشر مقفول على صاحب الحساب. مش بيتوهب من اللوحة لأي حد، والسيرفر بيرفضه
   حتى لو الطلب جه من مكان تاني. لو اتقرر يوم إن حد ياخد نشر، ده سطر واحد هنا. */
export const OWNER_ONLY = PERMS.filter(function (p) { return p.ownerOnly; }).map(function (p) { return p.id; });

/* المسارات وصلاحياتها. null = مفتوح (الدخول بس)، [] = أي حد داخل،
   ['a','b'] = واحد منهم على الأقل. */
export const ROUTE_PERMS = {
  'POST login': null,
  /* الخروج مفتوح: بيمسح الكوكي وبس، ومحتاجه يشتغل حتى لو الجلسة بقت باطلة */
  'POST logout': null,
  'GET state': [],
  'POST password': [],
  'POST username': ['team.manage'],
  'GET models': ['cars.add', 'cars.edit', 'cars.media', 'cars.pieces'],
  'POST models': ['cars.add'],
  'POST upload': ['cars.add', 'cars.media', 'cars.pieces', 'slider.edit', 'gallery.edit', 'brands.edit'],
  'POST delete': ['cars.add', 'cars.remove'],
  'POST publish': ['cars.publish'],
  'POST unpublish': ['cars.publish'],
  'GET theme': ['theme.edit', 'theme.publish'],
  'POST theme': ['theme.edit'],
  'POST theme/reset': ['theme.edit'],
  'POST theme/discard': ['theme.edit'],
  'POST theme/publish': ['theme.publish'],
  'GET fonts': ['fonts.edit', 'fonts.publish'],
  'POST fonts': ['fonts.edit'],
  'POST fonts/reset': ['fonts.edit'],
  'POST fonts/discard': ['fonts.edit'],
  'POST fonts/publish': ['fonts.publish'],
  'GET views': ['views.read'],
  'POST taps/clear': ['views.read'],
  'GET day-rows': ['views.read'],
  'GET quota': ['views.read'],
  'GET analytics': ['views.read'],
  'GET slides': ['slider.edit', 'slider.publish'],
  'POST slides/draft': ['slider.edit'],
  'POST slides/reset': ['slider.edit'],
  'POST slides/discard': ['slider.edit'],
  'POST slides/publish': ['slider.publish'],
  'GET faq': ['faq.edit', 'faq.publish'],
  'POST faq/draft': ['faq.edit'],
  'POST faq/reset': ['faq.edit'],
  'POST faq/discard': ['faq.edit'],
  'POST faq/publish': ['faq.publish'],
  'GET brands': ['brands.edit', 'brands.publish'],
  'POST brands/draft': ['brands.edit'],
  'POST brands/reset': ['brands.edit'],
  'POST brands/discard': ['brands.edit'],
  'POST brands/publish': ['brands.publish'],
  'POST backup/run': ['brands.publish'],
  /* سجل الضمان: بيانات عملا - بتتخزن في التخزين بس، ومش بتتكتب في الريبو
     العام ولا في نسخة الاحتياط اللي على فرع عام. */
  'GET warranty': ['cars.edit'],
  'POST warranty/save': ['cars.edit'],
  'POST warranty/delete': ['cars.edit'],
  'GET warranty/export': ['cars.edit'],
  'GET warranty/cert': ['cars.edit'],
  'GET cert-data': ['cars.edit'],
  'POST cert-image': ['cars.edit'],
  'GET numbers': ['views.read'],
  'GET prices': ['cars.edit'],
  'POST prices/off': ['cars.edit'],
  'POST prices/save': ['cars.edit'],
  'GET index': [],
  'GET sections': ['sections.edit'],
  'POST sections/save': ['sections.edit'],
  'POST sections/delete': ['sections.edit'],
  'POST sections/order': ['sections.edit'],
  'GET banners': ['banners.edit', 'banners.publish'],
  'POST banners/save': ['banners.edit'],
  'POST banners/delete': ['banners.edit'],
  'POST banners/off': ['banners.publish'],
  'GET sheet': ['cars.pieces', 'cars.edit'],
  'POST sheet': ['cars.pieces', 'cars.edit'],
  'GET gallery': ['gallery.edit', 'gallery.publish'],
  'POST gallery/draft': ['gallery.edit'],
  'POST gallery/reset': ['gallery.edit'],
  'POST gallery/discard': ['gallery.edit'],
  'POST gallery/publish': ['gallery.publish'],
  'GET catalogue': ['cars.edit'],
  'POST catalogue/hide': ['cars.edit'],
  'GET cars/rows': ['cars.edit', 'cars.pieces', 'cars.media'],
  'GET cars/pieces': ['cars.pieces', 'cars.edit'],
  'POST cars/pieces/draft': ['cars.pieces'],
  'POST cars/pieces/publish': ['cars.publish'],
  'GET cars/photo': ['cars.media', 'cars.edit'],
  'POST cars/photo/draft': ['cars.media'],
  'POST cars/photo/publish': ['cars.publish'],
  'GET home': [],
  'POST home/publish': ['home.publish'],
  'GET home/health': [],
  'GET reviews': ['reviews.edit'],
  'POST reviews/draft': ['reviews.edit'],
  'POST reviews/reset': ['reviews.edit'],
  'POST reviews/discard': ['reviews.edit'],
  'POST reviews/publish': ['reviews.publish'],
  'GET featured': ['featured.edit'],
  'POST featured/draft': ['featured.edit'],
  'POST featured/reset': ['featured.edit'],
  'POST featured/discard': ['featured.edit'],
  'POST featured/publish': ['featured.publish'],
  'GET users': ['team.manage'],
  'POST users/add': ['team.manage'],
  'POST users/update': ['team.manage'],
  'POST users/password': ['team.manage'],
  'POST users/remove': ['team.manage']
};

/* المسارات اللي لازم تشتغل قبل ما الشخص يغيّر كلمة مروره المؤقتة. */
const MUST_CHANGE_OK = { 'POST password': 1, 'POST logout': 1, 'GET state': 1 };

const USERS_KEY = 'admin:users';

function normPerms(list) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach(function (p) {
    const v = String(p == null ? '' : p).trim();
    if (v === OWNER) { out.length = 0; out.push(OWNER); return; }
    if (PERM_IDS.indexOf(v) !== -1 && out.indexOf(v) === -1) out.push(v);
  });
  return out;
}

function hasPerm(user, need) {
  if (!user) return false;
  const perms = user.perms || [];
  if (perms.indexOf(OWNER) !== -1) return true;
  if (!need || !need.length) return true;
  for (let i = 0; i < need.length; i++) if (perms.indexOf(need[i]) !== -1) return true;
  return false;
}

/* اللي بيطلع للوحة: من غير الهاش أبداً. */
function publicUser(u) {
  return {
    id: u.id, user: u.user, perms: u.perms || [], owner: !!u.owner,
    mustChange: !!u.mustChange, createdAt: u.createdAt || null
  };
}

async function readUsersDoc(env) {
  if (!env.CATALOGUE_KV) return null;
  try {
    const raw = await env.CATALOGUE_KV.get(USERS_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && Array.isArray(d.users) && d.users.length) return d;
  } catch (e) {}
  return null;
}

/* الحساب القديم (اسم + هاش في KV) قبل ما يبقى فيه ملف مستخدمين. */
async function legacyOwner(env) {
  const hash = await effectiveHash(env);
  if (!hash) return null;
  return {
    id: 'u1', user: await effectiveUser(env), hash: hash,
    perms: [OWNER], epoch: await sessionEpoch(env), owner: true,
    mustChange: false, createdAt: null
  };
}

async function listUsers(env) {
  const doc = await readUsersDoc(env);
  if (doc) return doc.users;
  const owner = await legacyOwner(env);
  return owner ? [owner] : [];
}

async function writeUsersDoc(env, users) {
  if (!env.CATALOGUE_KV) throw new Error('no kv');
  await env.CATALOGUE_KV.put(USERS_KEY, JSON.stringify({ version: 1, updated: new Date().toISOString(), users: users }));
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

/* الجلسة بقت بتقول مين كمان، مش بس امتى تخلص: exp.uid.epoch.sig.
   الـepoch بقى لكل مستخدم لوحده، فتغيير صلاحيات حد بيعمل خروج له هو بس. */
async function sessionFrom(req, env) {
  if (!env.SESSION_SECRET) return null;
  const raw = cookieValue(req, COOKIE);
  const parts = raw.split('.');
  if (parts.length !== 4) return null;
  const exp = parseInt(parts[0], 10);
  const uid = parts[1];
  const ep = parseInt(parts[2], 10);
  if (!exp || exp < Math.floor(Date.now() / 1000)) return null;
  if (!/^u[a-z0-9]{1,20}$/.test(uid)) return null;
  if (!Number.isFinite(ep)) return null;
  const want = await sign(env.SESSION_SECRET, 'v3.' + exp + '.' + uid + '.' + ep);
  if (!eqBytes(enc.encode(want), enc.encode(parts[3]))) return null;
  const users = await listUsers(env);
  let user = null;
  for (let i = 0; i < users.length; i++) if (users[i].id === uid) user = users[i];
  if (!user) return null;
  if (ep !== Number(user.epoch || 0)) return null;
  return { exp: exp, uid: uid, ep: ep, user: user };
}

async function issueSession(env, res, user) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const ep = Number(user.epoch || 0);
  const token = exp + '.' + user.id + '.' + ep + '.' + (await sign(env.SESSION_SECRET, 'v3.' + exp + '.' + user.id + '.' + ep));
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
/* العدّاد في الذاكرة وحده مش كفاية: الـworker بيشتغل على أكتر من isolate،
   فمحاولات متتالية بتتوزع عليهم والعدّاد ما بيوصلش للحد. العدّاد المشترك في
   التخزين هو اللي بيتقفل فعلاً، والذاكرة بتفضل كأول خط سريع. */
async function sharedFailCount(env, key) {
  if (!env || !env.CATALOGUE_KV) return 0;
  try {
    const rec = await env.CATALOGUE_KV.get(key, 'json');
    if (!rec) return 0;
    if (Date.now() - Number(rec.at || 0) > FAIL_WINDOW_MS) return 0;
    return Number(rec.n || 0);
  } catch (e) { return 0; }
}
async function noteSharedFail(env, key) {
  if (!env || !env.CATALOGUE_KV) return;
  try {
    const now = Date.now();
    const rec = await env.CATALOGUE_KV.get(key, 'json');
    const n = (rec && now - Number(rec.at || 0) <= FAIL_WINDOW_MS) ? Number(rec.n || 0) + 1 : 1;
    await env.CATALOGUE_KV.put(key, JSON.stringify({ n: n, at: now }), { expirationTtl: Math.ceil(FAIL_WINDOW_MS / 1000) + 60 });
  } catch (e) {}
}
async function clearSharedFail(env, key) {
  if (!env || !env.CATALOGUE_KV) return;
  try { await env.CATALOGUE_KV.delete(key); } catch (e) {}
}

function noteFail(ip) {
  const now = Date.now();
  const rec = fails.get(ip);
  if (!rec || now - rec.at > FAIL_WINDOW_MS) fails.set(ip, { n: 1, at: now });
  else { rec.n += 1; rec.at = now; }
  if (fails.size > 500) fails.clear();
}

function validateKeys(list, what, max) {
  if (!Array.isArray(list)) return { ok: false, error: what + ': القايمة مش مقروءة' };
  if (list.length > max) return { ok: false, error: what + ': أقصى عدد ' + max };
  const out = [];
  const seen = {};
  for (const k of list) {
    const v = String(k || '').trim();
    if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(v)) return { ok: false, error: what + ': مفتاح غلط ' + v };
    if (seen[v]) return { ok: false, error: what + ': مكرر ' + v };
    seen[v] = 1;
    out.push(v);
  }
  return { ok: true, keys: out };
}

/* المفتاح في الأكثر مبيعاً وقسم الكهربا شكله brandId/modelId، وبيتبني من صفوف الكتالوج.
   لو مفتاح مش لاقي صفه في الكتالوج بنسميه بالعربي بدل السلَج وبنشاور على زرار «شيل».
   مش بنصلح المفتاح لوحدنا: الغلط في البيانات لازم يبان لصاحبه. */
function stripKeyLabel(rows, key) {
  const brandAr = {};
  rows.forEach((r) => { brandAr[r.brandId] = r.brandAr || r.brand || r.brandId; });
  const cut = String(key).indexOf('/');
  const brand = cut < 0 ? '' : String(key).slice(0, cut);
  const id = cut < 0 ? String(key) : String(key).slice(cut + 1);
  const years = (id.match(/(\d{4}(?:-\d{4})?)$/) || [])[1] || '';
  let namePart = id.replace(/(?:-\d{4})+$/, '');
  if (namePart.indexOf(brand + '-') === 0) namePart = namePart.slice(brand.length + 1);
  const words = namePart.split('-').filter(Boolean)
    .map((w) => (w.length <= 4 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  return [brandAr[brand] || brand, words].filter(Boolean).join(' ') + (years ? ' موديل ' + years : '');
}

async function readSlides(env, request) {
  const doc = await assetJson(env, request, '/assets/data/slides.json');
  const v = validateSlides(doc && doc.slides ? doc.slides : []);
  return v.ok ? v.slides : [];
}

/* الشرائح اللي الموقع بيخدمها فعلاً: اللي اتنشرت في التخزين، والملف اللي في
   الريبو fallback بس لو التخزين لسه فاضي. اللوحة لازم تقرا نفس الحاجة اللي
   الموقع بيقراها، وإلا بعد النشر بترجع لنسخة الديبلوي وتكتب فوق تعديله. */
async function readShippedSlides(env, request) {
  const pub = await readPublished(env);
  if (pub && Array.isArray(pub.slides) && pub.slides.length) {
    const v = validateSlides(pub.slides);
    if (v.ok) return v.slides;
  }
  return readSlides(env, request);
}

/* أسئلة الصفحة الرئيسية: الملف في الريبو هو الأصل، والمنشور من اللوحة بيكسب. */
const FAQ_FILE = '/assets/data/faq.json';

async function readShippedFaq(env, request) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(FAQ_FILE, request.url).toString(), { headers: { accept: 'application/json' } }));
    if (res.ok) {
      const doc = await res.json();
      const v = validateFaq(doc && Array.isArray(doc.items) ? doc.items : []);
      if (v.ok) return v.items;
    }
  } catch (e) {}
  return [];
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

/* قراءة ملف من الريبو نفسه (مش من النسخة المنشورة)، عشان التعديل يتكتب فوق
   اللي في الريبو مش فوق نسخة ممكن تكون قديمة. */
/* الريبو عام، فالقراءة مش محتاجة توكن أصلاً. التوكن بيتحط في الطلب لو موجود،
   ولو رجع 401 أو 403 (توكن بايظ أو منتهي أو مش من غير صلاحية) بنقرا الملف من
   غير توكن بدل ما اللوحة تقول «مش عارف اقرا الكتالوج». الكتابة لسه محتاجة
   توكن شغال؛ ده بيفصل القراءة عن الكتابة عشان عطل في التوكن ما يوقفش الاتنين. */
async function readRepoFile(env, file) {
  const repo = env.GITHUB_REPO || 'mahmoudsherif96/inshield-catalogue';
  let r = null;
  if (env.GITHUB_TOKEN) {
    try { r = await fetch('https://api.github.com/repos/' + repo + '/contents/' + file + '?ref=main', { headers: ghHeaders(env) }); }
    catch (e) { r = null; }
  }
  if (!r || r.status === 401 || r.status === 403) {
    const pub = await fetch('https://raw.githubusercontent.com/' + repo + '/main/' + file, { headers: { 'user-agent': 'inshield-admin-panel' } });
    if (!pub.ok) return null;
    return await pub.text();
  }
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('github contents ' + r.status);
  const j = await r.json();
  if (!j || typeof j.content !== 'string') return null;
  return atob(j.content.replace(/\n/g, ''));
}

/* ---- ألوان الموقع ----------------------------------------------------------
   كل لون في التصميم بقى له token في assets/css/styles.css، وكل token بيقرا من
   assets/data/theme.json. الملف ده بيتشحن بقيم النهاردة بالظبط، فالصفحة بعد ما
   التغيير ده ينزل هي هي قبل ما أي حد يلمس أي لون.

   في CSS كل استعمال مكتوب var(--token, <القيمة الأصلية>) — يعني لو /theme.css
   ما وصلش لأي سبب، الموقع بيرجع للقيم الأصلية بدل ما يقع.

   اللوحة بتعدّل tokens، بتحفظهم في مسودة KV، وبتنشرهم كوميت واحد على
   assets/data/theme.json. مفاتيح KV: theme:draft, theme:live, repo:theme. */
const THEME_FILE = '/assets/data/theme.json';
const THEME_GROUPS = [
  { id: 'core', label: 'الألوان الأساسية', rows: true, tokens: [
    { token: '--bg', label: 'خلفية الصفحة', hidden: true },
    { token: '--bg-2', label: 'خلفية ثانوية (الأقسام الفاتحة)' },
    { token: '--panel', label: 'خلفية الكروت' },
    { token: '--panel-2', label: 'خلفية الكروت الثانوية', hidden: true },
    { token: '--line', label: 'الخطوط الفاصلة' },
    { token: '--line-2', label: 'الخطوط الفاصلة الواضحة' },
    { token: '--accent', label: 'الأخضر الأساسي (الاختيار والأزرار)' },
    { token: '--accent-hi', label: 'الأخضر الفاتح', hidden: true },
    { token: '--green-deep', label: 'الأخضر الغامق (اللينكات والتفاصيل)' },
    { token: '--silver', label: 'الفضي' },
    { token: '--text', label: 'لون الكلام' },
    { token: '--muted', label: 'الكلام الثانوي' }
  ] },
  { id: 'text', label: 'ألوان الكلام', rows: false, tokens: [
    { token: '--sf-dark-18', label: 'كلام غامق' },
    { token: '--sf-dark-19', label: 'كلام غامق 2' },
    { token: '--sf-dark-22', label: 'كلام غامق 3' },
    { token: '--sf-dark-29', label: 'كلام غامق 4' },
    { token: '--sf-dark-30', label: 'كلام غامق 5' },
    { token: '--sf-dark-31', label: 'كلام غامق 6' },
    { token: '--sf-dark-32', label: 'كلام غامق 7' },
    { token: '--sf-dark-33', label: 'كلام غامق 8' },
    { token: '--sf-dark-34', label: 'كلام غامق 9' },
    { token: '--sf-dark-35', label: 'كلام غامق 10' },
    { token: '--sf-dark-36', label: 'كلام غامق 11' },
    { token: '--sf-dark-37', label: 'كلام غامق 12' },
    { token: '--sf-dark-38', label: 'كلام غامق 13' },
    { token: '--sf-dark-39', label: 'كلام غامق 14' },
    { token: '--sf-dark-40', label: 'كلام غامق 15' },
    { token: '--sf-dark-41', label: 'كلام غامق 16' },
    { token: '--sf-dark-42', label: 'كلام غامق 17' },
    { token: '--sf-dark-43', label: 'كلام غامق 18' },
    { token: '--sf-dark-44', label: 'كلام غامق 19' },
    { token: '--sf-dark-45', label: 'كلام غامق 20' },
    { token: '--sf-green-02', label: 'كلام فاتح' },
    { token: '--sf-green-09', label: 'كلام غامق 21' },
    { token: '--sf-light-03', label: 'كلام فاتح 2' },
    { token: '--sf-light-14', label: 'كلام متوسط' },
    { token: '--sf-light-15', label: 'كلام فاتح 3' },
    { token: '--sf-light-16', label: 'كلام فاتح 4' },
    { token: '--sf-other-02', label: 'كلام متوسط 2' },
    { token: '--sf-other-05', label: 'كلام غامق 22' },
    { token: '--sf-other-06', label: 'كلام غامق 23' },
    { token: '--sf-other-07', label: 'كلام غامق 24' },
    { token: '--sf-other-08', label: 'كلام غامق 25' },
    { token: '--sf-other-09', label: 'كلام متوسط 3' },
    { token: '--sf-other-10', label: 'كلام متوسط 4' },
    { token: '--sf-other-11', label: 'كلام متوسط 5' },
    { token: '--sf-other-12', label: 'كلام غامق 26' },
    { token: '--sf-other-13', label: 'كلام غامق 27' },
    { token: '--sf-rgb-dark-13', label: 'كلام غامق 28' },
    { token: '--sf-rgb-light-01', label: 'كلام فاتح 5' }
  ] },
  { id: 'border', label: 'ألوان الحدود', rows: false, tokens: [
    { token: '--sf-green-10', label: 'حدود متوسط' },
    { token: '--sf-light-13', label: 'حدود متوسط 2' },
    { token: '--sf-light-17', label: 'حدود فاتح' },
    { token: '--sf-rgb-dark-01', label: 'حدود غامق' },
    { token: '--sf-rgb-dark-04', label: 'حدود غامق 2' },
    { token: '--sf-rgb-dark-11', label: 'حدود غامق 3' },
    { token: '--sf-rgb-dark-17', label: 'حدود غامق 4' },
    { token: '--sf-rgb-green-01', label: 'حدود متوسط 3' },
    { token: '--sf-rgb-green-02', label: 'حدود متوسط 4' },
    { token: '--sf-rgb-green-04', label: 'حدود متوسط 5' },
    { token: '--sf-rgb-other-01', label: 'حدود متوسط 6' },
    { token: '--sf-rgb-other-03', label: 'حدود متوسط 7' }
  ] },
  { id: 'shadow', label: 'الظلال', rows: false, tokens: [
    { token: '--sf-rgb-dark-06', label: 'ظل' },
    { token: '--sf-rgb-dark-12', label: 'ظل 2' },
    { token: '--sf-rgb-dark-14', label: 'ظل 3' },
    { token: '--sf-rgb-dark-15', label: 'ظل 4' },
    { token: '--sf-rgb-dark-16', label: 'ظل 5' },
    { token: '--sf-rgb-green-05', label: 'ظل 6' },
    { token: '--sf-rgb-other-02', label: 'ظل' },
    { token: '--sf-rgb-other-05', label: 'ظل' },
    { token: '--sf-rgb-other-06', label: 'ظل 2' }
  ] },
  { id: 'light', label: 'خلفيات فاتحة', rows: false, tokens: [
    { token: '--pick-panel', label: 'خانة الماركة: خلفية القايمة' },
    { token: '--pick-card', label: 'خانة الماركة: خلفية الكارت' },
    { token: '--pick-rail', label: 'خانة الماركة: عمود الحروف' },
    '--sf-light-01',
    '--sf-light-02',
    '--sf-light-04',
    '--sf-light-05',
    '--sf-light-06',
    '--sf-light-07',
    '--sf-light-08',
    '--sf-light-09',
    '--sf-light-10',
    '--sf-light-11',
    '--sf-light-12',
    '--sf-rgb-light-02'
  ] },
  { id: 'plates', label: 'بلاطات الماركات', rows: false, tokens: [
    { token: '--plate-light', label: 'بلاطة فاتحة (ورا ماركة غامقة)' },
    { token: '--plate-dark', label: 'بلاطة غامقة (ورا ماركة فاتحة)' }
  ] },
  { id: 'dark', label: 'خلفيات غامقة', rows: false, tokens: [
    '--sf-dark-01',
    '--sf-dark-02',
    '--sf-dark-03',
    '--sf-dark-04',
    '--sf-dark-05',
    '--sf-dark-06',
    '--sf-dark-07',
    '--sf-dark-08',
    '--sf-dark-09',
    '--sf-dark-10',
    '--sf-dark-11',
    '--sf-dark-12',
    '--sf-dark-13',
    '--sf-dark-14',
    '--sf-dark-15',
    '--sf-dark-16',
    '--sf-dark-17',
    '--sf-dark-20',
    '--sf-dark-21',
    '--sf-dark-23',
    '--sf-dark-24',
    '--sf-dark-25',
    '--sf-dark-26',
    '--sf-dark-27',
    '--sf-dark-28',
    '--sf-rgb-dark-02',
    '--sf-rgb-dark-03',
    '--sf-rgb-dark-05',
    '--sf-rgb-dark-07',
    '--sf-rgb-dark-08',
    '--sf-rgb-dark-09',
    '--sf-rgb-dark-10'
  ] },
  { id: 'green', label: 'درجات الأخضر', rows: false, tokens: [
    '--sf-green-01',
    '--sf-green-03',
    '--sf-green-04',
    '--sf-green-05',
    '--sf-green-06',
    '--sf-green-07',
    '--sf-green-08',
    '--sf-rgb-green-03'
  ] },
  { id: 'other', label: 'ألوان تانية', rows: false, tokens: [
    '--sf-other-01',
    '--sf-other-03',
    '--sf-other-04',
    '--sf-rgb-other-04'
  ] }
];
const THEME_ALIASES = { '--paper': '--bg', '--hair': '--line', '--green': '--accent', '--green-soft': '--green-deep', '--ink': '--text', '--ink-2': '--muted' };
/* أزواج الكلام/الخلفية اللي بتظهر فعلاً على الصفحة، بالترتيب حسب عدد العناصر
   اللي بيستخدموها (اتقاس من الـDOM على الصفحة الرئيسية وصفحة كيت). اللوحة
   بتحسب النسبة بينهم من القيم الحالية، عشان يشوفها قبل ما ينشر. */
const TEXT_PAIRS = [
  { fg: '--text', bg: '--panel', label: 'الكلام الأساسي على الكروت' },
  { fg: '--muted', bg: '--panel', label: 'الكلام الثانوي على الكروت' },
  { fg: '--green-deep', bg: '--panel', label: 'اللينكات الخضراء على الكروت' },
  { fg: '--sf-dark-18', bg: '--panel', label: 'الأخضر الغامق الصغير على الكروت' },
  { fg: '--panel', bg: '--sf-dark-20', label: 'الكلام الأبيض على الأقسام الغامقة' },
  { fg: '--sf-dark-30', bg: '--pick-card', label: 'خانة الماركة: الكلام على الكارت' },
  { fg: '--sf-dark-30', bg: '--pick-panel', label: 'خانة الماركة: الكلام على الخلفية' },
  { fg: '--sf-dark-30', bg: '--pick-rail', label: 'خانة الماركة: حروف العمود' }
];

const tokName = (t) => (typeof t === 'string' ? t : t.token);
const THEME_TOKENS = THEME_GROUPS.reduce((a, g) => a.concat(g.tokens.map(tokName)), []);
const THEME_LABELS = {};
THEME_GROUPS.forEach((g) => { g.tokens.forEach((t) => { if (typeof t !== 'string' && t.label) THEME_LABELS[t.token] = t.label; }); });
const THEME_HEX = /^#[0-9a-f]{6}$/;

/* الألوان اللي الموقع اتبنى بيها. زر «رجّع الألوان الأصلية» بيرجّع دي بالظبط،
   حتى بعد ما تكون نشرت ألوان تانية. */
const THEME_ORIGINAL = {
  '--accent': '#2fb45a',
  '--accent-hi': '#74e39a',
  '--bg': '#fafaf8',
  '--bg-2': '#f6f9f7',
  '--green-deep': '#0b7a37',
  '--line': '#e6e4df',
  '--line-2': '#d8d5ce',
  '--muted': '#6b6f6a',
  '--panel': '#ffffff',
  '--panel-2': '#f2f6f4',
  '--silver': '#cfd9d4',
  '--text': '#0b0f0c',
  '--sf-light-01': '#f7f9f8',
  '--sf-light-02': '#f7fbf4',
  '--sf-light-03': '#eef3f0',
  '--sf-light-04': '#f7f9f7',
  '--sf-light-05': '#eef2f0',
  '--sf-light-06': '#f2f2ee',
  '--sf-light-07': '#f4f7f5',
  '--sf-light-08': '#f4f8f5',
  '--sf-light-09': '#f5f5f2',
  '--sf-light-10': '#f5f8f6',
  '--sf-light-11': '#f7f9f5',
  '--sf-light-12': '#f8fbf9',
  '--sf-light-13': '#b0c0b8',
  '--sf-light-14': '#b9c6bf',
  '--sf-light-15': '#d6e2da',
  '--sf-light-16': '#d8e6de',
  '--sf-light-17': '#e6efe0',
  '--sf-rgb-light-01': '#ffffff',
  '--sf-rgb-light-02': '#fafaf8',
  '--sf-dark-01': '#0b110e',
  '--sf-dark-02': '#000000',
  '--sf-dark-03': '#050706',
  '--sf-dark-04': '#0b1a12',
  '--sf-dark-05': '#2c3036',
  '--sf-dark-06': '#14432b',
  '--sf-dark-07': '#020202',
  '--sf-dark-08': '#050a07',
  '--sf-dark-09': '#060a08',
  '--sf-dark-10': '#111a15',
  '--sf-dark-11': '#040b07',
  '--sf-dark-12': '#050806',
  '--sf-dark-13': '#071009',
  '--sf-dark-14': '#080f0b',
  '--sf-dark-15': '#0a1710',
  '--sf-dark-16': '#0a2114',
  '--sf-dark-17': '#0a2a1f',
  '--sf-dark-18': '#0a6b31',
  '--sf-dark-19': '#0b0d0c',
  '--sf-dark-20': '#0b0f0c',
  '--sf-dark-21': '#0b1d13',
  '--sf-dark-22': '#0d1512',
  '--sf-dark-23': '#0d3a2a',
  '--sf-dark-24': '#0e8f42',
  '--sf-dark-25': '#101a14',
  '--sf-dark-26': '#101a15',
  '--sf-dark-27': '#123f28',
  '--sf-dark-28': '#14231b',
  '--sf-dark-29': '#04150a',
  '--sf-dark-30': '#0b6b31',
  '--sf-dark-31': '#8a6a1f',
  '--sf-dark-32': '#3d4b45',
  '--sf-dark-33': '#0f3d2a',
  '--sf-dark-34': '#33413a',
  '--sf-dark-35': '#1f2f1f',
  '--sf-dark-36': '#7a5f1c',
  '--sf-dark-37': '#04140b',
  '--sf-dark-38': '#08220f',
  '--sf-dark-39': '#6b5214',
  '--sf-dark-40': '#06210f',
  '--sf-dark-41': '#1f6b3d',
  '--sf-dark-42': '#22302a',
  '--sf-dark-43': '#26322c',
  '--sf-dark-44': '#2f6b23',
  '--sf-dark-45': '#4a5a53',
  '--sf-rgb-dark-01': '#0d1512',
  '--sf-rgb-dark-02': '#050706',
  '--sf-rgb-dark-03': '#060a08',
  '--sf-rgb-dark-04': '#000000',
  '--sf-rgb-dark-05': '#020805',
  '--sf-rgb-dark-06': '#0b0f0c',
  '--sf-rgb-dark-07': '#060e0a',
  '--sf-rgb-dark-08': '#0b1a12',
  '--sf-rgb-dark-09': '#040b07',
  '--sf-rgb-dark-10': '#080c0a',
  '--sf-rgb-dark-11': '#0b7a37',
  '--sf-rgb-dark-12': '#04140c',
  '--sf-rgb-dark-13': '#04150a',
  '--sf-rgb-dark-14': '#08120c',
  '--sf-rgb-dark-15': '#091811',
  '--sf-rgb-dark-16': '#0a2814',
  '--sf-rgb-dark-17': '#8a6a1f',
  '--sf-green-01': '#12a24c',
  '--sf-green-02': '#3ee878',
  '--sf-green-03': '#22c25a',
  '--sf-green-04': '#24c25a',
  '--sf-green-05': '#25d366',
  '--sf-green-06': '#1faf55',
  '--sf-green-07': '#31d465',
  '--sf-green-08': '#45e37a',
  '--sf-green-09': '#448335',
  '--sf-green-10': '#95cb73',
  '--pick-panel': '#ffffff',
  '--pick-card': '#fbfcfa',
  '--pick-rail': '#f3f6f1',
  '--plate-light': '#ffffff',
  '--plate-dark': '#1b2320',
  '--sf-rgb-green-01': '#31d465',
  '--sf-rgb-green-02': '#25d366',
  '--sf-rgb-green-03': '#3ad77e',
  '--sf-rgb-green-04': '#95cb73',
  '--sf-rgb-green-05': '#448335',
  '--sf-other-01': '#1877f2',
  '--sf-other-02': '#7b8b84',
  '--sf-other-03': '#b7e600',
  '--sf-other-04': '#b8862a',
  '--sf-other-05': '#55635c',
  '--sf-other-06': '#6a7872',
  '--sf-other-07': '#55645d',
  '--sf-other-08': '#1558b0',
  '--sf-other-09': '#6a7a72',
  '--sf-other-10': '#7b8a83',
  '--sf-other-11': '#7d8d85',
  '--sf-other-12': '#8a2b2b',
  '--sf-other-13': '#b3261e',
  '--sf-rgb-other-01': '#1877f2',
  '--sf-rgb-other-02': '#b7e600',
  '--sf-rgb-other-03': '#c99e2d',
  '--sf-rgb-other-04': '#e6c060',
  '--sf-rgb-other-05': '#b8862a',
  '--sf-rgb-other-06': '#7b8b84'
};

/* مستند كامل ولا حاجة: أي token ناقص أو قيمة مش hex سليمة بيرجّع null، عشان ما
   ينفعش نص نشر لموقع بقيمة ناقصة. */
function themeFromDoc(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const src = doc.tokens && typeof doc.tokens === 'object' ? doc.tokens : (doc.theme && typeof doc.theme === 'object' ? doc.theme : doc);
  const out = {};
  for (const t of THEME_TOKENS) {
    const v = typeof src[t] === 'string' ? src[t].trim().toLowerCase() : '';
    if (!THEME_HEX.test(v)) return null;
    out[t] = v;
  }
  return out;
}

function themeRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255);
}

function themeCss(theme) {
  if (!theme) return '';
  const parts = [];
  for (const t of THEME_TOKENS) {
    const v = theme[t];
    if (!THEME_HEX.test(String(v || ''))) continue;
    parts.push(t + ':' + (t.indexOf('-rgb') > -1 ? themeRgb(v) : v));
  }
  for (const [alias, master] of Object.entries(THEME_ALIASES)) {
    const v = theme[master];
    if (THEME_HEX.test(String(v || ''))) parts.push(alias + ':' + v);
  }
  if (THEME_HEX.test(String(theme['--accent'] || ''))) parts.push('--accent-rgb:' + themeRgb(theme['--accent']));
  return '/* ألوان الموقع — من assets/data/theme.json، بتتعدل من /admin */\n:root{' + parts.join(';') + '}\n';
}

/* قراءة KV ما تكسرش اللوحة: قيمة تالفة بترجع null بدل ما ترمي استثناء. */
/* مدة كاش القراءة من التخزين عند الحافة. أقل قيمة يقبلها Cloudflare هي ٣٠
   ثانية، وهي نفس مدة تأخر النشر اللي بنتعامل بيها أصلاً، فمفيش حاجة بنخسرها.
   من غيرها كل قراءة بتتحسب في حد القراءات اليومي، والصفحة الواحدة كانت بتقرا
   نفس المفتاح ٨ مرات. */
const KV_TTL = 30;

/* كاش في ذاكرة الـisolate: نفس المفتاح بيتقرا من التخزين مرة كل KV_MEM_TTL،
   مش مع كل طلب. ليه: كل نداء على KV بيتحسب عملية في الحد اليومي، وكاش
   كلاودفلير (cacheTtl) بيمنع القراية الباردة بس — النداء نفسه لسه بيحصل
   وبيتحسب. النداء اللي ما بيحصلش خالص هو اللي عمره ما بيتحسب. الصفحة الواحدة
   بتعمل ١١ طلب، وكل واحد فيهم كان بيقرا نفس المستندات من الأول.
   المفتاح المفقود بيتكاش برضه: القراية الفاضية عملية زيهم. */
const KV_MEM_TTL = 30000;
const KV_MEM = new Map();

function kvMemGet(key) {
  const hit = KV_MEM.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > KV_MEM_TTL) { KV_MEM.delete(key); return undefined; }
  return hit;
}
function kvMemSet(key, v) { KV_MEM.set(key, { at: Date.now(), v: v }); return v; }
/* أي كتابة أو مسح بيفضّي المفتاح فوراً. صاحب الموقع بيعدّل في اللوحة، والطلب
   اللي بعده غالباً بيروح لنفس الـisolate، فلازم يشوف تعديله من غير ما يستنى
   الكاش. الـisolate التاني بيستنى KV_MEM_TTL كحد أقصى — نفس تأخير cacheTtl
   اللي الموقع شغّال بيه أصلاً. */
function kvMemBust(key) {
  try { if (key === undefined) KV_MEM.clear(); else KV_MEM.delete(String(key)); } catch (e) {}
}

/* للتستات: مخزن KV الوهمي فيها بيكتب على الماب بتاعه على طول، فمش بيعدّي على
   الـwrapper اللي بيفضّي الكاش. التست بينده الدالة دي بعد الكتابة المباشرة. */
export function resetKvMemo() { KV_MEM.clear(); }

async function kvJson(env, key, ttl) {
  const hit = kvMemGet(key);
  if (hit) return hit.v;
  try {
    if (!env.CATALOGUE_KV) return null;
    return kvMemSet(key, await env.CATALOGUE_KV.get(key, ttl ? { type: 'json', cacheTtl: ttl } : 'json'));
  } catch (e) { return null; }
}


/* القيم اللي في الريبو. دي الأصل، ولو الملف مش موجود الموقع بيرجع لقيم الـCSS. */
async function readShippedTheme(env, request) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(THEME_FILE, request.url).toString(), { headers: { accept: 'application/json' } }));
    if (res.ok) {
      const t = themeFromDoc(await res.json());
      if (t) return t;
    }
  } catch (e) {}
  return themeFromDoc(await kvJson(env, 'repo:theme'));
}

/* اللي الموقع بيشتغل بيه دلوقتي: المنشور من اللوحة لو لسه الديبلوي ما لحقوش،
   وإلا اللي في الريبو. */
async function effectiveTheme(env, request) {
  const live = themeFromDoc(await kvJson(env, 'theme:live', KV_TTL));
  if (live) return { theme: live, source: 'published' };
  const shipped = await readShippedTheme(env, request);
  if (shipped) return { theme: shipped, source: 'repo' };
  return { theme: null, source: 'none' };
}

/* ---------- خطوط الموقع ----------
   نفس مسار الألوان: الملف في الريبو هو الأصل، وKV بيشيل المسودة والمنشور.
   /fonts.css بيتولد من المنشور، ولو مفيش منشور بيرجع للملف، ولو الملف ناقص
   بيرجع لقيم fonts.js الافتراضية — يعني الصفحة عمرها ما تطلع بلا خط. */
const FONTS_FILE = '/assets/data/fonts.json';

async function readShippedFonts(env, request) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(FONTS_FILE, request.url).toString(), { headers: { accept: 'application/json' } }));
    if (res.ok) {
      const f = fontsFromDoc(await res.json());
      if (f) return f;
    }
  } catch (e) {}
  const cached = fontsFromDoc(await kvJson(env, 'repo:fonts'));
  return cached || Object.assign({}, FONT_DEFAULT);
}

async function effectiveFonts(env, request) {
  const live = fontsFromDoc(await kvJson(env, 'fonts:live', KV_TTL));
  if (live) return { fonts: live, source: 'published' };
  return { fonts: await readShippedFonts(env, request), source: 'repo' };
}

/* الملف موجود فعلاً على الموقع؟ بيستخدم في النشر: صورة اتنشرت قبل كده
   بقت جزء من الريبو، فمش لازم تكون لسه في التخزين عشان تنشر تاني. */
async function assetExists(env, request, path) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(path, request.url).toString(), { headers: { accept: '*/*' } }));
    return !!res && res.status === 200;
  } catch (e) { return false; }
}

async function fontStyles(env, request) {
  const { fonts } = await effectiveFonts(env, request);
  return new Response(fontsCss(fonts), {
    headers: {
      'content-type': 'text/css; charset=utf-8',
      'cache-control': 'public, max-age=60',
      'x-content-type-options': 'nosniff'
    }
  });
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
async function pendingRows(env, memo) {
  try {
    const pub = await readPublished(env, memo);
    const live = await readLive(env);
    const out = [];
    const seen = {};
    for (const r of (pub.models || []).concat(live.models || [])) {
      if (!r || !r.handle || seen[r.handle]) continue;
      seen[r.handle] = 1;
      out.push(r);
    }
    return out;
  } catch (e) { return []; }
}

async function readLive(env) {
  if (!env.CATALOGUE_KV) return { models: [], publishedAt: null };
  const live = await kvJson(env, 'live:v1', KV_TTL);
  return live && Array.isArray(live.models) ? live : { models: [], publishedAt: null };
}

/* ---- النسخة المنشورة من اللوحة، في التخزين مش في الريبو ------------------
   الديبلوي بيمسح live:v1 بس، فالمفتاح ده بيفضل. جواه فروق اللوحة وحدها:
   صفوف عربيات ضافتها اللوحة، وقوايم قطع عدّلتها، ومفاتيح الأكثر مبيعاً.
   مفيش فيه أي حاجة من الكتالوج الأصلي، عشان ما يبقاش نسخة تانية من الحقيقة.
   القراءة العامة بتدمجه فوق الكتالوج وقت الطلب. */
const PUBLISHED_KEY = 'published:v1';

/* الصفحة الواحدة بتقرا نفس المستند من أربع حتت مختلفة (applyPublished،
   conflictSet، mergedPages، mergedPublished). الـmemo مربوط بالطلب نفسه،
   فالقراية بتحصل مرة واحدة في الطلب وما بيفضلش أي نسخة قديمة بعده. */
async function readPublished(env, memo) {
  if (!env.CATALOGUE_KV) return {};
  if (memo && memo.pub) return memo.pub;
  const doc = await kvJson(env, PUBLISHED_KEY, KV_TTL);
  const out = doc && typeof doc === 'object' ? doc : {};
  if (memo) memo.pub = out;
  return out;
}

/* المنطقة دي من ناحية اللي الموقع بيخدمه فعلاً: اللي اللوحة نشرته لو موجود،
   وإلا الملف اللي في الريبو. قبل كده اللوحة كانت بتقرا الملف بس، فبعد النشر
   كانت بترجع تعرض القيمة القديمة وتقول «مفيش تعديلات»، والمنشور مايتشالش. */
async function publishedArea(env, key) {
  const pub = await readPublished(env);
  const v = pub ? pub[key] : null;
  return v === undefined ? null : v;
}

/* بصمة قيمة أساس: بنخزّن البصمة مش القيمة، عشان نعرف بعد كده هل الريبو اتغيّر
   تحت التعديل ولا لأ. مقارنة البصمة أرخص وأدق من مقارنة كائنات كبيرة. */
function canonJson(v) { try { return JSON.stringify(v === undefined ? null : v); } catch (e) { return 'null'; } }
/* الشرائح والسابقة والتقييمات بتتحفظ مع طابع وقت بيتغيّر مع كل نشر، فمقارنة
   المستند كامل بتقول «مش متسجل» حتى لما المحتوى هو هو. المقارنة هنا على المحتوى
   بس: أسماء الطوابع بتتشال قبل المقارنة. */
const DOC_STAMPS = ['updated', 'updatedAt', 'publishedAt', 'readAt'];
function docContent(v) {
  /* الطوابع بتتشال من أي عمق، مش من الجذر بس: شريحة جوه السلايدر ليها
     updatedAt بتاعها، وبيفضل يخلي المستند يبان مختلف وهو هو. */
  const walk = (x) => {
    if (Array.isArray(x)) return x.map(walk);
    if (!x || typeof x !== 'object') return x;
    const out = {};
    for (const k of Object.keys(x)) {
      if (DOC_STAMPS.indexOf(k) !== -1) continue;
      out[k] = walk(x[k]);
    }
    return out;
  };
  return walk(v === undefined ? null : v);
}
async function baseHash(v) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(canonJson(v)));
  return Array.from(new Uint8Array(buf)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
}

async function writePublished(env, patch, baseMap) {
  if (!env.CATALOGUE_KV) throw new Error('no kv');
  const cur = await readPublished(env);
  const next = Object.assign({}, cur, patch, { version: 1, updatedAt: new Date().toISOString() });
  if (baseMap) next.base = Object.assign({}, cur.base || {}, baseMap);
  await env.CATALOGUE_KV.put(PUBLISHED_KEY, JSON.stringify(next));
  return next;
}

/* تقرير التعديلات: كام تعديل شغّال على الموقع، وكام واحد منهم لسه مش متسجل في
   الريبو، وكام واحد الريبو اتغيّر تحته (تعارض). التعديل المتعارض ما بيتطبقش:
   تغيير الريبو بيكسب، واللوحة بتقوله إن فيه تعارض بدل ما تسيبه يختفي في صمت. */
async function overridesReport(env, request) {
  const pub = await readPublished(env);
  const data = (await assetJson(env, request, '/assets/data/catalogue.json')) || {};
  const byId = {};
  for (const b of data.brands || []) for (const m of b.models || []) byId[m.id] = m;
  const out = { total: 0, unpushed: 0, conflicts: [], entries: [] };
  const check = async (key, id, want, cur) => {
    out.total++;
    const differs = canonJson(want) !== canonJson(cur);
    if (differs) out.unpushed++;
    out.entries.push({ id: id, field: key.split(':')[0], unpushed: differs });
    const base = pub.base && pub.base[key];
    if (base) {
      const now = await baseHash(cur);
      if (now !== base) out.conflicts.push({ id: id, field: key.split(':')[0], base: base.slice(0, 8), now: now.slice(0, 8) });
    }
  };
  for (const id of Object.keys(pub.pieces || {})) await check('pieces:' + id, id, pub.pieces[id], byId[id] && byId[id].pieces);
  for (const id of Object.keys(pub.photos || {})) await check('photos:' + id, id, pub.photos[id], byId[id] && byId[id].interior);
  if (pub.featured && Array.isArray(pub.featured.keys)) await check('featured', 'featured', pub.featured, { keys: data.featured, electric: (data.electric || {}).models, title: data.featuredTitle });
  /* الشرائح والسابقة والتقييمات كمان: تعديل السلايدر بيفضل شغّال على الموقع من
     غير ما يتحسب في السطر، وده بيخلي السطر يقول صفر وفيه تعديل لايف. */
  for (const docKey of ['slides', 'gallery', 'reviews']) {
    if (pub[docKey] === undefined) continue;
    const shipped = await assetJson(env, request, '/assets/data/' + docKey + '.json');
    const want = docContent(pub[docKey]), cur = docContent(shipped);
    await check(docKey, docKey, want, cur);
    /* النشرة نفسها بتكوميت الملف في الريبو، فالملف بيتغير بعد النشرة، والبصمة
       القديمة بتبقى غلط من غير أي خلاف حقيقي. لو المحتوى نفسه، مفيش تعارض:
       مفيش حاجة بتتخطى، لأن تطبيقه مش هيغيّر حرف. */
    if (canonJson(want) === canonJson(cur)) {
      out.conflicts = out.conflicts.filter(function (c) { return c.id !== docKey; });
      for (const e of out.entries) if (e.id === docKey) e.unpushed = false;
      out.unpushed = out.entries.filter(function (e) { return e.unpushed; }).length;
    }
  }
  return out;
}
async function conflictSet(env, data, request, memo) {
  const pub = await readPublished(env, memo);
  if (!pub.base) return null;
  const byId = {};
  for (const b of data.brands || []) for (const m of b.models || []) byId[m.id] = m;
  const bad = {};
  const test = async (key, cur) => { const base = pub.base[key]; if (!base) return; if ((await baseHash(cur)) !== base) bad[key] = 1; };
  for (const id of Object.keys(pub.pieces || {})) await test('pieces:' + id, byId[id] && byId[id].pieces);
  for (const id of Object.keys(pub.photos || {})) await test('photos:' + id, byId[id] && byId[id].interior);
  if (pub.featured && Array.isArray(pub.featured.keys)) await test('featured', { keys: data.featured, electric: (data.electric || {}).models, title: data.featuredTitle });
  for (const docKey of ['slides', 'gallery', 'reviews']) {
    if (pub[docKey] === undefined) continue;
    const shipped = request ? await assetJson(env, request, '/assets/data/' + docKey + '.json') : null;
    /* لو المنشور هو نفسه اللي في الريبو، البصمة القديمة مش تعارض: مفيش حاجة
       بتتخطى، وتطبيق المنشور مش بيغيّر حاجة. من غير السطر ده، كل نشرة من اللوحة
       بتعمل تعارض وهمي مع نفسها ويفضل ظاهر له للأبد. */
    if (canonJson(docContent(pub[docKey])) === canonJson(docContent(shipped))) continue;
    await test(docKey, docContent(shipped));
  }
  return bad;
}
async function readDraft(env) {
  if (!env.CATALOGUE_KV) return { models: [], updatedAt: null };
  const draft = await env.CATALOGUE_KV.get('draft:v1', 'json');
  return draft && Array.isArray(draft.models) ? draft : { models: [], updatedAt: null };
}

/* الملف اللي بيتبعت للزوار ما بيسَمّيش المورّد: بنشيل حقول المصدر من النسخة
   اللي بتتقرا، والنسخة اللي في الريبو بتفضل زي ما هي للسجل. نفس اللي بيعمله
   tools/strip-supplier-refs.mjs في البيلد، هنا كضمان إن اللي بيتقدّم نضيف. */
function stripSupplier(cat) {
  if (!cat) return cat;
  const blocks = [cat.source, cat._meta && cat._meta.source].filter(Boolean);
  for (const src of blocks) for (const k of ['generated_from', 'join_key']) if (k in src) delete src[k];
  for (const b of cat.brands || []) for (const m of b.models || []) {
    if ('sheet' in m) delete m.sheet;
    for (const r of m.kitRows || []) if ('sheet' in r) delete r.sheet;
  }
  /* The retired rows keep their whole record so the redirect has something to
     read, and that record carries the supplier's sheet URL. They are served in
     the same JSON, so they have to be stripped with the rest. */
  for (const u of cat.unpublished || []) {
    if ('sheet' in u) delete u.sheet;
    for (const r of u.kitRows || []) if ('sheet' in r) delete r.sheet;
  }
  return cat;
}

/* دمج فروق اللوحة فوق الكتالوج: قوايم القطع والمفاتيح. الصفوف بتتدمج فوق
   قبل كده في نفس الدالة. المفتاح اللي مش موجود في الكتالوج بيتشال، عشان
   إشارة لعربية اتشالت ما تفضلش معلقة. */
async function applyPublished(env, data, request, memo) {
  let pub = await readPublished(env, memo);
  if (!pub || (!pub.pieces && !pub.featured && !pub.brands)) return data;
  /* لو التخزين مش شايل ماركات (مساحة KV جديدة، أو أول نشر لسه ما حصلش)،
     بنرجع لملف الأسماء اللي النشر بيكوميته. الاسم اللي اتنشر من اللوحة
     ما يضيعش عشان مساحة تخزين اتمسحت. */
  if (!pub.brands) {
    try {
      const namesDoc = await assetJson(env, request, '/assets/data/brand-names.json');
      if (namesDoc && Array.isArray(namesDoc.order) && namesDoc.order.length) {
        pub = Object.assign({}, pub, { brands: { names: namesDoc.names || {}, order: namesDoc.order } });
      }
    } catch (e) {}
  }
  const byId = {};
  for (const b of data.brands || []) for (const m of b.models || []) byId[m.id] = m;
  /* الريبو لو اتغيّر تحت تعديل من اللوحة، التعديل ما بيتطبقش: التغيير الجديد
     بيكسب، واللوحة بتعرض التعارض. من غير ده كان تعديل قديم بيمسح شغل جديد. */
  const bad = (await conflictSet(env, data, request, memo)) || {};
  if (pub.pieces) {
    for (const id of Object.keys(pub.pieces)) {
      const m = byId[id];
      if (!m || !Array.isArray(pub.pieces[id]) || bad['pieces:' + id]) continue;
      m.pieces = pub.pieces[id].map(function (p) { return Object.assign({}, p); });
      if (pub.piecesWhen && pub.piecesWhen[id]) m.piecesEditedAt = pub.piecesWhen[id];
    }
  }
  if (pub.photos && typeof pub.photos === 'object') {
    /* صورة الصالون: اللوحة بتحفظ الصورة في التخزين، والسطر هنا هو اللي بيوصلها
       للموقع من غير ما نستنى ديبلوي. القيمة null معناها إن الصورة اتشالت.
       القيمة إما نص (الشكل القديم) أو {file, crop} (الشكل الجديد اللي بيسمح
       بقص مختلف للموبايل والديسكتوب). الشكلين مقبولين، والقديم بيفضل شغّال. */
    for (const id of Object.keys(pub.photos)) {
      const m = byId[id];
      if (!m || bad['photos:' + id]) continue;
      const val = pub.photos[id];
      let file = null;
      let crop = null;
      if (val && typeof val === 'object') {
        file = val.file ? String(val.file) : null;
        crop = val.crop && typeof val.crop === 'object' ? val.crop : null;
      } else if (val) {
        file = String(val);
      }
      if (file) m.interior = file; else delete m.interior;
      if (crop) m.interiorCrop = crop; else delete m.interiorCrop;
    }
  }
  if (pub.featured && Array.isArray(pub.featured.keys) && !bad['featured']) {
    const known = function (k) { const parts = String(k).split('/'); const m = byId[parts[1]]; return !!m; };
    data.featured = pub.featured.keys.filter(known);
    if (pub.featured.title && pub.featured.title.ar) data.featuredTitle = { ar: pub.featured.title.ar, en: pub.featured.title.en || pub.featured.title.ar };
    if (Array.isArray(pub.featured.electric)) {
      data.electric = Object.assign({}, data.electric || {}, { models: pub.featured.electric.filter(known), count: pub.featured.electric.filter(known).length });
    }
  }
  /* أسماء الماركات وترتيبها: التعديل بيتطبق على الكتالوج نفسه، فالرئيسية
     وصفحة الماركات وصفحات الماركة والموديلات كلهم بيقروا النسخة المعدّلة. */
  if (pub.brands) applyBrands(data, pub.brands);
  data.adminOverlay = { count: (pub.models || []).length, publishedAt: pub.updatedAt || null };
  return data;
}

/* عدّاد النشر: كان الداشبورد بيوري عدد الصفوف اللي اللوحة نشرتها، ومكتوب
   عليه «نشر» - يعني رقم بيعدّ نوع واحد من النشر ويسيب الباقي بره. العدّاد ده
   بيزوّد مع كل عملية نشر مهما كان نوعها، وبيحتفظ بآخر واحدة عشان اللوحة تقول
   اتنشر إيه وآخر مرة إمتى. */
/* ---------- البانرات ----------
   بانر = صورة + لينك + مكان + نطاق + مفتاح تشغيل. مفيش استهداف ولا جدولة ولا
   دوران: ده اللي طلبه، وأي زيادة عليه بتخلي الشاشة أصعب من الفايدة.

   المكان لازم يبقى مكان حقيقي في التخطيط: البانر بيتحط في الـHTML على السيرفر،
   ولو مفيش بانر شغّال للمكان ده الصفحة بتطلع زي ما هي بالحرف - مفيش عنصر فاضي
   ولا مسافة، فالصفحة ما بتتحركش لما البانر يتشال.

   لو أكتر من بانر شغّال في نفس المكان على نفس الصفحة، اللي بيظهر هو آخر واحد
   اتشغّل، والقاعدة دي مكتوبة في اللوحة نفسها. */
const BANNER_POSITIONS = [
  { id: 'under-hero', ar: 'الرئيسية: تحت الهيرو' },
  { id: 'above-footer', ar: 'فوق الفوتر — في كل الصفحات' }
];
const BANNER_PAGES = [
  ['/', 'الرئيسية'], ['/brands', 'الماركات'], ['/models', 'كل الموديلات'],
  ['/electric', 'العربيات الكهربائية'], ['/material', 'الفيلم'], ['/work', 'شغلنا'],
  ['/about', 'من نحن'], ['/guides/interior-protection', 'دليل: الكيت بيحمي إيه'],
  ['/guides/which-kit-fits', 'دليل: كيت عربيتك'], ['/privacy', 'سياسة الخصوصية'], ['/terms', 'الشروط والأحكام']
];
let BANNER_DOC = null;
  /* ---------- فحص الضمان للعميل ----------
     العميل بيكتب رقم لوحته أو تليفونه، وبيشوف سجله هو بس. الشروط:
     - مطابقة تامة: بعد تطبيع الأرقام والمسافات، مفيش أي «قريب من».
     - مفيش أي فرق في الرد بين «مفيش» و«فيه بس مش بتاعك»: الرد واحد.
     - مفيش قايمة ومفيش تصدير ومفيش عدّاد بيبان.
     - كل محاولة بتتحسب على الآي بي، ولو زادت بيتقفل، عشان الصفحة ما تبقاش
       أداة تخمين. */
async function warrantyCheckApi(request, env) {
    const ip = clientIp(request);
    const rk = 'wcheck:' + ip;
    if (await sharedFailCount(env, rk) >= 12) {
      return jsonResp({ ok: false, error: 'محاولات كتير. استنى ربع ساعة وجرّب تاني.' }, 429);
    }
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'مفيش بيانات' }, 400); }
    const raw = String((body && body.q) || '').trim();
    if (raw.length < 4) return jsonResp({ ok: true, found: false });
    const norm = function (v) { return String(v == null ? '' : v).replace(/[\s\-_.]/g, '').replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }); };
    const q = norm(raw);
    const digits = q.replace(/\D/g, '');
    let items = [];
    try { items = await warrantyList(env); } catch (e) { items = []; }
    /* السجل التجريبي مبيطلعش لعميل: علامة demo على السجل، وكمان اسم الاختبار. */
    items = items.filter(function (r) {
      if (!r) return false;
      if (r.demo === true) return false;
      if (String(r.name || '').trim() === 'تجربة ديمو') return false;
      return true;
    });
    let rec = null;
    for (let i = 0; i < items.length; i++) {
      const r = items[i];
      const plate = norm(r.plate), phone = norm(r.phone);
      if (!q) continue;
      const num = String(warrantyNum(r));
      if ((plate && plate === q) || (phone && (phone === q || (digits && phone === digits))) || (digits.length === 6 && digits === num)) { rec = r; break; }
    }
    if (!rec) {
      await noteSharedFail(env, rk);
      return jsonResp({ ok: true, found: false });
    }
    const at = rec.at ? new Date(rec.at) : null;
    let end = null;
    if (at) { end = new Date(at.getTime()); end.setFullYear(end.getFullYear() + 5); }
    /* لينك الشهادة بيتولّد هنا: العميل بيدوس عليه وينزل الملف على طول، من غير
       أي حاجة تتنفّذ في صفحته. التوقيع هو اللي بيمنع حد يخمّن سجل حد تاني. */
    const certUrl = '/api/cert.pdf?id=' + encodeURIComponent(String(rec.id || '')) + '&t=' + (await certToken(env, String(rec.id || '')));
    /* نفس حساب الشهادة بالحرف: التقويم مش المللي ثانية، والعداد اللي بيتعرض
       في الاستعلام هو نفسه اللي في الشهادة - رقم واحد في المكانين. */
    const win = warrantyWindow(rec.at ? String(rec.at).slice(0, 10) : '', cairoToday());
    const v = function (x) { return String(x == null ? '' : x).trim(); };
    return jsonResp({
      ok: true, found: true,
      cert: certUrl,
      rec: {
        num: String(warrantyNum(rec) || ''),
        name: v(rec.name), phone: v(rec.phone), model: v(rec.model), plate: v(rec.plate),
        year: v(rec.year), vin: v(rec.vin), kit: v(rec.kit),
        pieces: v(rec.pieces), installer: v(rec.installer),
        at: at ? at.toISOString() : null,
        end: end ? end.toISOString() : null
      },
      left: win ? {
        label: win.label, endLabel: win.endLabel, startLabel: win.startLabel,
        pctLeft: win.pctLeft, expired: win.expired, months: win.totalMonths
      } : null
    });
  }

async function readBanners(env) {
  try { const d = await kvJson(env, 'banners:v1'); return d && Array.isArray(d.items) ? d : { version: 1, allOff: false, items: [] }; }
  catch (e) { return { version: 1, allOff: false, items: [] }; }
}
function bannerApplies(b, path) {
  if (!b || !b.on) return false;
  const sc = b.scope || { type: 'all' };
  if (sc.type === 'all') return true;
  if (sc.type === 'one') return path === sc.page;
  if (sc.type === 'some') return (sc.pages || []).indexOf(path) > -1;
  return false;
}
function bannerFor(doc, pos, path) {
  if (!doc || doc.allOff) return null;
  const hits = (doc.items || []).filter(function (b) { return b.pos === pos && bannerApplies(b, path); });
  if (!hits.length) return null;
  hits.sort(function (a, b) { return String(b.onAt || b.at || '').localeCompare(String(a.onAt || a.at || '')); });
  return hits[0];
}
function bannerHtml(b) {
  if (!b || !b.file) return '';
  const e = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const x = b.crop && typeof b.crop.x === 'number' ? b.crop.x : 50;
  const y = b.crop && typeof b.crop.y === 'number' ? b.crop.y : 50;
  const isVid = /\.(mp4|webm)$/i.test(String(b.file));
  /* بانر فيديو: بيشتغل لوحده، من غير صوت، وبيلف. poster لو اتحط بيبان قبل ما يبدأ،
     ولو المتصفح رفض التشغيل التلقائي بيفضل الـposter ظاهر - مفيش مربع أسود. */
  const img = isVid
    ? '<video src="/assets/img/banners/' + e(b.file) + '"' + (b.poster ? ' poster="/assets/img/banners/' + e(b.poster) + '"' : '') +
      ' autoplay muted loop playsinline preload="metadata" aria-label="' + e(b.title || '') + '"' +
      ' style="width:100%;height:100%;object-fit:cover;object-position:' + x + '% ' + y + '%;display:block"></video>'
    : '<img src="/assets/img/banners/' + e(b.file) + '" alt="' + e(b.title || '') + '" loading="lazy" style="width:100%;height:100%;object-fit:cover;object-position:' + x + '% ' + y + '%;display:block">';
  const inner = b.link
    ? '<a href="' + e(b.link) + '" style="display:block;text-decoration:none">' + img + '</a>'
    : img;
  return '<div class="inshield-banner" data-pos="' + e(b.pos) + '" style="margin:18px auto;max-width:1100px;padding:0 16px">' +
    '<div style="border-radius:14px;overflow:hidden;background:#0d1a15">' + inner + '</div></div>';
}
/* الحقن: قبل الفوتر، وبعد الهيرو في الرئيسية. مش بنضيف أي عنصر لو مفيش بانر. */
function injectBanners(html, path) {
  const doc = BANNER_DOC;
  if (!doc || doc.allOff) return html;
  const foot = bannerFor(doc, 'above-footer', path);
  if (foot) {
    const tag = bannerHtml(foot);
    if (tag && html.indexOf('<footer') > -1) html = html.replace('<footer', tag + '<footer');
  }
  if (path === '/') {
    const hero = bannerFor(doc, 'under-hero', path);
    if (hero) {
      const tag = bannerHtml(hero);
      const at = html.indexOf('<section class="hero"');
      if (tag && at > -1) {
        const end = html.indexOf('</section>', at);
        if (end > -1) html = html.slice(0, end + 10) + tag + html.slice(end + 10);
      }
    }
  }
  return html;
}

/* ---------- الأقسام ----------
   القسم بقى سجل في التخزين، مش سطر في لستة مكتوبة في الكود. السجل: عنوان
   عربي وإنجليزي، slug، ترتيب، مفتاح تشغيل، ونص/صور/زرار واتساب. القسم بيطلع
   في القائمة اللي فوق وفي القايمة اللي في المنيو، وبيفتح على صفحة بالشكل
   بتاع الموقع نفسه - نفس الهيدر والفوتر والخطوط، مش قالب تاني.

   قاعدتين صارمتين: القسم المخفي أو اللي مفيش فيه أي محتوى مش بيظهر في القائمة
   وصفحته بترجع 404، ومفيش قسم بيطلع صفحة فاضية في المنيو. */
let SECTION_DOC = null;
const RESERVED_PATHS = ['brands', 'models', 'electric', 'material', 'work', 'search', 'credits', 'admin', 'api', 'assets', 'years', 'about', 'privacy', 'terms', 'guides', 'fonts', 'theme', 'warranty', 'garage', 'favicon.ico', 'robots.txt', 'sitemap.xml'];
async function readSections(env) {
  try { const d = await kvJson(env, 'sections:v1'); return d && Array.isArray(d.items) ? d : { version: 1, items: [] }; }
  catch (e) { return { version: 1, items: [] }; }
}
function sectionHasContent(s) {
  if (!s) return false;
  const b = s.body || {};
  return !!(String(b.textAr || '').trim() || String(b.textEn || '').trim() || (b.images || []).length || (s.items || []).length);
}
function liveSections(doc) {
  return ((doc && doc.items) || [])
    .filter(function (s) { return s && s.on && s.slug && sectionHasContent(s); })
    .sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); });
}
function sectionNavHtml(doc, en) {
  const live = liveSections(doc);
  if (!live.length) return '';
  return live.map(function (s) {
    const t = en ? (s.titleEn || s.titleAr) : (s.titleAr || s.titleEn);
    return '<a href="/' + s.slug + '">' + String(t || '').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</a>';
  }).join('');
}
/* القائمة بتتحقن في المكان اللي قبل لينكات الصفحة الواحدة (#why و#contact)،
   في النسختين: قائمة الديسكتوب وقائمة الموبايل. */
function injectSectionNav(html, doc, en) {
  const links = sectionNavHtml(doc, en);
  if (!links) return html;
  html = html.replace(/(<nav class="nav"[\s\S]*?)(<a href="#why")/, function (m, a, b) { return a + links + b; });
  html = html.replace(/(<nav class="nav-panel-in"[\s\S]*?)(<a href="#why")/, function (m, a, b) { return a + links + b; });
  return html;
}
/* صفحة فحص الضمان: مربع واحد، زرار واحد، ونتيجة واحدة. مفيش قايمة ومفيش
   عدّاد ومفيش أي حاجة بتقول إن فيه سجل تاني بالاسم اللي اتكتب. */
/* صفحة الجراج: نفس الحكاية، النص بيتكتب باللغة المختارة وقت الطلب. */
function garageBody(en) {
  if (en) {
    return '<article class="guide"><h1>Your garage</h1>' +
      '<p>The cars you saved are kept in this browser, on your own device. No account, no upload, and if you clear your browser data the garage empties.</p>' +
      '<div id="garageList" style="margin-top:16px"></div></article>';
  }
  return '<article class="guide"><h1>الجراج</h1>' +
    '<p>العربيات اللي حفظتها، محفوظة في المتصفح بتاعك انت. مفيش حساب ومفيش رفع، ولو مسحت بيانات المتصفح الجراج بيفضى.</p>' +
    '<div id="garageList" style="margin-top:16px"></div></article>';
}

function warrantyCheckBody(en) {
  /* النص بيتكتب باللغة اللي العميل اختارها وقت الطلب. الصفحة دي مبنيّة على
     السيرفر، فلو النص عربي هنا وفيه data-i18n على القايمة بس، الصفحة بترجع
     عربي في نص فيلم إنجليزي. */
  if (en) {
    return '<article class="guide">' +
      '<h1>Warranty check</h1>' +
      '<p>Type the car plate or the phone number the fitting was booked with, and we will show you the warranty record: the car, the pieces, the fitting date and how much of the five years is left.</p>' +
      '<form id="wc" style="margin:18px 0;display:flex;gap:8px;flex-wrap:wrap">' +
      '<input id="wcq" type="text" inputmode="text" autocomplete="off" placeholder="Plate or phone number" style="flex:1 1 240px;padding:12px 14px;border:1px solid #dbe7df;border-radius:10px;font:inherit">' +
      '<button class="btn" type="submit" id="wcgo" style="padding:12px 20px">Check</button>' +
      '</form>' +
      '<p id="wcerr" class="err"></p>' +
      '<div id="wcres"></div>' +
      '<p class="muted" style="margin-top:18px">If nothing comes up, the number is not on our records or it is written differently. Message us on WhatsApp and we will look it up with you.</p>' +
      '</article>';
  }
  return '<article class="guide">' +
    '<h1>فحص الضمان</h1>' +
    '<p>اكتب رقم لوحة العربية أو رقم التليفون اللي اتعمل بيه التركيب، وهنقولك سجل الضمان بتاعك: العربية، والقطع، وتاريخ التركيب، وفاضل من الخمس سنين قد إيه.</p>' +
    '<form id="wc" style="margin:18px 0;display:flex;gap:8px;flex-wrap:wrap">' +
    '<input id="wcq" type="text" inputmode="text" autocomplete="off" placeholder="رقم اللوحة أو التليفون" style="flex:1 1 240px;padding:12px 14px;border:1px solid #dbe7df;border-radius:10px;font:inherit">' +
    '<button class="btn" type="submit" id="wcgo" style="padding:12px 20px">افحص</button>' +
    '</form>' +
    '<p id="wcerr" class="err"></p>' +
    '<div id="wcres"></div>' +
    '<p class="muted" style="margin-top:18px">لو مفيش نتيجة، يبقى الرقم مش مسجل عندنا أو مكتوب بشكل تاني. كلّمنا على واتساب وإحنا نشوفه معاك.</p>' +
    '</article>';
}

/* صفحة العنصر: زي صفحة العربية بالظبط في الفكرة - عنوان وصورة وسطر وسعر لو
   مفتوح، وأيقونات التواصل. رسالة الواتساب بتحمل اسم العنصر ولينك صفحته. */
function itemPageBody(s, it, en, wa, origin) {
  const e = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const t = en ? (it.titleEn || it.titleAr) : (it.titleAr || it.titleEn);
  const line = en ? (it.lineEn || it.lineAr) : (it.lineAr || it.lineEn);
  const price = (it.showPrice === false) ? '' : String(it.price || '').trim();
  const url = origin + '/' + s.slug + '/' + (it.slug || it.id);
  const msg = (s.waMsg || (en ? 'Hello, I want to ask about {item} from {section}' : 'السلام عليكم، عايز أسأل عن {item} من {section}'))
    .replace(/\{item\}/g, t || '').replace(/\{section\}/g, en ? (s.titleEn || s.titleAr) : (s.titleAr || ''));
  const waHref = 'https://wa.me/' + e(wa || '') + '?text=' + encodeURIComponent(msg + '\n' + url);
  const img = it.image ? '<img src="/assets/img/banners/' + e(it.image) + '" alt="" style="width:100%;max-width:520px;height:auto;border-radius:14px;display:block;margin:0 0 14px">' : '';
  return '<article class="guide">' +
    '<p style="margin:0 0 6px"><a href="/' + e(s.slug) + '" style="color:#1f8b45;text-decoration:none;font-size:13.5px">' + e(en ? (s.titleEn || s.titleAr) : (s.titleAr || '')) + '</a></p>' +
    '<h1>' + e(t) + '</h1>' + img +
    (line ? '<p>' + e(line) + '</p>' : '') +
    (price ? '<p style="font-weight:700;font-size:16px;margin:10px 0">' + (en ? 'Price: ' : 'السعر: ') + e(price) + '</p>' : '') +
    '<div class="ap-acts" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">' +
      '<a class="btn btn-wa" href="' + waHref + '" rel="noopener">' + (en ? 'Ask on WhatsApp' : 'اسأل على واتساب') + '</a>' +
      '<a class="btn btn-ghost" href="https://www.facebook.com/inshield" rel="noopener" target="_blank">فيسبوك</a>' +
      '<a class="btn btn-ghost" href="tel:01147020100">اتصل بنا</a>' +
    '</div></article>';
}

function sectionBodyHtml(s, en, wa) {
  const e = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const title = en ? (s.titleEn || s.titleAr) : (s.titleAr || s.titleEn);
  const text = en ? (s.body && (s.body.textEn || s.body.textAr)) : (s.body && (s.body.textAr || s.body.textEn));
  const paras = String(text || '').split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean)
    .map(function (p) { return '<p>' + e(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  const imgs = ((s.body && s.body.images) || []).map(function (im) {
    return '<img src="/assets/img/banners/' + e(im) + '" alt="" loading="lazy" style="width:100%;height:auto;border-radius:14px;margin:14px 0">';
  }).join('');
  /* العناصر: مفيش فيها ولا حقل من حقول العربيات - عنوان، صورة، سطر، وسعر لو
     اتكتب. الجريد بيتظبط لوحده: عنصر واحد بياخد عرضه الطبيعي ومش بيبان مقصوص،
     وعنصرين بيقفوا جنب بعض على الديسكتوب وتحت بعض على الموبايل. */
  const items = (s.items || []).map(function (it) {
    const t = en ? (it.titleEn || it.titleAr) : (it.titleAr || it.titleEn);
    const line = en ? (it.lineEn || it.lineAr) : (it.lineAr || it.lineEn);
    const price = (it.showPrice === false) ? '' : String(it.price || '').trim();
    const img = it.image ? '<img src="/assets/img/banners/' + e(it.image) + '" alt="" loading="lazy" style="width:100%;height:190px;object-fit:cover;display:block">' : '';
    const waLink = 'https://wa.me/' + e(wa || '') + '?text=' + encodeURIComponent((en ? 'Hello, I want to ask about ' : 'السلام عليكم، عايز أسأل عن ') + (t || ''));
    return '<div style="border:1px solid #e3ece6;border-radius:14px;overflow:hidden;background:#fff;display:flex;flex-direction:column">' +
      img +
      '<div style="padding:12px 14px;display:flex;flex-direction:column;gap:6px;flex:1">' +
      (t ? '<a href="/' + e(String(s.slug || '')) + '/' + e(String(it.slug || it.id || '')) + '" style="font-size:16px;font-weight:700;color:#12211a;text-decoration:none">' + e(t) + '</a>' : '') +
      (line ? '<span style="color:#4c6a58;font-size:13.5px;line-height:1.7">' + e(line) + '</span>' : '') +
      (price ? '<span style="font-weight:700;font-size:15px;color:#12211a">' + e(price) + '</span>' : '') +
      '<a class="btn btn-wa" href="' + waLink + '" rel="noopener" style="margin-top:auto;align-self:flex-start">' +
      (en ? 'Ask on WhatsApp' : 'اسأل على واتساب') + '</a>' +
      '</div></div>';
  }).join('');
  const grid = items
    ? '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin:18px 0">' + items + '</div>'
    : '';
  /* السعر سطر لوحده تحت الكروت وفوق أيقونات التواصل. فاضي = السطر مش موجود
     خالص، مش مسافة ولا صفر. */
  /* السعر بيظهر لو مكتوب ومفتاحه مفتوح. المفتاح مقفول = السطر مش موجود
     خالص، والقيمة بتفضل متخزنة عشان ترجع زي ما هي. */
  const price = (s.showPrice === false) ? '' : String(s.price || '').trim();
  const priceLine = price
    ? '<p style="margin:14px 0 0;font-weight:700;font-size:16px">' + (en ? 'Price: ' : 'السعر: ') + e(price) + '</p>'
    : '';
  const cta = s.wa === false ? '' :
    '<p style="margin-top:18px"><a class="btn btn-wa" href="https://wa.me/' + e(wa || '') + '" rel="noopener">' +
    (en ? 'Message us on WhatsApp' : 'كلمنا على واتساب') + '</a></p>';
  return '<article class="guide"><h1>' + e(title) + '</h1>' + paras + imgs + grid + priceLine + cta + '</article>';
}

/* أسعار الموديلات: {handle: {v, show}}. مفتاح مقفول = السطر مش موجود خالص. */
async function readPrices(env) {
  try { const d = await kvJson(env, 'prices:v1'); return d && d.handles ? d : { version: 1, handles: {}, allOff: false }; }
  catch (e) { return { version: 1, handles: {}, allOff: false }; }
}
/* المفتاح الكبير بيقفل كل الأسعار على الموقع مرة واحدة. القيم نفسها ما بتتمسحش:
   القفل بيخفي، والفتح بيرجّع نفس الأرقام. */
function pricesHidden(doc) { return !!(doc && doc.allOff); }
function priceLine(p, en) {
  if (!p || p.show === false) return '';
  const v = String(p.v || '').trim();
  if (!v) return '';
  return '<p class="ap-price" style="margin:10px 0 0;font-weight:700;font-size:16px">' + (en ? 'Price: ' : 'السعر: ') + String(v).replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>';
}

async function bumpPublish(env, kind) {
  const at = new Date().toISOString();
  try {
    const cur = Number(await env.CATALOGUE_KV.get('admin:publish:count')) || 0;
    const next = cur + 1;
    await env.CATALOGUE_KV.put('admin:publish:count', String(next));
    await env.CATALOGUE_KV.put('admin:publish:last', JSON.stringify({ kind: kind, at: at }));
    return next;
  } catch (e) { return null; }
}

async function mergedBrandLogos(env, request, memo) {
  const doc = await assetJson(env, request, '/assets/data/brand-logos.json');
  if (!doc) return env.ASSETS.fetch(request);
  const pub = await readPublished(env, memo);
  if (pub && pub.brandMarks) {
    applyBrandMarks(doc, pub.brandMarks);
    return jsonResp(doc);
  }
  return env.ASSETS.fetch(request);
}

/* العربية المخفية: مفتاح في التخزين، مش كتابة في الريبو. الإخفاء بيشيل الصف من
   الكتالوج اللي الموقع بيقراه، فصفحته بترجع مش موجودة، والرجوع بيتم بنفس الزرار
   من غير كوميت ولا ديبلوي. */
async function readHidden(env) {
  try { const d = await kvJson(env, 'hidden:v1'); return (d && d.ids) || {}; }
  catch (e) { return {}; }
}
function dropHidden(cat, ids) {
  const keys = Object.keys(ids || {});
  if (!cat || !keys.length) return cat;
  for (const b of (cat.brands || [])) {
    if (!Array.isArray(b.models)) continue;
    b.models = b.models.filter(function (m) { return !ids[m && m.id]; });
  }
  cat.brands = (cat.brands || []).filter(function (b) { return (b.models || []).length; });
  return cat;
}

async function mergedCatalogue(env, request, memo) {
  const data = await assetJson(env, request, '/assets/data/catalogue.json');
  stripSupplier(data);
  if (!data) return env.ASSETS.fetch(request);
  let rows = [];
  try {
    const repoRows = await readRepoModels(env, request);
    rows = rows.concat(repoRows.models || []);
    const pend = await pendingRows(env, memo);
    rows = rows.concat(pend);
  } catch (e) { rows = []; }
  if (!rows.length) {
    data.adminOverlay = { count: 0, publishedAt: null };
    await applyPublished(env, data, request, memo);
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
  await applyPublished(env, data, request, memo);
  dropHidden(data, await readHidden(env));
  return jsonResp(data);
}

/* اللوحة لازم تقرا نفس اللي الموقع بيقراه: الملف بعد دمج اللي اتنشر في التخزين.
   من غير كده اللوحة بتعرض نسخة الريبو والموقع بيعرض النسخة المنشورة، والاتنين بيختلفوا.
   الدمج هنا من التخزين بس: مفيش أي نداء لجيتهاب، عشان اللوحة تفضل سريعة ومستقلة عن التوكن. */
async function publishedCatalogueDoc(env, request, memo) {
  const data = (await assetJson(env, request, '/assets/data/catalogue.json')) || {};
  try { await applyPublished(env, data, request, memo); } catch (e) {}
  return data;
}

/* سابقة الأعمال والتقييمات: الموقع بيقرا الملفين من غير توكن، فبنخدمهم من
   العامل لو اللوحة نشرت نسخة في التخزين، وإلا الملف زي ما هو. */
async function mergedPublished(env, request, key, memo) {
  const pub = await readPublished(env, memo);
  if (pub && pub[key]) {
    return new Response(JSON.stringify(pub[key]), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
  return env.ASSETS.fetch(request);
}

async function mergedPages(env, request, memo) {
  const data = await assetJson(env, request, '/assets/data/pages-manifest.json');
  if (!data) return env.ASSETS.fetch(request);
  try {
    const repoRows = await readRepoModels(env, request);
    const pend = await pendingRows(env, memo);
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
  /* رسمة بإيده بتغلب الرسمة المولّدة: المانيفست بيفضل فيه الرسمة الأصلية
     (عشان نقدر نرجّعها)، والصف بيتعلّم handArt والموقع بياخد اللي رفعها. */
  try {
    const pub = await readPublished(env, memo);
    const hand = (pub && pub.hand) || {};
    for (const p of (data.pages || [])) {
      const h = hand[p.handle];
      if (!h) continue;
      if (h.art) { p.png = '/assets/img/pages/' + h.art; p.handArt = true; }
      if (h.photo) { p.photo = h.photo; p.handPhoto = true; }
    }
  } catch (e) { /* لو التعارض ده وقع، المانيفست بيتخدم زي ما هو */ }
  return jsonResp(data);
}

/* الألوان اللي الموقع بيقراها. ملف صغير (سطر واحد) وبيتجدد كل دقيقة، عشان أي
   نشر يبان بسرعة من غير ما نكسر كاش الـCSS الأساسي. */
async function themeStyles(env, request) {
  const { theme } = await effectiveTheme(env, request);
  return new Response(themeCss(theme), {
    headers: {
      'content-type': 'text/css; charset=utf-8',
      'cache-control': 'public, max-age=60',
      'access-control-allow-origin': '*'
    }
  });
}

/* ---- عدّاد فتح صفحات العربيات -------------------------------------------
   مسار عام بالضرورة (الزائر هو اللي بينده)، فبيتنفذ عليه:
   - POST بس، وbody صغير، ومفاتيح متحققة الشكل (حروف وأرقام وشرطة، بأطوال محددة)
   - سقف لكل IP في الساعة، في الذاكرة
   - الكتابة الوحيدة اللي يقدر يعملها هي زيادة عدّاد في جدول واحد
   مفيش أي حاجة عن الزائر بتتخزن. */
const VIEW_LIMIT = 60;
const VIEW_WINDOW = 60 * 60 * 1000;
const viewHits = new Map();

function viewAllowed(ip) {
  const now = Date.now();
  const rec = viewHits.get(ip);
  if (!rec || now - rec.at > VIEW_WINDOW) {
    viewHits.set(ip, { n: 1, at: now });
    if (viewHits.size > 2000) viewHits.clear();
    return true;
  }
  if (rec.n >= VIEW_LIMIT) return false;
  rec.n += 1;
  return true;
}

/* تصنيف مصدر الزيارة، على قاعدته هو: يا معروف (مُحيل أو لينك متوسّم)، يا واتساب.
   الهوست بس اللي بيتخزن، مفيش مسار ولا كويري، والتاجات مقصوصة. */
function sourceOf(j, selfUrl) {
  const out = { bucket: 'whatsapp', host: '', us: '', um: '', uc: '' };
  try {
    const tag = function (v) { return String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40); };
    out.us = tag(j.us); out.um = tag(j.um); out.uc = tag(j.uc);
    let host = '';
    try {
      if (j.r) host = String(new URL(String(j.r)).hostname).toLowerCase().replace(/^www\./, '');
    } catch (e) { host = ''; }
    if (!/^[a-z0-9.-]{1,80}$/.test(host)) host = '';
    try { if (host && selfUrl && host === new URL(selfUrl).hostname.toLowerCase()) host = ''; } catch (e) {}
    out.host = host;
    /* قاعدته هو: اللي مجاش من فيسبوك/جوجل/إعلان يبقى واتساب. مفيش خانة
       «مباشر» على الكارت، فاللي مفيش له مُحيل ولا تاج بيتحسب واتساب. */
    if (out.us === 'whatsapp') out.bucket = 'whatsapp';
    else if (out.us || host) out.bucket = 'tagged';
    else out.bucket = 'whatsapp';
  } catch (e) { /* أي فشل = واتساب (الباقي)، مش رقم مخترع */ }
  return out;
}

async function recordView(request, env, ctx) {
  if (!env.VIEWS) return new Response(null, { status: 204 });
  if (!viewAllowed(clientIp(request))) return new Response(null, { status: 429 });
  let body = '';
  try { body = await request.text(); } catch (e) { return new Response(null, { status: 400 }); }
  if (!body || body.length > 300) return new Response(null, { status: 400 });
  let j = {};
  try { j = JSON.parse(body); } catch (e) { return new Response(null, { status: 400 }); }
  const b = String(j.b || '').toLowerCase();
  const m = String(j.m || '').toLowerCase();
  if (!/^[a-z0-9-]{1,64}$/.test(b) || !/^[a-z0-9-]{1,80}$/.test(m)) return new Response(null, { status: 400 });
  /* المصدر: هوست المُحيل بس — المسار والكويري بيتشالوا، لأن لينك مُحيل ممكن
     يشيل كلام بحث حد تاني. التاجات زي ما هي، مقصوصة. مفيش تصنيف مخترع:
     اللي مفيهوش مُحيل ولا تاج اسمه «مباشر». */
  const src = sourceOf(j, request.url);
  const d = new Date().toISOString().slice(0, 10);
  const call = env.VIEWS.get(env.VIEWS.idFromName('v1'))
    .fetch('https://views/hit?d=' + d + '&b=' + encodeURIComponent(b) + '&m=' + encodeURIComponent(m)
      + '&s=' + encodeURIComponent(src.bucket) + '&r=' + encodeURIComponent(src.host)
      + '&us=' + encodeURIComponent(src.us) + '&um=' + encodeURIComponent(src.um) + '&uc=' + encodeURIComponent(src.uc), { method: 'POST' })
    .catch(function () {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(call);
  else await call;
  return new Response(null, { status: 204 });
}

/* ---------------- الصفحة الرئيسية من قايمة ----------------
   كل قسم في الرئيسية ليه وصف في التخزين: نصه بالعربي والإنجليزي، ترتيبه، وهل ظاهر.
   لحد دلوقتي قسم واحد بس (الماتريال) هو اللي على القايمة، والباقي زي ما هو في الملف.
   القاعدة اللي بتحمي الموقع: لو القايمة فيها أي حاجة غلط، الصفحة بتتخدم من آخر نسخة
   ناجحة اتخزنت وقت النشر. لو مفيش ولا نسخة، الملف اللي في الريبو زي ما هو.
   وكل مرة الفالباك بيشتغل بتتكتب سطر في السجل، عشان محدش يكتشف بعد أسبوع إن الموقع
   بيخدم صفحة قديمة. */

const HOME_KEY = 'home:v1';
const HOME_LASTGOOD = 'home:lastgood';
const HOME_LOG = 'home:fallback:log';

function homeField(f, what) {
  if (!f || typeof f !== 'object') throw new Error('الحقل مش موجود: ' + what);
  const ar = String(f.ar == null ? '' : f.ar).trim();
  const en = String(f.en == null ? '' : f.en).trim();
  if (!ar) throw new Error('نص عربي فاضي: ' + what);
  return { ar: ar, en: en || ar };
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* الأقسام اللي بقت على القايمة. كل واحد بيرسم نفسه من حقوله، ومفيش قسم بيلمس قسم تاني. */
const HOME_KINDS = {
  material: function (sec) {
    const f = sec.fields || {};
    const h2 = homeField(f.h2, 'material.h2');
    const p = homeField(f.p, 'material.p');
    const more = homeField(f.more, 'material.more');
    return '<section class="section alt" id="material">\n'
      + '      <div class="wrap">\n'
      + '        <header class="sec-head">\n'
      /* النص المنشور بيطلع من غير data-i18n: القاموس بيكتب فوق أي عنصر عليه المفتاح ده،
         وإحنا عايزين اللي صاحب الموقع كتبه هو اللي يبان. */
      + '          <h2>' + esc(h2.ar) + '</h2>\n'
      + '          <p>' + esc(p.ar) + '</p>\n'
      + '        </header>\n'
      + '        <div class="spec-teaser" id="specTeaser"></div>\n'
      + '        <a class="btn btn-ghost btn-sm spec-more" href="#/material">' + esc(more.ar) + '</a>\n'
      + '      </div>\n'
      + '    </section>';
  }
};

/* بياخد ملف الصفحة ويرجع نسخة الأقسام اللي على القايمة متغيرة، والباقي زي ما هو بالحرف. */
function renderHomeFromList(base, doc) {
  if (!doc || typeof doc !== 'object') throw new Error('القايمة مش مقروءة');
  const sections = doc.sections;
  if (!sections || typeof sections !== 'object') throw new Error('القايمة مفيهاش أقسام');
  let out = base;
  const ids = Object.keys(sections);
  for (const id of ids) {
    const sec = sections[id];
    if (!sec || typeof sec !== 'object') throw new Error('قسم مش مقروء: ' + id);
    const kind = String(sec.kind || id);
    const fn = HOME_KINDS[kind];
    if (!fn) throw new Error('نوع قسم مش معروف: ' + kind);
    const re = new RegExp('<section[^>]*id="' + id + '"[^>]*>[\\s\\S]*?</section>');
    if (!re.test(out)) throw new Error('القسم مش موجود في الصفحة: ' + id);
    const html = fn(sec);
    out = out.replace(re, function () { return html; });
  }
  return out;
}

async function logHomeFallback(env, reason, served, path) {
  if (!env.CATALOGUE_KV) return;
  try {
    const cur = (await kvJson(env, HOME_LOG)) || { events: [] };
    const events = Array.isArray(cur.events) ? cur.events : [];
    events.unshift({ at: new Date().toISOString(), path: String(path || '/'), reason: String(reason).slice(0, 300), served: served });
    await env.CATALOGUE_KV.put(HOME_LOG, JSON.stringify({ events: events.slice(0, 50) }));
  } catch (e) { /* السجل ما يصحش يوقف الصفحة */ }
}

/* بيانات المحل للبحث: بلوك مخفي في الهيد، بيقول لجوجل إن الموقع ده نشاط
   حقيقي بعنوان وتليفون ومناطق خدمة، مش مجرد صفحات. كل قيمة هنا من الموقع
   نفسه: الاسم والتليفون من الفوتر، والمناطق من قايمة الشحن اللي الموقع
   بيشحن لها فعلاً. مفيش عنوان شوارع - صاحب الموقع بيحط لينك لوكيشن، ومش
   من حقنا نخترع عنوان.
   الصفحة ما بتتغيرش في الشكل: البلوك مش بيتعرض، وبيتحط قبل </head> بس. */
const LOCAL_MAPS = [
  'https://maps.app.goo.gl/cB9MSa1fbri3VKgs5',
  'https://maps.app.goo.gl/VArQ5N6K9LjPkQBj7'
];
const LOCAL_SOCIAL = [
  'https://www.facebook.com/p/InShield-61587529083093/',
  'https://www.instagram.com/inshield_auto/',
  'https://www.tiktok.com/@inshield3'
];
/* نفس shipping.governorates في assets/data/catalogue.json (٢٧ محافظة) */
const LOCAL_AREAS = ['القاهرة', 'الجيزة', 'القليوبية', 'الإسكندرية', 'البحيرة', 'مطروح',
  'الغربية', 'المنوفية', 'الدقهلية', 'كفر الشيخ', 'الشرقية', 'دمياط', 'بورسعيد',
  'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا',
  'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد'];
function localBusinessTag() {
  const areas = [{ '@type': 'Country', name: 'مصر' }];
  LOCAL_AREAS.forEach(function (a) {
    areas.push({ '@type': a === 'القاهرة' ? 'City' : 'AdministrativeArea', name: a });
  });
  const ld = {
    '@context': 'https://schema.org',
    '@type': ['AutoRepair', 'LocalBusiness'],
    '@id': SITE_ORIGIN + '/#localbusiness',
    name: 'إن شيلد InShield',
    alternateName: ['InShield', 'انشيلد'],
    url: SITE_ORIGIN + '/',
    telephone: '+201147020100',
    logo: SITE_ORIGIN + '/assets/img/logo.webp',
    image: SITE_ORIGIN + '/assets/img/logo-head.png',
    description: 'فيلم TPU شفاف مقصوص على مقاس عربيتك بالظبط.',
    address: { '@type': 'PostalAddress', addressCountry: 'EG', addressLocality: 'القاهرة' },
    areaServed: areas,
    hasMap: LOCAL_MAPS[0],
    sameAs: LOCAL_MAPS.concat(LOCAL_SOCIAL),
    currenciesAccepted: 'EGP'
  };
  return '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>';
}
function withLocalBusiness(html) {
  if (!html || html.indexOf('#localbusiness') > -1) return html;
  return html.replace('</head>', function () { return localBusinessTag() + '\n</head>'; });
}

/* اسم الموقع في نتايج جوجل: جوجل بياخده من WebSite schema على الرئيسية،
   وبدونها بياخد اسم الدومين المشترك (workers.dev -> Cloudflare).
   إضافة بس: بلوك واحد قبل </head> في الرئيسية، مش بيلمس أي حاجة تانية. */
const SITE_ORIGIN = 'https://inshield-catalogue.inshield-eg.workers.dev';
function withSiteName(html) {
  if (!html) return html;
  html = withLocalBusiness(html);
  if (html.indexOf('"@type":"WebSite"') > -1) return html;
  const block = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'InShield',
    alternateName: ['إن شيلد', 'انشيلد', 'Inshield protection'],
    url: SITE_ORIGIN + '/',
    sameAs: [
      'https://www.facebook.com/p/InShield-61587529083093/',
      'https://www.instagram.com/inshield_auto/',
      'https://www.tiktok.com/@inshield3'
    ]
  }).replace(/</g, '\\u003c') + '</script>';
  return html.replace('</head>', () => block + '\n</head>');
}

async function homePage(env, request, path, memo) {
  BANNER_DOC = await readBanners(env);
  SECTION_DOC = await readSections(env);
  const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
  const base = await assetRes.text();
  /* بنقرا النص الخام مش kvJson: لازم نفرّق بين «مفيش قايمة» و«قايمة مش مقروءة»،
     الأولى معناها الموقع زي ما هو، والتانية معناها الفالباك. */
  /* قراءة التخزين هنا مش جوّه try عن قصد قبل كده: لو حد القراءات اليومي خلص،
     القراءة بترمي، والصفحة كانت بترجع «Server error». دلوقتي بتقع على الملف. */
  let raw = null;
  try { raw = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get(HOME_KEY, { cacheTtl: KV_TTL }) : null; } catch (e) { raw = null; }
  let html = null, reason = null;
  try {
    if (raw) {
      let doc = null;
      try { doc = JSON.parse(raw); } catch (e) { throw new Error('القايمة مش مقروءة'); }
      html = (doc && doc.sections && Object.keys(doc.sections).length) ? renderHomeFromList(base, doc) : base;
    } else {
      html = base;
    }
    /* السلايدر كمان بيتجاب من اللي اتنشر: الصور والكلام اللي فوقها.
       من غير كده تغيير شريحة كان محتاج كوميت وديبلوي، والتوكن هو اللي بيقف. */
    const pub = await readPublished(env, memo);
    if (pub && Array.isArray(pub.slides) && pub.slides.length) {
      const v = validateSlides(pub.slides);
      if (!v.ok) throw new Error('شرائح مش مظبوطة: ' + v.error);
      const next = replaceSlider(html, v.slides);
      if (next === null) throw new Error('مش لاقي قسم السلايدر في الصفحة');
      html = next;
    }
    /* الأسئلة الشائعة كمان: المنشور من اللوحة، وإلا الملف. نفس مسار السلايدر. */
    let faqItems = null;
    if (pub && Array.isArray(pub.faq) && pub.faq.length) {
      const vf = validateFaq(pub.faq);
      if (!vf.ok) throw new Error('أسئلة مش مظبوطة: ' + vf.error);
      faqItems = vf.items;
    } else {
      faqItems = await readShippedFaq(env, request);
    }
    if (faqItems && faqItems.length) {
      const nextFaq = replaceFaq(html, faqItems);
      if (nextFaq === null) throw new Error('مش لاقي قسم الأسئلة في الصفحة');
      html = nextFaq;
    }
    /* الأقسام في الرد نفسه: الأكثر مبيعاً، الأقسام، الماركات، سابقة الأعمال،
       والقطع. من غيرها الصفحة بتوصل فاضية لحد ما الكتالوج (٩٠٠ ك.ب) يوصل في
       المتصفح، وده اللي العميل شافه صفحة بيضا. لو حاجة فشلت هنا الصفحة تفضل
       زي ما هي والجافاسكريبت بيرسمها، فمفيش صفحة بتقف. */
    try {
      const cat = await assetJson(env, request, '/assets/data/catalogue.json');
      if (cat && cat.brands && cat.brands.length) {
        /* اللي اتنشر من اللوحة لازم يبان في الرد نفسه كمان، وإلا الرئيسية
           بتوصل بأسماء وترتيب الريبو والجافاسكريبت بيغيّرها بعدين. */
        const pubHome = await readPublished(env, memo);
        if (pubHome && pubHome.brands) applyBrands(cat, pubHome.brands);
        const gal = await assetJson(env, request, '/assets/data/gallery.json');
        const logoDoc = await assetJson(env, request, '/assets/data/brand-logos.json');
        if (pubHome && pubHome.brandMarks && logoDoc) applyBrandMarks(logoDoc, pubHome.brandMarks);
        html = fillHome(html, homeBlocks({
          cat,
          cards: await cardSet(env, request, memo),
          gallery: (gal && gal.items) || [],
          logos: (logoDoc && logoDoc.brands) || {}
        }));
      }
    } catch (e) { /* الأقسام مش سبب يوقف الرئيسية */ }
  } catch (e) {
    reason = String((e && e.message) || e);
    html = null;
  }
  const rmap = await routeMapTagFor(env, request, memo);
  const withMap = (doc) => (rmap && doc.indexOf('id="route-map"') < 0) ? doc.replace('</body>', rmap + '\n</body>') : doc;
  if (html) {
    return new Response(withMap(withSiteName(injectBanners(injectSectionNav(html, SECTION_DOC, wantsEn(request)), path))), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cacheControlFor(path, '') } });
  }
  let last = null;
  try { last = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get(HOME_LASTGOOD) : null; } catch (e) { last = null; }
  const served = last ? 'last-good' : 'file';
  await logHomeFallback(env, reason || 'render failed', served, path);
  return new Response(withMap(withSiteName(injectBanners(injectSectionNav(last || base, SECTION_DOC, wantsEn(request)), path))), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-inshield-fallback': served }
  });
}

async function serveKit(env, request, path) {
  /* المفتاح في التخزين هو اسم الملف بس، والمسار ممكن يكون صفحات أو صور صالون. */
  const file = decodeURIComponent(String(path).split('/').pop() || '');
  /* لو التخزين رفض القراءة، الملف اللي في الريبو هو اللي بيتخدم — مش 500. */
  let hit = null;
  try { hit = env.CATALOGUE_KV ? await env.CATALOGUE_KV.get('img:' + file, 'arrayBuffer') : null; } catch (e) { hit = null; }
  if (!hit) return env.ASSETS.fetch(request);
  const ext = (file.split('.').pop() || '').toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'svg' ? 'image/svg+xml'
    : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
    : ext === 'mp4' ? 'video/mp4' : ext === 'webm' ? 'video/webm' : 'application/octet-stream';
  return new Response(hit, {
    headers: { 'content-type': type, 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' }
  });
}

function slug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function api(request, env, url, ctx) {
  const path = url.pathname.slice('/api/admin/'.length).replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  if (path === 'login' && method === 'POST') {
    const ip = clientIp(request);
    if (globalLocked()) return jsonResp({ ok: false, error: 'الدخول مقفول مؤقتاً بعد محاولات كتير. جرّب بعد ساعة.' }, 429);
    const loginKey = 'lock:login:' + ip;
    if (tooManyFails(ip) || (await sharedFailCount(env, loginKey)) >= FAIL_LIMIT) return jsonResp({ ok: false, error: 'محاولات كتير. استنى ربع ساعة.' }, 429);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const user = String(body.u || '').trim();
    const pass = normPass(body.p);
    if (!env.SESSION_SECRET) {
      return jsonResp({ ok: false, error: 'إعداد الأكونت لسه ما اكتملش على السيرفر' }, 503);
    }
    const users = await listUsers(env);
    if (!users.length) {
      return jsonResp({ ok: false, error: 'إعداد الأكونت لسه ما اكتملش على السيرفر' }, 503);
    }
    let found = null;
    for (let i = 0; i < users.length; i++) if (users[i].user === user) found = users[i];
    /* الاسم الغلط بيحسب هاش برضه، عشان الرد ما يبانش أسرع لما الاسم مش موجود */
    const stored = found ? found.hash : (users[0] && users[0].hash) || '';
    const passOk = stored ? await verifyPassword(pass, stored) : false;
    if (!found || !passOk) {
      noteFail(ip);
      noteGlobalFail();
      await noteSharedFail(env, loginKey);
      await new Promise((r) => setTimeout(r, 350));
      return jsonResp({ ok: false, error: 'الاسم أو كلمة المرور غلط' }, 401);
    }
    fails.delete(ip);
    await clearSharedFail(env, loginKey);
    globalFails = { n: 0, at: 0, lockedUntil: 0 };
    /* أول دخول بيحوّل الحساب القديم لملف مستخدمين، عشان الصلاحيات تبقى في مكان واحد */
    if (!(await readUsersDoc(env))) await writeUsersDoc(env, [found]);
    return issueSession(env, { ok: true, user: found.user, perms: found.perms, mustChange: !!found.mustChange }, found);
  }

  if (path === 'logout' && method === 'POST') {
    /* الخروج بيمسح الجلسة من السيرفر كمان: بنزوّد رقم جلسة المستخدم، فأي نسخة
       من الكوكي — حتى لو حد نسخها قبل ما يدوس خروج — بتبقى ميتة من اللحظة دي.
       من غير كده مسح الكوكي في المتصفح بس، والنسخة المنسوخة بتفضل شغالة. */
    const gone = await sessionFrom(request, env);
    if (gone && env.CATALOGUE_KV) {
      try {
        const users = await listUsers(env);
        const me = users.filter((u) => u.id === gone.uid)[0];
        if (me) {
          me.epoch = Date.now();
          await writeUsersDoc(env, users);
          if (me.owner) await env.CATALOGUE_KV.put('admin:epoch', String(me.epoch));
        }
      } catch (e) {}
    }
    return jsonResp({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
  }

  const session = await sessionFrom(request, env);
  if (!session) return jsonResp({ ok: false, error: 'مش مسجل دخول' }, 401);
  if (method !== 'GET' && request.headers.get('x-inshield') !== '1') {
    return jsonResp({ ok: false, error: 'طلب مرفوض' }, 403);
  }

  /* بوابة الصلاحيات. كل مسار بيعلن اللي بيحتاجه فوق في ROUTE_PERMS، والفحص هنا
     على السيرفر قبل ما أي كود مسار يشتغل. إخفاء زرار في اللوحة مش تأمين؛ ده التأمين. */
  const routeKey = method + ' ' + path;
  if (!Object.prototype.hasOwnProperty.call(ROUTE_PERMS, routeKey)) {
    return jsonResp({ ok: false, error: 'مسار غير معروف' }, 404);
  }
  /* كلمة المرور المؤقتة الأول: حد لسه ما غيّرش كلمة مروره بيتقاله كده على أي
     مسار، مش «مش من صلاحياتك» وهو أصلاً معندوش صلاحيات لسه. */
  if (session.user.mustChange && !MUST_CHANGE_OK[routeKey]) {
    return jsonResp({ ok: false, code: 'must_change', error: 'لازم تغيّر كلمة المرور المؤقتة الأول' }, 403);
  }
  const needPerm = ROUTE_PERMS[routeKey];
  if (needPerm && needPerm.length && !hasPerm(session.user, needPerm)) {
    return jsonResp({ ok: false, code: 'no_perm', need: needPerm, error: 'القسم ده مش من صلاحياتك' }, 403);
  }

  if (path === 'username' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const current = normPass(body.current);
    const user = String(body.user || '').trim();
    if (!(await verifyPassword(current, session.user.hash))) return jsonResp({ ok: false, error: 'كلمة المرور الحالية غلط' }, 401);
    if (user.length < 3) return jsonResp({ ok: false, error: 'اسم المستخدم لازم ٣ حروف على الأقل' }, 400);
    if (!/^[A-Za-z0-9._@-]+$/.test(user)) return jsonResp({ ok: false, error: 'حروف إنجليزي وأرقام ونقطة أو شرطة بس' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const users = await listUsers(env);
    for (const u of users) {
      if (u.id !== session.uid && String(u.user).toLowerCase() === user.toLowerCase()) {
        return jsonResp({ ok: false, error: 'الاسم ده مستخدم عند حد تاني' }, 409);
      }
    }
    const me = users.filter((u) => u.id === session.uid)[0];
    /* نفس الاسم مش تغيير: ما بيعملش خروج للأجهزة التانية */
    if (me.user !== user) {
      me.user = user;
      me.epoch = Date.now();
      await writeUsersDoc(env, users);
      if (me.owner) await env.CATALOGUE_KV.put('admin:user', user);
    }
    return issueSession(env, { ok: true, changed: true, user: user }, me);
  }

  if (path === 'password' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const current = normPass(body.current);
    const next = normPass(body.next);
    const again = normPass(body.again);
    if (!(await verifyPassword(current, session.user.hash))) return jsonResp({ ok: false, error: 'كلمة المرور الحالية غلط' }, 401);
    if (next.length < 8) return jsonResp({ ok: false, error: 'الجديدة لازم ٨ حروف على الأقل' }, 400);
    if (next !== again) return jsonResp({ ok: false, error: 'الجديدة مش متطابقة في الخانتين' }, 400);
    if (next === current) return jsonResp({ ok: false, error: 'الجديدة هي هي القديمة' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const users = await listUsers(env);
    const me = users.filter((u) => u.id === session.uid)[0];
    me.hash = await hashPassword(next);
    me.mustChange = false;
    me.epoch = Date.now();
    await writeUsersDoc(env, users);
    if (me.owner) await env.CATALOGUE_KV.put('admin:pass', me.hash);
    return issueSession(env, { ok: true, changed: true }, me);
  }

  if (path === 'state' && method === 'GET') {
    const [live, draft, cat] = await Promise.all([readLive(env), readDraft(env), assetJson(env, request, '/assets/data/catalogue.json')]);
    const overrides = await overridesReport(env, request).catch(function () { return { total: 0, unpushed: 0, conflicts: [] }; });
    let staticCount = 0;
    const brands = [];
    (cat && cat.brands ? cat.brands : []).forEach((b) => {
      staticCount += (b.models || []).length;
      brands.push({ id: b.id, name: b.name, ar: b.ar });
    });
    const seen = new Set(brands.map((b) => b.id));
    const repoRows = await readRepoModels(env, request);
    /* عدد الموديلات اللي عليها رسمة فعلًا، من المانيفست المخدوم نفسه. رقم
       الكتالوج أكبر منه، والاتنين صح: اللي مش عليه رسمة مكتوب في الكتالوج
       نفسه status:"no_diagram". الداشبورد بيوري الاتنين مع بعض عشان محدش
       يقارن رقم برقم تاني ويحسب إن فيه عربيات ضايعة. */
    const manDoc = await assetJson(env, request, '/assets/data/pages-manifest.json').catch(function () { return null; });
    const platedCount = manDoc && manDoc.pages ? manDoc.pages.length : null;
    /* صف موجود في الكتالوج وفي اللوحة في نفس الوقت بيتحسب مرة واحدة. من غير ده
       الرقم على الداشبورد بيكبر لوحده لما نفس العربية تتحط من الاتنين. */
    const catHandles = new Set();
    (cat && cat.brands ? cat.brands : []).forEach((b) => (b.models || []).forEach((m) => catHandles.add(m.handle)));
    const panelRows = (repoRows.models || []).filter((r) => !catHandles.has(r.handle))
      .concat(live.models.filter((r) => !catHandles.has(r.handle) && !(repoRows.models || []).some((x) => x.handle === r.handle)));
    const allRows = panelRows;
    allRows.forEach((r) => {
      if (!seen.has(r.brandId)) { seen.add(r.brandId); brands.push({ id: r.brandId, name: r.brandName, ar: r.brandAr || r.brandName }); }
    });
    brands.sort((a, b) => String(a.name).localeCompare(String(b.name), 'en'));
    return jsonResp({
      ok: true,
      user: session.user.user,
      me: publicUser(session.user),
      perms: PERMS,
      mustChange: !!session.user.mustChange,
      liveCount: allRows.length,
      draftCount: draft.models.length,
      publishedAt: live.publishedAt || null,
      publishCount: Number(await env.CATALOGUE_KV.get('admin:publish:count')) || 0,
      publishLast: await kvJson(env, 'admin:publish:last').catch(function () { return null; }),
      staticCount,
      platedCount,
      brands,
      draft: draft.models.map((r) => ({ id: r.id, brandName: r.brandName, name: r.name, ar: r.ar, years: yearsOf(r), file: r.file || null, url: r.file ? '/assets/img/pages/' + r.file : null })),
      live: allRows.map((r) => ({ id: r.id, handle: r.handle, brandId: r.brandId, name: r.name, ar: r.ar, url: r.file ? '/assets/img/pages/' + r.file : null })),
      overrides
    });
  }

  if (path === 'models' && method === 'GET') {
    const [cat, live] = await Promise.all([assetJson(env, request, '/assets/data/catalogue.json'), readLive(env)]);
    const rows = [];
    ((cat && cat.brands) || []).forEach((b) => {
      (b.models || []).forEach((m) => {
        rows.push({
          brand: b.name, brandAr: b.ar, brandId: b.id, model: m.name, ar: m.ar || '', handle: m.handle || m.id || '',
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
    const ext = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : type === 'image/svg+xml' ? 'svg' : type === 'image/webp' ? 'webp'
      : type === 'video/mp4' ? 'mp4' : type === 'video/webm' ? 'webm' : '';
    if (!ext) return jsonResp({ ok: false, error: 'الملف لازم يكون صورة أو فيديو mp4/webm' }, 415);
    const isVideo = ext === 'mp4' || ext === 'webm';
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return jsonResp({ ok: false, error: 'الملف فاضي' }, 400);
    /* الفيديو سقفه أعلى: بانر فيديو ٦ ميجا صغير على أي كواليتي معقولة. */
    const cap = isVideo ? 15 * 1024 * 1024 : MAX_UPLOAD;
    if (buf.byteLength > cap) return jsonResp({ ok: false, error: isVideo ? 'الفيديو كبير، خليه أقل من ١٥ ميجا' : 'الصورة كبيرة، خليها أقل من ٦ ميجا' }, 413);
    const head = new Uint8Array(buf.slice(0, 16));
    const okPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
    const okJpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    const okWebp = String.fromCharCode(...head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP';
    const okSvg = String.fromCharCode(...head.slice(0, 5)).toLowerCase().includes('<svg') || String.fromCharCode(...head.slice(0, 5)).includes('<?xml');
    const okMp4 = String.fromCharCode(...head.slice(4, 8)) === 'ftyp';
    const okWebm = head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
    if (isVideo) {
      if (!(ext === 'mp4' ? okMp4 : okWebm)) return jsonResp({ ok: false, error: 'ملف الفيديو مش صالح' }, 415);
    } else if (!(okPng || okJpg || okWebp || okSvg)) return jsonResp({ ok: false, error: 'الملف مش صورة صالحة' }, 415);
    const destParam = url.searchParams.get('dest');
    const dest = destParam === 'hero' ? 'hero' : destParam === 'gallery' ? 'gallery' : destParam === 'interior' ? 'interior' : destParam === 'brand' ? 'brand' : destParam === 'banner' ? 'banner' : 'pages';
    const file = 'admin-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
    await env.CATALOGUE_KV.put('img:' + file, buf);
    return jsonResp({
      ok: true, file: file, bytes: buf.byteLength,
      url: dest === 'hero' ? '/assets/img/hero/' + file : dest === 'gallery' ? '/assets/media/' + file : dest === 'interior' ? '/assets/img/interiors/' + file : dest === 'brand' ? '/assets/img/brands/' + file : dest === 'banner' ? '/assets/img/banners/' + file : '/assets/img/pages/' + file,
      path: dest === 'hero' ? 'assets/img/hero/' + file : dest === 'gallery' ? 'assets/media/' + file : dest === 'interior' ? 'assets/img/interiors/' + file : dest === 'brand' ? 'assets/img/brands/' + file : dest === 'banner' ? 'assets/img/banners/' + file : 'assets/img/pages/' + file
    });
  }

  if (path === 'unpublish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const handle = String(body.handle || '');
    const repoDoc = await readRepoModels(env, request);
    const inRepo = (repoDoc.models || []).some((r) => r.handle === handle);
    const live = await readLive(env);
    const inPending = live.models.some((r) => r.handle === handle);
    const pub = await readPublished(env);
    const inPub = (pub.models || []).some((r) => r.handle === handle);
    if (!inRepo && !inPending && !inPub) return jsonResp({ ok: false, error: 'الموديل مش من اللوحة' }, 404);
    let commit = null, commitError = null;
    if (inRepo) {
      const gone = repoDoc.models.find((r) => r.handle === handle);
      const kept = repoDoc.models.filter((r) => r.handle !== handle);
      const files = [{ path: 'assets/data/admin-models.json', content: JSON.stringify({ version: 1, updated: new Date().toISOString(), models: kept }, null, 2) + '\n' }];
      if (gone && gone.file && !kept.some((r) => r.file === gone.file)) files.push({ path: 'assets/img/pages/' + gone.file, content: null });
      try { commit = await commitFiles(env, 'InShield admin: remove ' + (gone && gone.name ? gone.name : handle) + ' from the catalogue', files); }
      catch (e) { commitError = String((e && e.message) || e); }
    }
    if (inPending) {
      live.models = live.models.filter((r) => r.handle !== handle);
      live.publishedAt = new Date().toISOString();
      await env.CATALOGUE_KV.put('live:v1', JSON.stringify(live));
    }
    /* الصفوف المنشورة في التخزين لازم تتشال كمان، وإلا عربية اتشالت تفضل على
       الموقع للأبد: الكوميت مرآة، ومحدش بيقرا منه وقت الطلب. */
    if (inPub) {
      await writePublished(env, { models: (pub.models || []).filter((r) => r.handle !== handle) });
    }
    return jsonResp({ ok: true, handle, commit, commitError, synced: !commitError,
      warning: commitError ? 'التغيير اتنشر على الموقع بس الكوميت في الريبو فشل: ' + commitError : undefined,
      removedFromPublished: inPub });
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
    /* الصفوف بتتنشر في التخزين الأول: الموقع بيقراها من هناك على طول، والكوميت
       بقى مرآة بتتحاول بعدها. توكن بايظ بيوقف المرآة مش النشر. */
    const prevPub = await readPublished(env);
    const pubModels = (prevPub.models || []).slice();
    for (const r of draft.models) if (!pubModels.some((x) => x.handle === r.handle)) pubModels.push(r);
    const publishedAt = new Date().toISOString();
    await writePublished(env, { models: pubModels });
    let commit = null, commitError = null;
    try { commit = await commitFiles(env, 'InShield admin: add ' + names + ' (panel)', files); }
    catch (e) { commitError = String((e && e.message) || e); }
    /* لو الكوميت فشل، الرد مايقولش «تم» من غير ما يقول إن الريبو مش متزامن. */
    /* live:v1 بيفضل بيتكتب كنسخة سريعة، والديبلوي بيمسحه زي ما كان */
    const live = await readLive(env);
    for (const r of draft.models) if (!live.models.some((x) => x.handle === r.handle)) live.models.push(r);
    live.publishedAt = publishedAt;
    await env.CATALOGUE_KV.put('live:v1', JSON.stringify(live));
    await env.CATALOGUE_KV.put('draft:v1', JSON.stringify({ models: [], updatedAt: publishedAt }));
    return jsonResp({
      ok: true,
      publishCount: await bumpPublish(env, 'catalogue'),
      commit,
      commitError,
      publishedAt: publishedAt,
      count: models.length,
      links: draft.models.map((r) => ({ name: r.name, ar: r.ar, url: '/#/kit/' + r.brandId + '/' + r.handle, image: '/assets/img/pages/' + r.file }))
    });
  }

  if (path === 'theme' && method === 'GET') {
    const defaults = await readShippedTheme(env, request);
    const draftDoc = await kvJson(env, 'theme:draft');
    const liveDoc = await kvJson(env, 'theme:live');
    const draft = themeFromDoc(draftDoc);
    const live = themeFromDoc(liveDoc);
    const effective = live || defaults;
    const differs = draft && effective ? THEME_TOKENS.some((t) => draft[t] !== effective[t]) : !!draft;
    return jsonResp({
      ok: true,
      groups: THEME_GROUPS,
      pairs: TEXT_PAIRS,
      defaults,
      draft,
      published: live,
      effective,
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      publishedAt: (liveDoc && liveDoc.publishedAt) || null,
      hasDraft: !!draft,
      differs: differs,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  /* حفظ المسودة. ما بيلمسش الموقع: الموقع بيفضل على اللي منشور لحد ما تنشر. */
  if (path === 'theme' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const src = body && typeof body.tokens === 'object' ? body.tokens : {};
    const tokens = {};
    for (const t of THEME_TOKENS) {
      const v = typeof src[t] === 'string' ? src[t].trim().toLowerCase() : '';
      if (!THEME_HEX.test(v)) {
        const label = THEME_LABELS[t] || t;
        return jsonResp({ ok: false, error: 'اللون «' + label + '» مش مظبوط. لازم يكون زي #2fb45a' }, 400);
      }
      tokens[t] = v;
    }
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { tokens, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('theme:draft', JSON.stringify(doc));
    const defaults = await readShippedTheme(env, request);
    const differs = defaults ? THEME_TOKENS.some((t) => tokens[t] !== defaults[t]) : true;
    return jsonResp({ ok: true, publishCount: await bumpPublish(env, 'theme'), tokens, updatedAt: doc.updatedAt, differs });
  }

  /* رجّع المسودة لألوان الموقع الأصلية. */
  if (path === 'theme/reset' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const tokens = Object.assign({}, THEME_ORIGINAL);
    const doc = { tokens, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('theme:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, tokens, updatedAt: doc.updatedAt });
  }

  if (path === 'theme/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('theme:draft');
    return jsonResp({ ok: true });
  }

  /* النشر بقى خطوتين مستقلتين. الأول theme:live في التخزين، لأن ده اللي الموقع
     بيقراه في /theme.css؛ وبعده الكوميت على الريبو كمرآة. الكوميت لو فشل
     (توكن بايظ، أو GitHub واقع) الألوان بتبان على الموقع برضه، والرد بيقول
     إن المرآة فشلت بدل ما النشر كله يفشل. */
  if (path === 'theme/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let tokens = body && typeof body.tokens === 'object' ? themeFromDoc({ tokens: body.tokens }) : null;
    if (!tokens) tokens = themeFromDoc(await kvJson(env, 'theme:draft'));
    if (!tokens) return jsonResp({ ok: false, error: 'مفيش ألوان مظبوطة تنشرها' }, 400);
    const doc = {
      version: 2,
      updated: new Date().toISOString(),
      note: 'ألوان الموقع كلها. كل قيمة هنا هي اللون اللي التصميم بيشتغل بيه، واللوحة (/admin) بتكتب فوقها. الملف بيتكتب من اللوحة لما تنشر.',
      tokens
    };
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    await env.CATALOGUE_KV.put('theme:live', JSON.stringify({ tokens, publishedAt: doc.updated }));
    await env.CATALOGUE_KV.delete('theme:draft');
    let commit = null, commitError = null;
    if (env.GITHUB_TOKEN) {
      try {
        commit = await commitFiles(env, 'InShield admin: ألوان الموقع من اللوحة', [
          { path: 'assets/data/theme.json', content: JSON.stringify(doc, null, 2) + '\n' }
        ]);
      } catch (e) {
        commitError = String((e && e.message) || e);
      }
    } else {
      commitError = 'توكن GitHub مش متظبط، فالنسخة في الريبو ما اتكتبتش';
    }
    return jsonResp({ ok: true, commit, commitError, tokens, publishedAt: doc.updated });
  }

  /* ---- خطوط الموقع ---- */
  if (path === 'fonts' && method === 'GET') {
    const shipped = await readShippedFonts(env, request);
    const draftDoc = await kvJson(env, 'fonts:draft');
    const liveDoc = await kvJson(env, 'fonts:live');
    const draft = fontsFromDoc(draftDoc);
    const live = fontsFromDoc(liveDoc);
    const effective = live || shipped;
    const keys = ['family', 'scale', 'headWeight', 'lineHeight'];
    const differs = draft ? keys.some((k) => draft[k] !== effective[k]) : false;
    return jsonResp({
      ok: true,
      families: FONT_FAMILIES,
      weights: FONT_WEIGHTS,
      lines: FONT_LINES,
      scaleMin: FONT_SCALE_MIN,
      scaleMax: FONT_SCALE_MAX,
      defaults: shipped,
      draft: draft,
      published: live,
      effective: effective,
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      publishedAt: (liveDoc && liveDoc.publishedAt) || null,
      hasDraft: !!draft,
      differs: differs,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  /* حفظ المسودة. الموقع ما بيتلمسش لحد ما تنشر. */
  if (path === 'fonts' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const src = body && typeof body.fonts === 'object' ? body.fonts : body;
    const fam = String((src && src.family) || '');
    if (!FONT_FAMILIES.some((f) => f.id === fam)) return jsonResp({ ok: false, error: 'الخط ده مش من الخطوط المتاحة' }, 400);
    const sc = Number(src && src.scale);
    if (!Number.isFinite(sc) || sc < FONT_SCALE_MIN || sc > FONT_SCALE_MAX) return jsonResp({ ok: false, error: 'حجم النص لازم يكون بين ' + FONT_SCALE_MIN + ' و' + FONT_SCALE_MAX }, 400);
    const w = Number(src && src.headWeight);
    if (FONT_WEIGHTS.indexOf(w) === -1) return jsonResp({ ok: false, error: 'وزن العناوين لازم يكون واحد من ' + FONT_WEIGHTS.join(' / ') }, 400);
    const lh = Number(src && src.lineHeight);
    if (FONT_LINES.indexOf(lh) === -1) return jsonResp({ ok: false, error: 'تباعد السطور لازم يكون واحد من ' + FONT_LINES.join(' / ') }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const fonts = normalizeFonts({ family: fam, scale: sc, headWeight: w, lineHeight: lh });
    const doc = { fonts: fonts, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('fonts:draft', JSON.stringify(doc));
    const shipped = await readShippedFonts(env, request);
    const differs = ['family', 'scale', 'headWeight', 'lineHeight'].some((k) => fonts[k] !== shipped[k]);
    return jsonResp({ ok: true, publishCount: await bumpPublish(env, 'fonts'), fonts: fonts, updatedAt: doc.updatedAt, differs: differs });
  }

  /* رجّع المسودة لخطوط الموقع الأصلية. */
  if (path === 'fonts/reset' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const shipped = await readShippedFonts(env, request);
    const doc = { fonts: shipped, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('fonts:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, fonts: shipped, updatedAt: doc.updatedAt });
  }

  if (path === 'fonts/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('fonts:draft');
    return jsonResp({ ok: true });
  }

  /* النشر: التخزين الأول (ده اللي /fonts.css بيقراه)، وبعده الكوميت كمرآة.
     الكوميت لو فشل الخطوط بتبان على الموقع برضه، والرد بيقول إن المرآة فشلت. */
  if (path === 'fonts/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let fonts = body && typeof body.fonts === 'object' ? normalizeFonts(body.fonts) : null;
    if (!fonts) fonts = fontsFromDoc(await kvJson(env, 'fonts:draft'));
    if (!fonts) return jsonResp({ ok: false, error: 'مفيش خطوط مظبوطة تنشرها' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = {
      version: 1,
      updated: new Date().toISOString(),
      note: 'خطوط الموقع. القيم دي هي اللي الموقع شغال بيها دلوقتي، وبتتعدل من /admin.',
      fonts: fonts
    };
    await env.CATALOGUE_KV.put('fonts:live', JSON.stringify({ fonts: fonts, publishedAt: doc.updated }));
    await env.CATALOGUE_KV.delete('fonts:draft');
    let commit = null, commitError = null;
    if (env.GITHUB_TOKEN) {
      try {
        commit = await commitFiles(env, 'InShield admin: خطوط الموقع من اللوحة', [
          { path: 'assets/data/fonts.json', content: JSON.stringify(doc, null, 2) + '\n' }
        ]);
      } catch (e) {
        commitError = String((e && e.message) || e);
      }
    } else {
      commitError = 'توكن GitHub مش متظبط، فالنسخة في الريبو ما اتكتبتش';
    }
    return jsonResp({ ok: true, commit: commit, commitError: commitError, fonts: fonts, publishedAt: doc.updated });
  }

  /* Web Analytics من كلاودفلير: الأرقام اللي البيكون بيبعتها، مش عدّادنا.
     قراية بس من GraphQL، والتوكن مخزّن كسيكرت في الوركر. أي فشل بيرجع
     ok:false مع السبب — الكارت بيقول مش عارف، مش صفر. */
  if (path === 'analytics' && method === 'GET') {
    if (!env.CF_ANALYTICS_TOKEN) return jsonResp({ ok: false, error: 'توكن التحليلات مش متظبط' }, 503);
    const days = url.searchParams.get('days') === '7' ? 7 : 1;
    const now = Date.now();
    const from = new Date(now - (days - 1) * 864e5).toISOString().slice(0, 10);
    const to = new Date(now).toISOString().slice(0, 10);
    const acct = env.CF_ANALYTICS_ACCOUNT || '05c8b21915ac24240b44db40dc84da85';
    const q = 'query($a:String!,$f:Date!,$t:Date!){ viewer { accounts(filter:{accountTag:$a}) {'
      + ' all: rumPageloadEventsAdaptiveGroups(limit:1, filter:{date_geq:$f, date_leq:$t}) { count sum { visits } }'
      + ' byReferer: rumPageloadEventsAdaptiveGroups(limit:8, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { refererHost } }'
      + ' byPath: rumPageloadEventsAdaptiveGroups(limit:8, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { requestPath } }'
      + ' byCountry: rumPageloadEventsAdaptiveGroups(limit:6, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { countryName } }'
      + ' byDevice: rumPageloadEventsAdaptiveGroups(limit:5, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { deviceType } }'
      + ' byBrowser: rumPageloadEventsAdaptiveGroups(limit:5, filter:{date_geq:$f, date_leq:$t}, orderBy:[count_DESC]) { count dimensions { userAgentBrowser } }'
      + ' } } }';
    let d = null, errText = null;
    try {
      const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({ query: q, variables: { a: acct, f: from, t: to } })
      });
      const j = await r.json();
      if (!r.ok || !j || !j.data || !j.data.viewer || !j.data.viewer.accounts || !j.data.viewer.accounts[0]) {
        errText = (j && j.errors && j.errors[0] && j.errors[0].message) || ('HTTP ' + r.status);
      } else { d = j.data.viewer.accounts[0]; }
    } catch (e) { errText = String((e && e.message) || e).slice(0, 120); }
    /* السرعة والـvitals من داتاست تاني. لو فشل، مش بيسقط الأرقام التانية —
       بيرجع السبب وبس، والكارت بيقول السرعة مش متاحة بدل ما يبان ناقص. */
    let vitals = null, vitalsError = null;
    try {
      const vq = 'query($a:String!,$f:Date!,$t:Date!){ viewer { accounts(filter:{accountTag:$a}) {'
        + ' wv: rumWebVitalsEventsAdaptiveGroups(limit:1, filter:{date_geq:$f, date_leq:$t}) { count quantiles { largestContentfulPaintP75 interactionToNextPaintP75 cumulativeLayoutShiftP75 } }'

        + ' } } }';
      const vr = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({ query: vq, variables: { a: acct, f: from, t: to } })
      });
      const vj = await vr.json();
      const acc = vj && vj.data && vj.data.viewer && vj.data.viewer.accounts && vj.data.viewer.accounts[0];
      if (vj && vj.errors && vj.errors.length) vitalsError = String(vj.errors[0].message || '').slice(0, 160);
      if (acc) {
        const wv = (acc.wv && acc.wv[0]) || null;
        /* وقت التحميل الكامل مش في الداتا دي — أسماء الحقول في rumPerformance
           مختلفة، وبدل ما نخمّن تاني الكارت بيقول إنه مش متاح. */
        vitals = {
          samples: wv ? wv.count : 0,
          lcp: wv && wv.quantiles ? wv.quantiles.largestContentfulPaintP75 : null,
          inp: wv && wv.quantiles ? wv.quantiles.interactionToNextPaintP75 : null,
          cls: wv && wv.quantiles ? wv.quantiles.cumulativeLayoutShiftP75 : null,
          load: null
        };
      }
    } catch (e) { vitalsError = String((e && e.message) || e).slice(0, 120); }
    if (!d) return jsonResp({ ok: false, error: 'التحليلات مش راضية ترد دلوقتي', detail: errText }, 502);
    const all = (d.all && d.all[0]) || null;
    const rows = function (arr, key) {
      return (arr || []).map(function (x) { return { k: (x.dimensions && x.dimensions[key]) || '', n: x.count || 0 }; });
    };
    return jsonResp({
      ok: true, days: days, from: from, to: to, asOf: new Date().toISOString(),
      visits: all ? (all.sum && all.sum.visits) || 0 : 0,
      pageViews: all ? all.count || 0 : 0,
      referers: rows(d.byReferer, 'refererHost'),
      paths: rows(d.byPath, 'requestPath'),
      countries: rows(d.byCountry, 'countryName'),
      devices: rows(d.byDevice, 'deviceType'),
      browsers: rows(d.byBrowser, 'userAgentBrowser'),
      vitals: vitals, vitalsError: vitalsError
    });
  }

  /* لوحة الحد اليومي: الزيارات النهاردة، والحد اللي بيقف عنده الموقع، واستهلاكنا
     إحنا. كل الأرقام من عدّادنا، وده مكتوب على الكارت نفسه. */
  /* صفحة الأرقام: الزيارات في ٧ و٣٠ يوم، وعدد الموديلات، وعدد سجلات الضمان.
     كل رقم من مصدره: الزيارات من عدّادنا، الموديلات من الكتالوج والمانيفست،
     والضمان من سجله. لو العدّاد مش مربوط بنقول كده، مش صفر. */
  /* ---------- أسعار الموديلات ----------
     سعر اختياري لكل موديل، ومفتاح عرض مستقل عنه. السعر بيتخزن في التخزين
     (مش في الريبو) عشان يتعدل من اللوحة من غير ديبلوي، وبيتقرا في مكانين:
     صفحة الموديل على السيرفر، والـJSON اللي الأبلكيشن بيقراه. */
  if (path === 'prices' && method === 'GET') {
    const doc = await readPrices(env);
    return jsonResp({ ok: true, prices: doc.handles || {}, allOff: !!doc.allOff });
  }
  if (path === 'prices/off' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const doc = await readPrices(env);
    const off = !!(body && body.allOff);
    /* المفتاح الكبير علم واحد على الموقع كله، مش كتابة على كل صف: القيم وحالة
       كل صف بتفضل زي ما هي، والقفل بيمنع عرضها في كل مكان. لما يفتح، كل صف
       بيرجع لحالته هو - مش كله مفتوح. */
    doc.allOff = off;
    await env.CATALOGUE_KV.put('prices:v1', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), handles: doc.handles || {}, allOff: off }));
    const changed = Object.keys(doc.handles || {}).filter(function (k) { return String((doc.handles[k] || {}).v || '').trim(); }).length;
    return jsonResp({ ok: true, allOff: off, count: changed, prices: doc.handles || {} });
  }
  if (path === 'prices/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const handle = String((body && body.handle) || '').trim();
    if (!handle) return jsonResp({ ok: false, error: 'مفيش موديل' }, 400);
    const doc = await readPrices(env);
    const all = doc.handles || {};
    all[handle] = { v: String((body && body.value) || '').trim().slice(0, 60), show: (body && body.show) !== false };
    await env.CATALOGUE_KV.put('prices:v1', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), handles: all }));
    return jsonResp({ ok: true, prices: all });
  }

  /* فهرس الموقع: كل قسم حقيقي على الموقع في صف واحد، والصف بيفتح الشاشة اللي
     بتعدّله. اللي مفيش له شاشة بيقول كده بالكلام - مفيش زرار بيفتح شاشة فاضية. */
  if (path === 'index' && method === 'GET') {
    const sec = await readSections(env);
    const rows = [
      { name: 'الرئيسية', path: '/', state: 'شغّال', go: 'home', edit: 'أقسام الرئيسية' },
      { name: 'الكتالوج - كل الموديلات', path: '/models', state: 'شغّال', go: 'cars', edit: 'العربيات' },
      { name: 'الماركات', path: '/brands', state: 'شغّال', go: 'brands', edit: 'الماركات' },
      { name: 'العربيات الكهربائية', path: '/electric', state: 'شغّال', go: 'featured', edit: 'الأكثر مبيعاً' },
      { name: 'سابقة الأعمال', path: '/work', state: 'شغّال', go: 'gallery', edit: 'سابقة الأعمال' },
      { name: 'الضمان', path: '/warranty', state: 'شغّال', go: 'warranty', edit: 'سجل الضمان' },
      { name: 'الأسئلة الشائعة', path: '/#faq', state: 'شغّال', go: 'faq', edit: 'الأسئلة الشائعة' },
      { name: 'آراء العملاء', path: '/#reviews', state: 'شغّال', go: 'reviews', edit: 'التقييمات' },
      { name: 'البانرات', path: '/', state: 'شغّال', go: 'banners', edit: 'البانرات' },
      { name: 'ألوان الموقع', path: '/', state: 'شغّال', go: 'theme', edit: 'ألوان الموقع' },
      { name: 'الخطوط', path: '/', state: 'شغّال', go: 'fonts', edit: 'الخطوط' },
      { name: 'الأرقام والعدّاد', path: '/', state: 'شغّال', go: 'numbers', edit: 'الأرقام' },
      { name: 'الخامات', path: '/material', state: 'شغّال', go: '', edit: '' },
      { name: 'البحث', path: '/search', state: 'شغّال', go: '', edit: '' },
      { name: 'الجراج', path: '/garage', state: 'شغّال', go: '', edit: '' },
      { name: 'الأدلة', path: '/guides', state: 'شغّال', go: '', edit: '' },
      { name: 'الخصوصية والشروط', path: '/privacy', state: 'شغّال', go: '', edit: '' },
      { name: 'كروت المشاركة', path: '/credits', state: 'شغّال', go: '', edit: '' }
    ];
    for (const x of (sec.items || [])) {
      rows.push({
        name: x.titleAr || x.slug,
        path: '/' + x.slug,
        state: x.on ? (sectionHasContent(x) ? 'شغّال' : 'مقفول - مفيهوش محتوى') : 'مقفول',
        go: 'sections', edit: 'الأقسام', slug: x.slug
      });
    }
    return jsonResp({ ok: true, rows: rows });
  }

  /* ---------- الأقسام ---------- */
  if (path === 'sections' && method === 'GET') {
    const doc = await readSections(env);
    return jsonResp({ ok: true, items: doc.items || [], live: liveSections(doc).map(function (x) { return x.slug; }) });
  }
  if (path === 'sections/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const it = (body && body.item) || {};
    const doc = await readSections(env);
    const items = doc.items || [];
    const slug = String(it.slug || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
    if (!slug) return jsonResp({ ok: false, error: 'اكتب اسم اللينك بالإنجليزي (حروف وأرقام وشرطات)' }, 400);
    if (RESERVED_PATHS.indexOf(slug) > -1) return jsonResp({ ok: false, error: 'الاسم ده محجوز للموقع. اختار اسم تاني.' }, 400);
    const clash = items.filter(function (x) { return x.slug === slug && x.id !== it.id; })[0];
    if (clash) return jsonResp({ ok: false, error: 'في قسم تاني بنفس اللينك ده' }, 400);
    const titleAr = String(it.titleAr || '').trim().slice(0, 120);
    if (!titleAr) return jsonResp({ ok: false, error: 'العنوان العربي مطلوب' }, 400);
    const b = it.body || {};
    const rec = {
      id: String(it.id || ('s' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6))),
      slug: slug,
      titleAr: titleAr,
      titleEn: String(it.titleEn || '').trim().slice(0, 120),
      order: Number(it.order) || (items.length + 1),
      on: !!it.on,
      wa: it.wa !== false,
      price: String(it.price || '').trim().slice(0, 60),
      showPrice: it.showPrice !== false,
      items: (it.items || []).map(function (x, k) {
        return {
          id: String(x.id || ('i' + k + Math.random().toString(36).slice(2, 5))),
          titleAr: String(x.titleAr || '').slice(0, 120),
          titleEn: String(x.titleEn || '').slice(0, 120),
          lineAr: String(x.lineAr || '').slice(0, 300),
          lineEn: String(x.lineEn || '').slice(0, 300),
          image: String(x.image || ''),
          slug: String(x.slug || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || String(x.id || ('it' + k)),
          price: String(x.price || '').trim().slice(0, 60),
          showPrice: x.showPrice !== false
        };
      }).filter(function (x) { return x.titleAr || x.titleEn || x.image; }).slice(0, 40),
      body: {
        textAr: String(b.textAr || '').slice(0, 4000),
        textEn: String(b.textEn || '').slice(0, 4000),
        images: (b.images || []).map(String).slice(0, 8)
      },
      at: new Date().toISOString()
    };
    if (rec.on && !sectionHasContent(rec)) return jsonResp({ ok: false, error: 'القسم مفيهوش نص ولا صورة، فمش هينفع يتشغّل - القسم الفاضي مش بيظهر في القائمة' }, 400);
    const next = items.filter(function (x) { return x.id !== rec.id; });
    next.push(rec);
    doc.version = 1; doc.items = next;
    await env.CATALOGUE_KV.put('sections:v1', JSON.stringify(doc));
    return jsonResp({ ok: true, item: rec, items: next });
  }
  if (path === 'sections/delete' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const doc = await readSections(env);
    doc.items = (doc.items || []).filter(function (x) { return x.id !== String((body && body.id) || ''); });
    await env.CATALOGUE_KV.put('sections:v1', JSON.stringify(doc));
    return jsonResp({ ok: true, items: doc.items });
  }
  if (path === 'sections/order' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const ids = (body && body.ids) || [];
    const doc = await readSections(env);
    const pos = {};
    ids.forEach(function (id, i) { pos[id] = i + 1; });
    doc.items = (doc.items || []).map(function (x) { return pos[x.id] ? Object.assign({}, x, { order: pos[x.id] }) : x; });
    await env.CATALOGUE_KV.put('sections:v1', JSON.stringify(doc));
    return jsonResp({ ok: true, items: doc.items });
  }

  /* ---------- البانرات ---------- */
  if (path === 'banners' && method === 'GET') {
    const doc = await readBanners(env);
    return jsonResp({ ok: true, positions: BANNER_POSITIONS, pages: BANNER_PAGES, allOff: !!doc.allOff, items: doc.items || [] });
  }
  if (path === 'banners/save' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const it = body && body.item ? body.item : {};
    const doc = await readBanners(env);
    const items = doc.items || [];
    const pos = String(it.pos || '');
    if (!BANNER_POSITIONS.some(function (p) { return p.id === pos; })) return jsonResp({ ok: false, error: 'اختار مكان البانر' }, 400);
    const file = String(it.file || '');
    if (!file) return jsonResp({ ok: false, error: 'ارفع صورة البانر الأول' }, 400);
    const link = String(it.link || '').trim();
    if (link && !/^https?:\/\//i.test(link) && link.charAt(0) !== '/') return jsonResp({ ok: false, error: 'اللينك لازم يبدأ بـ https:// أو /' }, 400);
    const sc = it.scope || { type: 'all' };
    const scope = { type: ['all', 'one', 'some'].indexOf(sc.type) > -1 ? sc.type : 'all' };
    if (scope.type === 'one') { if (!sc.page) return jsonResp({ ok: false, error: 'اختار الصفحة' }, 400); scope.page = String(sc.page); }
    if (scope.type === 'some') {
      const pages = (sc.pages || []).map(String).filter(function (p) { return BANNER_PAGES.some(function (x) { return x[0] === p; }); });
      if (!pages.length) return jsonResp({ ok: false, error: 'اختار صفحة واحدة على الأقل' }, 400);
      scope.pages = pages;
    }
    const on = !!it.on;
    const id = String(it.id || ('b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)));
    const prev = items.filter(function (x) { return x.id === id; })[0];
    const rec = {
      id: id, title: String(it.title || '').slice(0, 80), file: file, poster: String(it.poster || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 80), link: link, pos: pos, scope: scope, on: on,
      crop: { x: Math.max(0, Math.min(100, Number(it.crop && it.crop.x) || 50)), y: Math.max(0, Math.min(100, Number(it.crop && it.crop.y) || 50)) },
      at: (prev && prev.at) || new Date().toISOString(),
      onAt: on ? ((prev && prev.on) ? prev.onAt : new Date().toISOString()) : null
    };
    const next = items.filter(function (x) { return x.id !== id; });
    next.push(rec);
    doc.version = 1; doc.items = next;
    await env.CATALOGUE_KV.put('banners:v1', JSON.stringify(doc));
    return jsonResp({ ok: true, item: rec, items: next, allOff: !!doc.allOff });
  }
  if (path === 'banners/delete' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const id = String((body && body.id) || '');
    const doc = await readBanners(env);
    doc.items = (doc.items || []).filter(function (x) { return x.id !== id; });
    await env.CATALOGUE_KV.put('banners:v1', JSON.stringify(doc));
    return jsonResp({ ok: true, items: doc.items, allOff: !!doc.allOff });
  }
  if (path === 'banners/off' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const doc = await readBanners(env);
    doc.allOff = !!(body && body.allOff);
    await env.CATALOGUE_KV.put('banners:v1', JSON.stringify(doc));
    return jsonResp({ ok: true, allOff: doc.allOff });
  }

  if (path === 'numbers' && method === 'GET') {
    const cat = await assetJson(env, request, '/assets/data/catalogue.json').catch(function () { return null; });
    const manDoc = await assetJson(env, request, '/assets/data/pages-manifest.json').catch(function () { return null; });
    let catalogue = 0;
    ((cat && cat.brands) || []).forEach(function (b) { catalogue += (b.models || []).length; });
    const plated = manDoc && manDoc.pages ? manDoc.pages.length : null;
    const live = await readLive(env).catch(function () { return { models: [] }; });
    const panelRows = (live.models || []).length;
    let warranty = null;
    try { warranty = (await warrantyList(env)).length; } catch (e) { warranty = null; }
    let views = null, viewsError = null;
    if (!env.VIEWS) {
      viewsError = 'العدّاد مش مربوط على السيرفر';
    } else {
      try {
        const stub = env.VIEWS.get(env.VIEWS.idFromName('v1'));
        const d = await stub.fetch('https://views/days?n=30').then(function (r) { return r.json(); });
        const days = (d && d.days) || [];
        const sum = function (n) {
          const tail = days.slice(-n);
          return {
            days: tail.length,
            opens: tail.reduce(function (a, x) { return a + (x.opens || 0); }, 0),
            taps: tail.reduce(function (a, x) { return a + (x.taps || 0); }, 0)
          };
        };
        views = { week: sum(7), month: sum(30), busiest: (d && d.busiest) || null };
      } catch (e) { viewsError = 'العدّاد مش راضي يرد دلوقتي'; }
    }
    return jsonResp({
      ok: true,
      models: { catalogue: catalogue, plated: plated, panel: panelRows },
      warranty: warranty,
      views: views,
      viewsError: viewsError,
      publish: { count: Number(await env.CATALOGUE_KV.get('admin:publish:count')) || 0, last: await kvJson(env, 'admin:publish:last').catch(function () { return null; }) },
      day: utcDay()
    });
  }

  if (path === 'quota' && method === 'GET') {
    if (!env.VIEWS) return jsonResp({ ok: false, error: 'العدّاد مش مربوط على السيرفر' }, 503);
    const day = utcDay();
    let opens = 0, last = null, busiestViews = null, days = [], tapsToday = 0, tapsWindow = 0, usage = { worker: 0, kv_read: 0, kv_write: 0 }, busiestUsage = null;
    let sources = { facebook: 0, google: 0, ads: 0, whatsapp: 0, hosts: [] };
    let yesterday = { opens: 0, taps: 0 }, week = { days: 0, opens: 0, taps: 0 }, allTime = { opens: 0, taps: 0, firstDay: null };
    let topOpens = [], topTaps = [];
    let todayKnown = false;
    try {
      const stub = env.VIEWS.get(env.VIEWS.idFromName('v1'));
      /* كل قراية لوحدها: لو واحدة فيهم وقعت، الباقي بيتعرض بدل ما الكارت يفضى. */
      const ask = (u) => stub.fetch(u).then((r) => r.json()).catch(function () { return null; });
      const [d1, d2, d3, d4, d5, d6] = await Promise.all([
        ask('https://views/day?d=' + day), ask('https://views/days?n=14'), ask('https://views/usage?d=' + day),
        ask('https://views/top?days=7'), ask('https://views/top-taps?days=7'), ask('https://views/total')]);
      if (!d1 && !d2) return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502);
      /* لو قراية النهاردة لوحدها وقعت، الكارت بيقول مش عارف — مش صفر. */
      todayKnown = !!d1;
      opens = (d1 && d1.opens) || 0; last = (d1 && d1.last) || null; tapsToday = (d1 && d1.taps) || 0;
      sources = (d1 && d1.sources) || sources;
      /* النهاردة/امبارح/الأسبوع/من الأول: التواريخ بتتحسب هنا بـ UTC، مش في المتصفح. */
      const dayKey = function (back) { return new Date(Date.now() - back * 864e5).toISOString().slice(0, 10); };
      const byDay = {};
      ((d2 && d2.days) || []).forEach(function (x) { byDay[x.day] = x; });
      const y = byDay[dayKey(1)];
      yesterday = { day: dayKey(1), opens: (y && y.opens) || 0, taps: (y && y.taps) || 0 };
      let wOpens = 0, wTaps = 0;
      ((d2 && d2.days) || []).slice(-7).forEach(function (x) { wOpens += x.opens || 0; wTaps += x.taps || 0; });
      week = { days: Math.min(7, ((d2 && d2.days) || []).length), opens: wOpens, taps: wTaps };
      allTime = { opens: (d6 && d6.opens) || 0, taps: (d6 && d6.taps) || 0, firstDay: (d6 && d6.firstDay) || null };
      topOpens = ((d4 && d4.rows) || []).slice(0, 10);
      topTaps = ((d5 && d5.rows) || []).filter(function (r) { return (r.brand || '') !== '' || (r.model || '') !== ''; }).slice(0, 10);
      /* الاسم العربي للعربية، عشان القوايم تتقري مش تتحل بالهاندل. */
      try {
        const cat = await assetJson(env, request, '/assets/data/catalogue.json');
        const names = {};
        ((cat && cat.brands) || []).forEach(function (bb) {
          (bb.models || []).forEach(function (mm) { names[bb.id + '/' + mm.id] = { ar: mm.ar || mm.name, brand: bb.ar || bb.name }; });
        });
        const lab = function (row) {
          const hit = names[row.brand + '/' + row.model];
          return hit ? (hit.brand + ' ' + hit.ar) : (row.brand + ' / ' + row.model);
        };
        topOpens = topOpens.map(function (r) { return { n: r.n, label: lab(r) }; });
        topTaps = topTaps.map(function (r) { return { n: r.n, label: lab(r) }; });
      } catch (e) {
        topOpens = topOpens.map(function (r) { return { n: r.n, label: r.brand + ' / ' + r.model }; });
        topTaps = topTaps.map(function (r) { return { n: r.n, label: r.brand + ' / ' + r.model }; });
      }
      tapsWindow = (d2 && d2.tapsTotal) || 0;
      days = (d2 && d2.days) || []; busiestViews = (d2 && d2.busiest) || null;
      usage = { worker: (d3 && d3.worker) || 0, kv_read: (d3 && d3.kv_read) || 0, kv_write: (d3 && d3.kv_write) || 0 };
      busiestUsage = (d3 && d3.busiest) || null;
    } catch (e) {
      return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502);
    }
    return jsonResp({ ok: true, day: day, opens: opens, taps: tapsToday, tapsWindow: tapsWindow, last: last, days: days, busiestViews: busiestViews, sources: sources,
      yesterday: yesterday, week: week, allTime: allTime, topOpens: topOpens, topTaps: topTaps, todayKnown: todayKnown,
      usage: usage, busiestUsage: busiestUsage, limits: LIMITS, perView: PER_VIEW });
  }

  /* شكل الزيارات في يوم: كام صفحة مختلفة وكام مرة. قراءة بس. */
  if (path === 'day-rows' && method === 'GET') {
    if (!env.VIEWS) return jsonResp({ ok: false, error: 'العدّاد مش مربوط على السيرفر' }, 503);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(url.searchParams.get('d') || '')) ? String(url.searchParams.get('d')) : utcDay();
    try {
      const r = await env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch('https://views/day-rows?d=' + d);
      const j = await r.json();
      return jsonResp({ ok: true, day: j.day, total: j.total, pages: j.pages, rows: j.rows });
    } catch (e) { return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502); }
  }

  /* مسح نقرات يوم واحد. للتنضيف بس: الصفوف اللي كتبناها إحنا وقت التجربة.
     مش بيلمس الفتحات، وبيتحادد باليوم، ومحتاج نفس صلاحية قراية العدّاد. */
  if (path === 'taps/clear' && method === 'POST') {
    if (!env.VIEWS) return jsonResp({ ok: false, error: 'العدّاد مش مربوط على السيرفر' }, 503);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(url.searchParams.get('d') || '')) ? String(url.searchParams.get('d')) : utcDay();
    try {
      const r = await env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch('https://views/taps-clear?d=' + d, { method: 'POST' });
      const j = await r.json();
      return jsonResp({ ok: true, day: d, cleared: j && j.cleared });
    } catch (e) { return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502); }
  }

  /* قراءة العدّاد. بتتنادى من اللوحة بس، ورا الجلسة. */
  if (path === 'views' && method === 'GET') {
    if (!env.VIEWS) return jsonResp({ ok: false, error: 'العدّاد مش مربوط على السيرفر' }, 503);
    const days = url.searchParams.get('days') === '30' ? 30 : 7;
    let data = null;
    try {
      const r = await env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch('https://views/top?days=' + days);
      data = await r.json();
    } catch (e) {
      return jsonResp({ ok: false, error: 'العدّاد مش راضي يرد دلوقتي' }, 502);
    }
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const names = {};
    ((cat && cat.brands) || []).forEach(function (b) {
      (b.models || []).forEach(function (mm) { names[b.id + '/' + mm.id] = { ar: mm.ar || mm.name, brand: b.ar || b.name }; });
    });
    const rows = (data.rows || []).map(function (row) {
      const hit = names[row.brand + '/' + row.model];
      return { brand: row.brand, model: row.model, n: row.n, label: hit ? hit.ar : row.brand + ' / ' + row.model, known: !!hit };
    });
    return jsonResp({ ok: true, days: data.days, since: data.since, total: data.total, last: data.last || null, rows: rows });
  }

  /* ---- السلايدر ---- */
  if (path === 'slides' && method === 'GET') {
    const shipped = await readShippedSlides(env, request);
    const pubSlides = await publishedArea(env, 'slides');
    let published = null;
    if (Array.isArray(pubSlides)) {
      const pv = validateSlides(pubSlides);
      if (pv.ok) published = pv.slides;
    }
    /* اللي على الموقع فعلاً: المنشور من اللوحة، وإلا الملف. */
    const effective = published || shipped;
    const draftDoc = await kvJson(env, 'slides:draft');
    let draft = null;
    if (draftDoc && draftDoc.slides) {
      const v = validateSlides(draftDoc.slides);
      if (v.ok) draft = v.slides;
    }
    const differs = !!draft && JSON.stringify(draft) !== JSON.stringify(effective);
    return jsonResp({
      ok: true,
      slides: draft || effective,
      shipped: shipped,
      published: published,
      draft: draft,
      hasDraft: !!draft,
      differs: differs,
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      kinds: SLIDE_KINDS,
      max: MAX_SLIDES,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'slides/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const v = validateSlides(body.slides);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { slides: v.slides, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('slides:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, slides: v.slides, updatedAt: doc.updatedAt });
  }

  if (path === 'slides/reset' && method === 'POST') {
    const shipped = await readShippedSlides(env, request);
    const pubSlides = await publishedArea(env, 'slides');
    const pv = Array.isArray(pubSlides) ? validateSlides(pubSlides) : { ok: false };
    /* «رجّع الشرائح المنشورة» يعني اللي على الموقع، مش اللي في الريبو. */
    const live = pv.ok ? pv.slides : shipped;
    if (!live.length) return jsonResp({ ok: false, error: 'مفيش شرائح منشورة أقراها' }, 503);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { slides: live, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('slides:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, slides: live, updatedAt: doc.updatedAt });
  }

  if (path === 'slides/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('slides:draft');
    return jsonResp({ ok: true });
  }

  /* النشر: كوميت واحد فيه slides.json و index.html اللي اتولد منه، مع أي صور
     جديدة اترفعت من اللوحة. الصفحة نفسها ما بتتغيرش غير بالكوميت ده. */
  if (path === 'slides/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let slides = null;
    if (body && Array.isArray(body.slides)) {
      const v = validateSlides(body.slides);
      if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
      slides = v.slides;
    } else {
      const draftDoc = await kvJson(env, 'slides:draft');
      const v = validateSlides(draftDoc && draftDoc.slides ? draftDoc.slides : []);
      if (!v.ok) return jsonResp({ ok: false, error: 'مفيش شرائح في المسودة تنشرها' }, 400);
      slides = v.slides;
    }
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const pageRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
    const pageHtml = await pageRes.text();
    const nextHtml = replaceSlider(pageHtml, slides);
    if (nextHtml === null) return jsonResp({ ok: false, error: 'مش لاقي قسم السلايدر في الصفحة' }, 500);
    /* الصور والكلام بيتنشروا في التخزين الأول: الصفحة بتتولد منهم وقت الطلب،
       فالتغيير بيبان على الموقع في نفس اللحظة. الكوميت مرآة للديبلوي. */
    await writePublished(env, { slides: slides }, { slides: await baseHash(docContent(await assetJson(env, request, '/assets/data/slides.json'))) });
    /* النسخة اللي اترسمت بنجاح هي اللي الموقع بيخدمها لو حصلت مشكلة بعد كده. */
    try { await env.CATALOGUE_KV.put(HOME_LASTGOOD, nextHtml); } catch (e) {}
    const doc = {
      version: 1,
      note: 'شرائح السلايدر اللي فوق في الرئيسية، بالترتيب. الملف ده هو المصدر، و index.html بيتولد منه.',
      updated: new Date().toISOString(),
      slides: slides
    };
    const files = [
      { path: 'assets/data/slides.json', content: JSON.stringify(doc, null, 2) + '\n' },
      { path: 'index.html', content: nextHtml }
    ];
    /* صور اترفعت من اللوحة ولسه في التخزين: بتتحط في الريبو في نفس الكوميت */
    const seen = {};
    for (const sl of slides) {
      for (const p of [sl.img, sl.imgD]) {
        if (!p || seen[p]) continue;
        seen[p] = 1;
        const base = p.split('/').pop();
        if (!/^admin-/.test(base)) continue;
        const buf = await env.CATALOGUE_KV.get('img:' + base, 'arrayBuffer');
        if (!buf) {
          /* الصورة ممكن تكون اتنشرت قبل كده وبقت في الريبو: الكوميت مش محتاجها
             تاني، وما يصحّش إن إعادة النشر تفشل عشان التخزين مابقاش فيه نسخة. */
          if (await assetExists(env, request, p)) continue;
          return jsonResp({ ok: false, error: 'صورة ' + base + ' مش موجودة، ارفعها تاني' }, 400);
        }
        files.push({ path: p, content: new Uint8Array(buf) });
      }
    }
    let commit = null, commitError = null;
    try { commit = await commitFiles(env, 'InShield admin: السلايدر من اللوحة', files); }
    catch (e) {
      /* الشرائح اتنشرت في التخزين خلاص، فالكوميت هنا مرآة: فشله ما بيوقفش النشر. */
      console.error('slides publish commit failed: ' + String((e && e.message) || e));
      commitError = String((e && e.message) || e);
    }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('slides:draft');
    return jsonResp({ ok: true, publishCount: await bumpPublish(env, 'slides'), commit: commit, commitError: commitError, slides: slides, publishedAt: doc.updated });
  }

  /* ---- الأسئلة الشائعة ----
     نفس شكل السلايدر: مسودة في التخزين، ونشر بيكتب في الـoverlay اللي الصفحة
     بتتولد منه وقت الطلب، وبعده كوميت مرآة. القراءة بتقرا المنشور الأول عشان
     بعد النشر اللوحة تعرض اللي اتنشر مش اللي في الملف. */
  if (path === 'faq' && method === 'GET') {
    const shipped = await readShippedFaq(env, request);
    const pubItems = await publishedArea(env, 'faq');
    let published = null;
    if (Array.isArray(pubItems)) {
      const pv = validateFaq(pubItems);
      if (pv.ok) published = pv.items;
    }
    const effective = published || shipped;
    const draftDoc = await kvJson(env, 'faq:draft');
    let draft = null;
    if (draftDoc && Array.isArray(draftDoc.items)) {
      const v = validateFaq(draftDoc.items);
      if (v.ok) draft = v.items;
    }
    const differs = !!draft && JSON.stringify(draft) !== JSON.stringify(effective);
    return jsonResp({
      ok: true,
      items: draft || effective,
      shipped: shipped,
      published: published,
      draft: draft,
      hasDraft: !!draft,
      differs: differs,
      max: MAX_FAQ,
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'faq/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    const v = validateFaq(body.items);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { items: v.items, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('faq:draft', JSON.stringify(doc));
    const shipped = await readShippedFaq(env, request);
    const differs = JSON.stringify(v.items) !== JSON.stringify(shipped);
    return jsonResp({ ok: true, items: v.items, updatedAt: doc.updatedAt, differs: differs });
  }

  /* الرجوع بيرجّع اللي على الموقع فعلاً (المنشور)، مش اللي في الريبو. */
  if (path === 'faq/reset' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const pubItems = await publishedArea(env, 'faq');
    let live = null;
    if (Array.isArray(pubItems)) {
      const pv = validateFaq(pubItems);
      if (pv.ok) live = pv.items;
    }
    const items = live || (await readShippedFaq(env, request));
    const doc = { items: items, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('faq:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, items: items, updatedAt: doc.updatedAt });
  }

  if (path === 'faq/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('faq:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'faq/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let items = null;
    if (body && Array.isArray(body.items)) {
      const v = validateFaq(body.items);
      if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
      items = v.items;
    } else {
      const draftDoc = await kvJson(env, 'faq:draft');
      const v = validateFaq(draftDoc && draftDoc.items ? draftDoc.items : []);
      if (!v.ok) return jsonResp({ ok: false, error: 'مفيش أسئلة في المسودة تنشرها' }, 400);
      items = v.items;
    }
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const pageRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
    const pageHtml = await pageRes.text();
    const nextHtml = replaceFaq(pageHtml, items);
    if (nextHtml === null) return jsonResp({ ok: false, error: 'مش لاقي قسم الأسئلة في الصفحة' }, 500);
    await writePublished(env, { faq: items }, { faq: await baseHash(docContent(await assetJson(env, request, '/assets/data/faq.json'))) });
    /* المسودة بتتشال بعد النشر، وإلا اللوحة تفضل تقول «فيه مسودة» على حاجة
       هي هي اللي على الموقع. */
    await env.CATALOGUE_KV.delete('faq:draft');
    try { await env.CATALOGUE_KV.put(HOME_LASTGOOD, nextHtml); } catch (e) {}
    const doc = {
      version: 1,
      note: 'أسئلة الصفحة الرئيسية. الكلام ده كلامه هو، بيتعدل من /admin، والصف الفاضي ما بيتحفظش.',
      updated: new Date().toISOString(),
      items: items
    };
    let commit = null, commitError = null;
    if (env.GITHUB_TOKEN) {
      try {
        commit = await commitFiles(env, 'InShield admin: أسئلة الصفحة الرئيسية من اللوحة', [
          { path: 'assets/data/faq.json', content: JSON.stringify(doc, null, 2) + '\n' },
          { path: 'index.html', content: nextHtml }
        ]);
      } catch (e) {
        commitError = String((e && e.message) || e);
      }
    } else {
      commitError = 'توكن GitHub مش متظبط، فالنسخة في الريبو ما اتكتبتش';
    }
    return jsonResp({ ok: true, publishCount: await bumpPublish(env, 'gallery'), commit: commit, commitError: commitError, items: items, publishedAt: doc.updated });
  }

  /* ---- الماركات ----
     ٨٤ ماركة، كل واحدة باسم عربي واسم لاتيني، وعلامة في brand-logos.json.
     التعديل هنا: الاسمين، والترتيب، والعلامة. الـid ما بيتغيرش أبداً — المسارات
     وصفحات الموديلات بتشاور عليه، فتغييره بيكسر الموقع. */
  if (path === 'brands' && method === 'GET') {
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const shipped = shippedBrands(cat);
    const ids = shipped.map((b) => b.id);
    const pub = await readPublished(env);
    let published = null;
    if (pub && pub.brands) {
      const pv = validateBrands(pub.brands, ids);
      if (pv.ok) published = { names: pv.names, order: pv.order };
    }
    /* العلامات: الأصلية من الملف، والمنشورة فوقها، والمسودة فوق الاتنين. */
    const origMarks = {};
    const logoDoc = await assetJson(env, request, '/assets/data/brand-logos.json');
    for (const id of Object.keys((logoDoc && logoDoc.brands) || {})) {
      const row = logoDoc.brands[id];
      if (row && row.file) origMarks[id] = String(row.file);
    }
    const liveMarks = Object.assign({}, origMarks);
    if (pub && pub.brandMarks) {
      const mv = validateMarks(pub.brandMarks);
      if (mv.ok) for (const id of Object.keys(mv.marks)) if (mv.marks[id]) liveMarks[id] = mv.marks[id];
    }
    const liveRows = shipped.map((b) => ({ id: b.id, ar: b.ar, name: b.name }));
    if (published) applyBrands({ brands: liveRows }, published);
    const draftDoc = await kvJson(env, 'brands:draft');
    let draft = null;
    if (draftDoc) {
      const dv = validateBrands({ names: draftDoc.names, order: draftDoc.order }, ids);
      if (dv.ok) draft = { names: dv.names, order: dv.order };
    }
    const dmv = validateMarks((draftDoc && draftDoc.marks) || {});
    const draftMarks = dmv.ok ? dmv.marks : {};
    const rows = liveRows.map((b) => ({ id: b.id, ar: b.ar, name: b.name }));
    if (draft) applyBrands({ brands: rows }, draft);
    const marks = Object.assign({}, liveMarks);
    for (const id of Object.keys(draftMarks)) {
      if (draftMarks[id] === null) { if (origMarks[id]) marks[id] = origMarks[id]; else delete marks[id]; }
      else marks[id] = draftMarks[id];
    }
    const sig = (r, m) => JSON.stringify({ rows: r, marks: m });
    return jsonResp({
      ok: true,
      rows: rows,
      live: liveRows,
      shipped: shipped,
      marks: marks,
      origMarks: origMarks,
      liveMarks: liveMarks,
      hasDraft: !!draftDoc,
      differs: sig(rows, marks) !== sig(liveRows, liveMarks),
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      maxName: MAX_BRAND_NAME,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  /* تشغيل النسخة الاحتياطية بالإيد. نفس اللي الكرون بيعمله، والزرار ده موجود
     عشان تتأكد إنها شغالة من غير ما تستنى ٦ ساعات. */
  /* ---- سجل الضمان ---- */
  /* بيانات عملا: بتتخزن في التخزين بس (warranty:v1). مفيش كوميت في الريبو
     العام ومفيش نسخة على فرع backup - الاتنين عامّين. النسخة اللي عنده هي
     الشيت اللي بينزّله من هنا. */
  if (path === 'warranty' && method === 'GET') {
    const items = await warrantyList(env);
    /* نفس بيانات الشهادة بتتحسب هنا مرة واحدة، عشان زرار الـPDF في اللوحة
       يبقى عنده كل حاجة جاهزة وقت الضغط - مفيش انتظار جوه الضغطة. */
    /* تثبيت أرقام السجلات القديمة مرة واحدة، على أول قراءة من اللوحة. */
    const numbered = await warrantyNumberOnce(env, items).catch(function () { return null; });
    const withPdf = await Promise.all(items.map(async function (x) {
      /* الرقم بيتعرض في اللوحة زي ما هو على الشهادة: المحفوظ لو موجود،
         وإلا الرقم القديم المحسوب - نفس الرقم اللي اطبع. */
      const num = warrantyNum(x);
      const cert = '/api/cert.pdf?id=' + encodeURIComponent(String(x.id || '')) + '&t=' + (await certToken(env, String(x.id || '')));
      try { return Object.assign({}, x, { num: num, cert: cert, pdf: warrantyPdfData(x) }); }
      catch (e) { return Object.assign({}, x, { num: num, cert: cert }); }
    }));
    /* تسخين الملفات في الخلفية: اللي بيفتح اللوحة بيجهّز ملفات الشهادات
       مرة واحدة، فالتحميل بعد كده ما بيستناش الرسم. */
    if (ctx && ctx.waitUntil) { try { ctx.waitUntil(warmCerts(env, items)); } catch (e) {} }
    return jsonResp({ ok: true, items: withPdf, count: withPdf.length, numbered: numbered });
  }
  /* شهادة ضمان لسجل واحد: صفحة جاهزة للطباعة/الحفظ PDF، فيها بيانات السجل
     ده بس - الاسم والتليفون واللوحة والعربية والقطع - ومفيش أي حاجة تانية:
     لا ملاحظات داخلية، ولا سجل تاني، ولا أرقام إدارية. */
  if (path === 'warranty/cert' && method === 'GET') {
    const certTok = await certToken(env, String(url.searchParams.get('id') || ''));
    const id = String(url.searchParams.get('id') || '');
    const items = await warrantyList(env);
    const rec = items.filter(function (x) { return String(x.id) === id; })[0];
    if (!rec) return new Response(plainPage('مش موجود', 'السجل مش موجود', ''), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    return new Response(warrantyCertPage(rec, url.origin, certTok), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
  }

  /* الصورة اللي المتصفح رسمها بترجع هنا وتتخزن، واللينك بيخدم الـPDF منها. */
  if (path === 'cert-data' && method === 'GET') {
    const id = String(url.searchParams.get('id') || '');
    const items = await warrantyList(env);
    const rec = items.filter(function (x) { return String(x.id) === id; })[0];
    if (!rec) return jsonResp({ ok: false, error: 'السجل مش موجود' }, 404);
    const num = warrantyNum(rec), left = warrantyLeft(rec);
    const chips = String(rec.pieces == null ? '' : rec.pieces).split(/[،,\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
    return jsonResp({ ok: true, token: await certToken(env, id), data: certPdfData(rec, num, '', chips, left) });
  }
  if (path === 'cert-image' && method === 'POST') {
    const id = String(url.searchParams.get('id') || '');
    const items = await warrantyList(env);
    if (!items.some(function (x) { return String(x.id) === id; })) return jsonResp({ ok: false, error: 'السجل مش موجود' }, 404);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const b64 = String((body && body.jpeg) || '');
    if (b64.length < 1000) return jsonResp({ ok: false, error: 'الصورة مش صالحة' }, 400);
    let bytes;
    try { bytes = Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); }); }
    catch (e) { return jsonResp({ ok: false, error: 'الصورة مش صالحة' }, 400); }
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return jsonResp({ ok: false, error: 'الصورة مش JPEG' }, 415);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    await env.CATALOGUE_KV.put('certimg:v1:' + id, bytes);
    return jsonResp({ ok: true, bytes: bytes.length });
  }

  if (path === 'warranty/save' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const clean = warrantyClean(body && body.item);
    delete clean.num;
    /* اللي لازم فعلاً: مين العميل وإيه عربيته. رقم اللوحة والقطع بيتسابوا
       فاضيين لو مش معروفين - فورم بيرفض سجل عشان خانة مش معروفة بيخلي الناس
       تكتب أي حاجة فيها. */
    const missing = ['name', 'phone', 'model'].filter(function (k) { return !clean[k]; });
    if (missing.length) return jsonResp({ ok: false, error: 'ناقص: ' + missing.join('، ') }, 400);
    const items = await warrantyList(env);
    const id = String((body && body.id) || '').trim();
    const now = new Date();
    /* تاريخ التركيب: الضمان بيبدأ من يوم الفك، مش من يوم ما حد كتب السجل.
       اللوحة بتبعت اليوم اللي اتركب فيه، ولو مش موجود بناخد اللحظة دي.
       تاريخ في المستقبل أو مش مقروء بيترفض وبنرجع للنهارده. */
    let at = now.toISOString();
    let atGiven = '';
    const atRaw = String((body && body.at) || '').trim();
    if (atRaw) {
      const d = new Date(atRaw);
      if (!isNaN(d.getTime()) && d.getTime() <= now.getTime()) { at = d.toISOString(); atGiven = at; }
    }
    let out = null;
    if (id) {
      const i = items.findIndex(function (x) { return x.id === id; });
      if (i < 0) return jsonResp({ ok: false, error: 'السجل مش موجود' }, 404);
      /* الرقم المحفوظ بيفضل زي ما هو - التعديل مبيغيّرش رقم ضمان اتطبع. */
      items[i] = Object.assign({}, items[i], clean, { updatedAt: at });
      /* تاريخ التركيب بيتغير بس لما اللوحة تبعته. التعديل اللي مش بيلمسه
         بيسيب اليوم اللي اتركب فيه زي ما هو - الضمان بيتحسب منه. */
      if (atGiven) items[i].at = atGiven;
      if (!/^\d{6}$/.test(String(items[i].num || ''))) items[i].num = warrantyNum(items[i]);
      out = items[i];
    } else {
      /* سجل جديد: رقم متسلسل من السجل نفسه، مش من إدخال اليد. */
      const num = await warrantyNextNum(env, items);
      out = Object.assign({ id: 'w' + Date.now().toString(36), at: at, num: num }, clean);
      out.num = num;
      items.unshift(out);
    }
    await env.CATALOGUE_KV.put(WARRANTY_KEY, JSON.stringify({ version: 1, updatedAt: at, items: items }));
    /* النسخة الخارجية محاولة في الخلفية: الحفظ رجع ناجح، والسجل في التخزين.
       فشل النسخة مبيترجعش كخطأ - بيرجع بس لما تنجح فعلاً، عشان اللوحة ما
       تعرضش فشل على عملية نجحت. */
    const mirror = await warrantyMirror(env, items).catch(function () { return { ok: false }; });
    return jsonResp({ ok: true, item: out, count: items.length, saved: true, mirror: mirror.ok ? mirror : null });
  }
  if (path === 'warranty/delete' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const id = String((body && body.id) || '').trim();
    if (!id) return jsonResp({ ok: false, error: 'مفيش سجل محدد' }, 400);
    const items = (await warrantyList(env)).filter(function (x) { return x.id !== id; });
    await env.CATALOGUE_KV.put(WARRANTY_KEY, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items: items }));
    const mirror = await warrantyMirror(env, items).catch(function () { return { ok: false }; });
    return jsonResp({ ok: true, count: items.length, mirror: mirror.ok ? mirror : null });
  }
  if (path === 'warranty/export' && method === 'GET') {
    const items = await warrantyList(env);
    const esc = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    const head = ['رقم الضمان', 'التاريخ', 'الاسم', 'التليفون', 'اللوحة', 'العربية', 'سنة الموديل', 'الشاسيه', 'الكيت', 'القطع', 'التركيب عند'].map(esc).join(',');
    const rows = items.map(function (x) {
      return [warrantyNum(x), x.at, x.name, x.phone, x.plate, x.model, x.year, x.vin, x.kit, x.pieces, x.installer].map(esc).join(',');
    });
    const csv = '\ufeff' + [head].concat(rows).join('\r\n') + '\r\n';
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="inshield-warranty-' + new Date().toISOString().slice(0, 10) + '.csv"',
        'cache-control': 'no-store'
      }
    });
  }

  if (path === 'backup/run' && method === 'POST') {    let body = {};
    try { body = await request.json(); } catch (e) {}
    const st = await runKvBackup(env);
    /* اختبار الرجوع: بناخد الملف اللي اتنسخ من جيت، بنقارنه باللي في التخزين،
       بنكتبه على مفتاح مؤقت، بنقراه، بنقارن، وبنمسحه. النسخة اللي ما اتجربتش
       ما هيش نسخة. */
    let restore = null;
    if (body && body.restore) {
      const key = String(body.restore);
      const repo = env.GITHUB_REPO || 'mahmoudsherif96/inshield-catalogue';
      const safe = key.replace(/[/:]/g, '_');
      try {
        const raw = await fetch('https://raw.githubusercontent.com/' + repo + '/refs/heads/' + BACKUP_BRANCH + '/backups/' + safe + '.json', { headers: { 'cache-control': 'no-cache' } });
        if (!raw.ok) throw new Error('github raw ' + raw.status);
        const fromBackup = await raw.text();
        const live = await env.CATALOGUE_KV.get(key);
        const scratch = 'restoretest:' + safe;
        await env.CATALOGUE_KV.put(scratch, fromBackup);
        const back = await env.CATALOGUE_KV.get(scratch);
        await env.CATALOGUE_KV.delete(scratch);
        restore = {
          key: key,
          backupBytes: fromBackup.length,
          liveBytes: live ? live.length : 0,
          matchLive: live === fromBackup,
          matchRestored: back === fromBackup,
          scratchRemoved: (await env.CATALOGUE_KV.get(scratch)) === null
        };
      } catch (e) {
        restore = { key: key, error: String((e && e.message) || e) };
      }
    }
    return jsonResp({ ok: !!st.ok, status: st, restore: restore });
  }

  if (path === 'brands/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات مش مقروءة' }, 400); }
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const ids = shippedBrands(cat).map((b) => b.id);
    const v = validateBrands(body, ids);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    const mv = validateMarks(body.marks || {});
    if (!mv.ok) return jsonResp({ ok: false, error: mv.error }, 400);
    const doc = { names: v.names, order: v.order, marks: mv.marks, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('brands:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, updatedAt: doc.updatedAt });
  }

  /* الرجوع بيرجّع اللي على الموقع فعلاً (المنشور)، مش اللي في الريبو. */
  if (path === 'brands/reset' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const shipped = shippedBrands(cat);
    const ids = shipped.map((b) => b.id);
    const pub = await readPublished(env);
    let names = {}, order = [];
    if (pub && pub.brands) {
      const pv = validateBrands(pub.brands, ids);
      if (pv.ok) { names = pv.names; order = pv.order; }
    }
    const marks = {};
    if (pub && pub.brandMarks) {
      const mv = validateMarks(pub.brandMarks);
      if (mv.ok) Object.assign(marks, mv.marks);
    }
    const doc = { names: names, order: order, marks: marks, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('brands:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, updatedAt: doc.updatedAt });
  }

  if (path === 'brands/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('brands:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'brands/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let src = body;
    if (!src || (!src.names && !Array.isArray(src.order))) {
      src = (await kvJson(env, 'brands:draft')) || {};
      if (!src.names && !src.order) return jsonResp({ ok: false, error: 'مفيش تعديلات في المسودة تنشرها' }, 400);
    }
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const shipped = shippedBrands(cat);
    const ids = shipped.map((b) => b.id);
    const v = validateBrands(src, ids);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    const mv = validateMarks(src.marks || {});
    if (!mv.ok) return jsonResp({ ok: false, error: mv.error }, 400);
    /* بنخزّن التعديل بس: العلامة اللي هي هي الأصلية ما بتتخزنش، عشان الملف
       يفضل هو المصدر لو الماركة رجعت لأصلها. */
    const origMarks = {};
    const logoDoc = await assetJson(env, request, '/assets/data/brand-logos.json');
    for (const id of Object.keys((logoDoc && logoDoc.brands) || {})) {
      const row = logoDoc.brands[id];
      if (row && row.file) origMarks[id] = String(row.file);
    }
    const marks = {};
    for (const id of Object.keys(mv.marks)) {
      const file = mv.marks[id];
      if (file && file !== origMarks[id]) marks[id] = file;
    }
    await writePublished(env, { brands: { names: v.names, order: v.order }, brandMarks: marks });
    await env.CATALOGUE_KV.delete('brands:draft');
    /* النشر بيكتب الـoverlay، وبيكوميت ملف الأسماء بس — ومش بيلمس الكتالوج خالص.
       قبل كده كان بياخد نسخة الموقع من mergedCatalogue — يعني بعد stripSupplier —
       ويكتبها فوق assets/data/catalogue.json في الريبو. كل نشرة كانت بتمسح:
       sheet من 630 موديل، وsheet من صفوف الكيت، وsource.generated_from
       وsource.join_key (provenance الملف كله). اللي في جيت هو اللي حد كتبه
       بإيده، والنشر ما بيلمسوش.
       الملف اللي بيتكتب هنا بيحمل الأسماء والترتيب وبس، فمستحيل يضيّع حقل
       لأنه أصلاً مش شايل حقل. وهو كمان النسخة اللي الموقع بيرجع لها لو
       التخزين اتمسح: applyPublished بتقراه لو الـoverlay مفيهوش ماركات. */
    let commit = null, commitError = null;
    if (env.GITHUB_TOKEN) {
      try {
        const namesDoc = {
          version: 1,
          updated: new Date().toISOString(),
          note: 'أسماء الماركات وترتيبها من اللوحة. أسماء وترتيب وبس — الكتالوج نفسه ما بيتكتبش من هنا.',
          names: v.names,
          order: v.order
        };
        commit = await commitFiles(env, 'InShield admin: أسماء الماركات وترتيبها من اللوحة', [
          { path: 'assets/data/brand-names.json', content: JSON.stringify(namesDoc, null, 2) + '\n' }
        ]);
      } catch (e) {
        commitError = String((e && e.message) || e);
      }
    } else {
      commitError = 'توكن GitHub مش متظبط، فالنسخة في الريبو ما اتكتبتش';
    }
    const pubNow = await readPublished(env);
    return jsonResp({
      ok: true,
      publishedAt: (pubNow && pubNow.updatedAt) || new Date().toISOString(),
      rows: v.order.length,
      names: Object.keys(v.names).length,
      marks: Object.keys(marks).length,
      commit: commit,
      commitError: commitError
    });
  }

  /* ---- سابقة الأعمال ---- */
  if (path === 'gallery' && method === 'GET') {
    const shippedDoc = await assetJson(env, request, '/assets/data/gallery.json');
    const shipped = (shippedDoc && shippedDoc.items) || [];
    const pubDoc = await publishedArea(env, 'gallery');
    let published = null;
    if (pubDoc && Array.isArray(pubDoc.items)) {
      const pv = validateItems(pubDoc.items);
      if (pv.ok) published = pv.items;
    }
    /* اللي على الموقع فعلاً: المنشور من اللوحة، وإلا الملف. */
    const effective = published || shipped;
    const draftDoc = await kvJson(env, 'gallery:draft');
    let draft = null;
    if (draftDoc && draftDoc.items) {
      const v = validateItems(draftDoc.items);
      if (v.ok) draft = v.items;
    }
    return jsonResp({
      ok: true,
      items: draft || effective,
      shipped: shipped,
      published: published,
      publishedAt: (pubDoc && pubDoc.updated) || null,
      hasDraft: !!draft,
      differs: !!draft && JSON.stringify(draft) !== JSON.stringify(effective),
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      max: MAX_ITEMS,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'gallery/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const v = validateItems(body.items);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { items: v.items, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('gallery:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, items: v.items, updatedAt: doc.updatedAt });
  }

  if (path === 'gallery/reset' && method === 'POST') {
    const doc0 = await assetJson(env, request, '/assets/data/gallery.json');
    const shipped = (doc0 && doc0.items) || [];
    const pubDoc = await publishedArea(env, 'gallery');
    const pv = pubDoc && Array.isArray(pubDoc.items) ? validateItems(pubDoc.items) : { ok: false };
    /* «رجّع المنشور» يعني اللي على الموقع، مش اللي في الريبو. */
    const live = pv.ok ? pv.items : shipped;
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { items: live, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('gallery:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, items: live, updatedAt: doc.updatedAt });
  }

  if (path === 'gallery/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('gallery:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'gallery/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let items = null;
    if (body && Array.isArray(body.items)) {
      const v = validateItems(body.items);
      if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
      items = v.items;
    } else {
      const draftDoc = await kvJson(env, 'gallery:draft');
      const v = validateItems(draftDoc && draftDoc.items ? draftDoc.items : []);
      if (!v.ok) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
      items = v.items;
    }
    const doc = {
      version: 1,
      note: 'سابقة الأعمال. الملف ده هو المصدر الوحيد: اللوحة (/admin) بتكتبه، والموقع بيرسم الشبكة منه. الشيت اتشال، مفيش كاتب تاني.',
      updated: new Date().toISOString(),
      items: items
    };
    const files = [{ path: 'assets/data/gallery.json', content: JSON.stringify(doc, null, 2) + '\n' }];
    const seen = {};
    for (const it of items) {
      for (const p of [it.src, it.poster]) {
        if (!p || seen[p] || !/^assets\//.test(p)) continue;
        seen[p] = 1;
        const base = p.split('/').pop();
        if (!/^admin-/.test(base)) continue;
        const buf = await env.CATALOGUE_KV.get('img:' + base, 'arrayBuffer');
        if (!buf) return jsonResp({ ok: false, error: 'ملف ' + base + ' مش موجود، ارفعه تاني' }, 400);
        files.push({ path: p, content: new Uint8Array(buf) });
      }
    }
    /* النشر في التخزين الأول: الموقع بيقرا gallery.json من العامل، فالتغيير
       بيبان من غير كوميت. الكوميت بقى مرآة بتتحاول بعده. */
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    /* الملف اللي في الريبو وقت النشر: البصمة بتسجّل الحالة اللي الكوميت المفروض
       يوصلها، فاللوحة تعرف تقول إن في تعديل لسه ما وصلش للريبو. لازم يتقرا هنا،
       جوه نفس البلوك — اللي في قراءة السابقة كان في سكوب تاني وبيوقع بخطأ. */
    const shippedDoc = await assetJson(env, request, '/assets/data/gallery.json');
    await writePublished(env, { gallery: doc }, { gallery: await baseHash(docContent(shippedDoc)) });
    let commit = null, commitError = null;
    try { commit = await commitFiles(env, 'InShield admin: سابقة الأعمال من اللوحة', files); }
    catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('gallery:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, items: items, publishedAt: doc.updated });
  }

  /* ---- العربيات: قطع الكيت وصورة الصالون ---- */
  /* الكتالوج كله في نداء واحد: الصفوف اللي الموقع بيعرضها، بحالتها وسعرها.
     اللوحة بتعرضه وبتبحث فيه محلياً، عشان البحث يبقى فوري على ٦٧٥ موديل. */
  if (path === 'catalogue' && method === 'GET') {
    const cat = await publishedCatalogueDoc(env, request);
    const hidden = await readHidden(env);
    const prices = await readPrices(env);
    const rows = [];
    for (const b of (cat.brands || [])) {
      for (const m of (b.models || [])) {
        if (!m || !m.id) continue;
        rows.push({
          id: m.id,
          handle: m.handle || '',
          brand: b.name || b.id || '',
          brandAr: b.ar || '',
          name: m.name || '',
          ar: m.ar || '',
          years: (m.years && m.years[0]) ? String(m.years[0][0]) + '-' + String(m.years[0][1]) : '',
          plate: m.status === 'has_diagram',
          hidden: !!hidden[m.id],
          price: (prices.handles || {})[m.handle || ''] || null
        });
      }
    }
    return jsonResp({ ok: true, total: rows.length, hiddenCount: Object.keys(hidden).length, allOff: !!prices.allOff, rows: rows });
  }
  if (path === 'catalogue/hide' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const id = String((body && body.id) || '').trim();
    if (!id) return jsonResp({ ok: false, error: 'مفيش موديل' }, 400);
    const ids = await readHidden(env);
    if (body && body.hidden) ids[id] = true; else delete ids[id];
    await env.CATALOGUE_KV.put('hidden:v1', JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), ids: ids }));
    return jsonResp({ ok: true, hidden: !!(body && body.hidden), count: Object.keys(ids).length });
  }

  if (path === 'cars/rows' && method === 'GET') {
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
    let rows = rowsForPicker(cat);
    if (q) {
      rows = rows.filter((r) => (r.id + ' ' + r.handle + ' ' + r.name + ' ' + r.ar + ' ' + r.brand + ' ' + r.brandAr).toLowerCase().indexOf(q) !== -1);
    }
    const total = rows.length;
    return jsonResp({ ok: true, total: total, rows: rows.slice(0, 40) });
  }

  if (path === 'cars/pieces' && method === 'GET') {
    const cat = await publishedCatalogueDoc(env, request);
    const hit = findModel(cat, String(url.searchParams.get('id') || ''));
    if (!hit) return jsonResp({ ok: false, error: 'العربية مش موجودة' }, 404);
    const draftDoc = await kvJson(env, 'pieces:draft');
    const draft = draftDoc && draftDoc.items ? draftDoc.items.filter((x) => x.id === hit.model.id)[0] : null;
    return jsonResp({
      ok: true,
      id: hit.model.id,
      brand: hit.brand.ar || hit.brand.name,
      ar: hit.model.ar,
      handle: hit.model.handle || '',
      pieces: draft ? draft.pieces : piecesOf(hit.model),
      saved: piecesOf(hit.model),
      fromDraft: !!draft,
      editedAt: hit.model.piecesEditedAt || null
    });
  }

  /* شيت المورد: بنستقبل الملف وبنحفظه مع العربية، وبنقول الحقيقة: الشيت وصل
     والبلاطة بتتجهز. مفيش هنا تركيب تلقائي للرسمة - الكومبوزر مش شغال على
     السيرفر، ولازم حد ياخد الشيت ويعمل البلاطة. الرسالة بتقول كده بالنص. */
  if (path === 'sheet' && method === 'GET') {
    const id = String(url.searchParams.get('id') || '');
    if (!id) return jsonResp({ ok: false, error: 'مفيش عربية' }, 400);
    const doc = await kvJson(env, 'sheet:' + id);
    return jsonResp({ ok: true, sheet: doc || null });
  }
  if (path === 'sheet' && method === 'POST') {
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const id = String((body && body.id) || '').trim();
    const filename = String((body && body.filename) || '').replace(/[^\w.\- ]/g, '').slice(0, 120);
    const data = String((body && body.data) || '');
    if (!id) return jsonResp({ ok: false, error: 'اختار العربية الأول' }, 400);
    if (!filename) return jsonResp({ ok: false, error: 'اختار ملف الشيت' }, 400);
    if (!data) return jsonResp({ ok: false, error: 'الملف فاضي' }, 400);
    const bytes = Math.floor(data.length * 3 / 4);
    if (bytes > 8 * 1024 * 1024) return jsonResp({ ok: false, error: 'الملف أكبر من ٨ ميجا. صغّره وارفع تاني.' }, 413);
    const doc = { id: id, filename: filename, bytes: bytes, at: new Date().toISOString(), receivedBy: session.user.user };
    await env.CATALOGUE_KV.put('sheet:' + id, JSON.stringify(doc));
    await env.CATALOGUE_KV.put('sheetfile:' + id, data);
    return jsonResp({ ok: true, sheet: doc, message: 'الشيت وصل — البلاطة بتتجهز' });
  }

  if (path === 'cars/pieces/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const id = String(body.id || '');
    const v = validatePieces(body.pieces);
    if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = (await kvJson(env, 'pieces:draft')) || { items: [] };
    doc.items = (doc.items || []).filter((x) => x.id !== id);
    doc.items.push({ id: id, pieces: v.pieces });
    doc.updatedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put('pieces:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, id: id, pieces: v.pieces, updatedAt: doc.updatedAt });
  }

  if (path === 'cars/pieces/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let items = null;
    if (body && Array.isArray(body.items)) {
      items = body.items;
    } else {
      const doc = await kvJson(env, 'pieces:draft');
      items = (doc && doc.items) || [];
    }
    if (!items.length) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    for (const it of items) {
      const v = validatePieces(it.pieces);
      if (!v.ok) return jsonResp({ ok: false, error: v.error }, 400);
      it.pieces = v.pieces;
    }
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const when = new Date().toISOString();
    const done = [];
    const map = {}, whenMap = {};
    for (const it of items) {
      const hit = cat ? findModel(cat, String(it.id || '')) : null;
      if (!hit) return jsonResp({ ok: false, error: 'عربية مش موجودة: ' + it.id }, 400);
      map[hit.model.id] = it.pieces;
      whenMap[hit.model.id] = when;
      done.push({ id: hit.model.id, ar: hit.model.ar, pieces: it.pieces.length });
    }
    /* القطع بتتنشر في التخزين الأول، والموقع بيدمجها وقت الطلب. الكوميت مرآة. */
    const prevPub = await readPublished(env);
    /* بصمة قيمة الريبو لكل صف بنعدّله، عشان نعرف بعدين هل حد غيّر الصف ده في
       الريبو. من غيرها التعديل بيكسب في صمت ويغطي على شغل جديد. */
    const baseMap = {};
    for (const it of items) {
      const hit = cat ? findModel(cat, String(it.id || '')) : null;
      if (hit) baseMap['pieces:' + hit.model.id] = await baseHash(hit.model.pieces);
    }
    await writePublished(env, {
      pieces: Object.assign({}, prevPub.pieces || {}, map),
      piecesWhen: Object.assign({}, prevPub.piecesWhen || {}, whenMap)
    }, baseMap);
    let commit = null, commitError = null;
    try {
      const raw = await readRepoFile(env, 'assets/data/catalogue.json');
      if (!raw) throw new Error('الكتالوج مش موجود في الريبو');
      const repoCat = JSON.parse(raw);
      for (const it of items) {
        const hit = findModel(repoCat, String(it.id || ''));
        if (hit) writePieces(hit.model, it.pieces, when);
      }
      commit = await commitFiles(env, 'InShield admin: قطع الكيت من اللوحة (' + done.length + ')', [
        { path: 'assets/data/catalogue.json', content: JSON.stringify(repoCat, null, 1) + '\n' }
      ]);
    } catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('pieces:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, rows: done, publishedAt: when });
  }

  if (path === 'cars/photo' && method === 'GET') {
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    const hit = findModel(cat, String(url.searchParams.get('id') || ''));
    if (!hit) return jsonResp({ ok: false, error: 'العربية مش موجودة' }, 404);
    const draftDoc = await kvJson(env, 'photo:draft');
    const draft = draftDoc && draftDoc.items ? draftDoc.items.filter((x) => x.id === hit.model.id)[0] : null;
    return jsonResp({
      ok: true, id: hit.model.id, brand: hit.brand.ar || hit.brand.name, ar: hit.model.ar,
      interior: hit.model.interior || '',
      draft: draft || null
    });
  }

  if (path === 'cars/photo/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const id = String(body.id || '');
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const clear = !!body.clear;
    const file = String(body.file || '').trim();
    if (!clear && !/^assets\/img\/interiors\/[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(file)) {
      return jsonResp({ ok: false, error: 'الصورة لازم تكون تحت assets/img/interiors/' }, 400);
    }
    const doc = (await kvJson(env, 'photo:draft')) || { items: [] };
    doc.items = (doc.items || []).filter((x) => x.id !== id);
    doc.items.push({ id: id, clear: clear, file: clear ? '' : file });
    doc.updatedAt = new Date().toISOString();
    await env.CATALOGUE_KV.put('photo:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, id: id, clear: clear, file: clear ? '' : file, updatedAt: doc.updatedAt });
  }

  if (path === 'cars/photo/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let items = null;
    if (body && Array.isArray(body.items)) items = body.items;
    else {
      const doc = await kvJson(env, 'photo:draft');
      items = (doc && doc.items) || [];
    }
    if (!items.length) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    /* بنقرا الكتالوج المنشور مش الملف: عربية اتنشرت من اللوحة لازم تتلاقى هنا كمان. */
    const cat = await publishedCatalogueDoc(env, request);
    const when = new Date().toISOString();
    const photos = {};
    const done = [];
    const files = [];
    for (const it of items) {
      const hit = findModel(cat, String(it.id || ''));
      if (!hit) return jsonResp({ ok: false, error: 'عربية مش موجودة: ' + it.id }, 400);
      if (it.revert) { done.push({ id: hit.model.id, ar: hit.model.ar, revert: true }); continue; }
      if (it.clear) {
        const cur = String(hit.model.interior || '').split('?')[0];
        if (cur) {
          let shared = false;
          for (const b of cat.brands || []) for (const m of b.models || []) {
            if (m.id !== hit.model.id && String(m.interior || '').split('?')[0] === cur) shared = true;
          }
          if (shared) return jsonResp({ ok: false, error: 'الصورة دي مستعملة في عربية تانية، مش هشيلها' }, 400);
          files.push({ path: cur, content: null });
        }
        photos[hit.model.id] = null;
        done.push({ id: hit.model.id, ar: hit.model.ar, clear: true });
      } else {
        const file = String(it.file || '').trim();
        if (!/^assets\/img\/interiors\/[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(file)) {
          return jsonResp({ ok: false, error: 'صورة مش مظبوطة: ' + file }, 400);
        }
        const base = file.split('/').pop();
        const buf = await env.CATALOGUE_KV.get('img:' + base, 'arrayBuffer');
        if (!buf) {
          if (await assetExists(env, request, p)) continue;
          return jsonResp({ ok: false, error: 'صورة ' + base + ' مش موجودة، ارفعها تاني' }, 400);
        }
        files.push({ path: file, content: new Uint8Array(buf) });
        photos[hit.model.id] = it.crop ? { file: file, crop: it.crop } : file;
        done.push({ id: hit.model.id, ar: hit.model.ar, file: file });
      }
    }
    /* الصورة بتتنشر في التخزين الأول: الموقع بيقراها من هناك في نفس اللحظة،
       والسطر في group-admin.json والكوميت مرآة للديبلوي اللي بعد كده. */
    const cur = await readPublished(env);
    const mergedPhotos = Object.assign({}, (cur && cur.photos) || {}, photos);
    /* «رجّع نسخة الريبو»: بنشيل التعديل من التخزين خالص، فالكتالوج اللي في الريبو
       هو اللي يظهر. ده غير «شيل» اللي معناه العربية من غير صورة. */
    const reverts = items.filter(function (it) { return it && it.revert; }).map(function (it) { return String(it.id || ''); });
    for (const rid of reverts) delete mergedPhotos[rid];
    const photoBase = {};
    for (const id of Object.keys(photos)) {
      const hit = cat ? findModel(cat, id) : null;
      photoBase['photos:' + id] = await baseHash(hit ? hit.model.interior : null);
    }
    await writePublished(env, { photos: mergedPhotos }, photoBase);
    let commit = null, commitError = null;
    try {
      let ledgerRaw = null;
      try { ledgerRaw = await readRepoFile(env, PHOTO_LEDGER); } catch (e) { ledgerRaw = null; }
      const ledger = readLedger(ledgerRaw);
      for (const it of items) {
        if (it.revert) continue;   /* الرجوع للريبو مش تغيير في الليدجر */
        if (it.clear) removeFromLedger(ledger, String(it.id || ''));
        else upsertLedger(ledger, photoEntry(String(it.id || ''), String(it.file || '').trim(), when));
      }
      files.push({ path: PHOTO_LEDGER, content: JSON.stringify(ledger, null, 2) + '\n' });
      commit = await commitFiles(env, 'InShield admin: صور صالون من اللوحة (' + done.length + ')', files);
    } catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('photo:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, rows: done, publishedAt: when });
  }

  /* ---- أقسام الرئيسية ---- */
  if (path === 'home' && method === 'GET') {
    const doc = await kvJson(env, HOME_KEY);
    const base = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
    const baseHtml = await base.text();
    /* الحقول الشغالة دلوقتي هي اللي في الملف، والقايمة بتكتب فوقها. */
    const shipped = {};
    try {
      const m = /<section[^>]*id="material"[^>]*>([\s\S]*?)<\/section>/.exec(baseHtml);
      const body = (m && m[1]) || '';
      const h2 = (/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(body) || [])[1] || '';
      const pp = (/<p[^>]*>([\s\S]*?)<\/p>/.exec(body) || [])[1] || '';
      const more = (/<a[^>]*class="[^"]*spec-more[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(body) || [])[1] || '';
      shipped.material = { fields: { h2: { ar: h2.trim(), en: h2.trim() }, p: { ar: pp.trim(), en: pp.trim() }, more: { ar: more.trim(), en: more.trim() } } };
    } catch (e) { shipped.material = { fields: {} }; }
    return jsonResp({
      ok: true,
      sections: (doc && doc.sections) || {},
      shipped: shipped,
      onList: HOME_KINDS ? Object.keys(HOME_KINDS) : [],
      updatedAt: (doc && doc.updatedAt) || null,
      hasDraft: false
    });
  }

  if (path === 'home/health' && method === 'GET') {
    const log = (await kvJson(env, HOME_LOG)) || { events: [] };
    const doc = await kvJson(env, HOME_KEY);
    return jsonResp({ ok: true, fallbacks: Array.isArray(log.events) ? log.events : [], sections: doc ? Object.keys(doc.sections || {}) : [], updatedAt: (doc && doc.updatedAt) || null });
  }

  if (path === 'home/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const sections = body && body.sections;
    if (!sections || typeof sections !== 'object') return jsonResp({ ok: false, error: 'مفيش أقسام تنشرها' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    /* بنجرّب نرسم الصفحة قبل ما نحفظ أي حاجة: قايمة غلط ما توصلش للموقع أصلاً. */
    const baseRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()));
    const baseHtml = await baseRes.text();
    let rendered = null;
    try { rendered = renderHomeFromList(baseHtml, { sections: sections }); }
    catch (e) { return jsonResp({ ok: false, error: 'القايمة فيها حاجة غلط: ' + String((e && e.message) || e) }, 400); }
    const doc = { version: 1, updatedAt: new Date().toISOString(), sections: sections };
    await env.CATALOGUE_KV.put(HOME_KEY, JSON.stringify(doc));
    /* النسخة اللي اترسمت بنجاح هي اللي الموقع بيخدمها لو حصلت مشكلة بعد كده. */
    await env.CATALOGUE_KV.put(HOME_LASTGOOD, rendered);
    let commit = null, commitError = null;
    try {
      commit = await commitFiles(env, 'InShield admin: أقسام الرئيسية من اللوحة', [
        { path: 'assets/data/home.json', content: JSON.stringify(doc, null, 2) + '\n' }
      ]);
    } catch (e) { commitError = String((e && e.message) || e); }
    return jsonResp({ ok: true, commit: commit, commitError: commitError, sections: Object.keys(sections), publishedAt: doc.updatedAt });
  }

  /* ---- التقييمات ---- */
  if (path === 'reviews' && method === 'GET') {
    const rj = (await assetJson(env, request, '/assets/data/reviews.json')) || {};
    const gj = (await assetJson(env, request, '/assets/data/google-reviews.json')) || {};
    const shipped = {
      aggregate: { rating: rj.rating, count: rj.count, listing: rj.listing || gj.listing || '', url: rj.url || '', readAt: rj.readAt || '' },
      cards: (gj.reviews || []).map((c) => ({ id: c.id || '', name: c.name || '', rating: c.rating, date: c.date || '', text: c.text == null ? '' : c.text }))
    };
    /* الأرقام والكروت المنشورين من اللوحة بتيجوا من التخزين، وإلا ملفات الريبو. */
    const pubRev = await publishedArea(env, 'reviews');
    const published = pubRev && pubRev.rating !== undefined
      ? { rating: pubRev.rating, count: pubRev.count, listing: pubRev.listing || shipped.aggregate.listing, url: pubRev.url || '', readAt: pubRev.readAt || '' }
      : null;
    const pubG = await publishedArea(env, 'googleReviews');
    const pubCards = pubG && Array.isArray(pubG.reviews)
      ? pubG.reviews.map((c) => ({ id: c.id || '', name: c.name || '', rating: c.rating, date: c.date || '', text: c.text == null ? '' : c.text }))
      : null;
    const effective = { aggregate: published || shipped.aggregate, cards: pubCards || shipped.cards };
    const draftDoc = await kvJson(env, 'reviews:draft');
    const draft = draftDoc && draftDoc.aggregate ? draftDoc : null;
    return jsonResp({
      ok: true,
      aggregate: draft ? draft.aggregate : effective.aggregate,
      cards: draft ? draft.cards : effective.cards,
      shipped: shipped,
      published: published,
      hasDraft: !!draft,
      differs: !!draft && JSON.stringify({ a: draft.aggregate, c: draft.cards }) !== JSON.stringify({ a: effective.aggregate, c: effective.cards }),
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      reviewUrl: gj.url || '',
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'reviews/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const av = validateAggregate(body.aggregate);
    if (!av.ok) return jsonResp({ ok: false, error: av.error }, 400);
    const cv = validateCards(body.cards);
    if (!cv.ok) return jsonResp({ ok: false, error: cv.error }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { aggregate: av.aggregate, cards: cv.cards, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('reviews:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, aggregate: doc.aggregate, cards: doc.cards, updatedAt: doc.updatedAt });
  }

  if (path === 'reviews/reset' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('reviews:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'reviews/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('reviews:draft');
    return jsonResp({ ok: true });
  }

  /* ملفين، كوميت واحد: لو أي كتابة فشلت، مفيش حاجة بتتنشر. */
  if (path === 'reviews/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let aggregate = null, cards = null;
    if (body && body.aggregate) {
      const av = validateAggregate(body.aggregate);
      if (!av.ok) return jsonResp({ ok: false, error: av.error }, 400);
      const cv = validateCards(body.cards);
      if (!cv.ok) return jsonResp({ ok: false, error: cv.error }, 400);
      aggregate = av.aggregate; cards = cv.cards;
    } else {
      const doc = await kvJson(env, 'reviews:draft');
      if (!doc || !doc.aggregate) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
      aggregate = doc.aggregate; cards = doc.cards;
    }
    if (!aggregate.readAt) aggregate.readAt = new Date().toISOString().slice(0, 10);
    let prevR = null, prevG = null;
    try {
      const rawR = await readRepoFile(env, 'assets/data/reviews.json');
      const rawG = await readRepoFile(env, 'assets/data/google-reviews.json');
      prevR = rawR ? JSON.parse(rawR) : null;
      prevG = rawG ? JSON.parse(rawG) : null;
    } catch (e) {
      return jsonResp({ ok: false, error: 'مش عارف أقرا ملفات التقييمات من الريبو' }, 502);
    }
    const built = buildFiles(aggregate, cards, prevR, prevG);
    const files = [
      { path: 'assets/data/reviews.json', content: JSON.stringify(built.reviewsJson, null, 2) + '\n' },
      { path: 'assets/data/google-reviews.json', content: JSON.stringify(built.googleJson, null, 2) + '\n' }
    ];
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    /* الكروت بتتحفظ في التخزين زي الأرقام. قبل كده كانت بتروح للريبو بس،
       والكوميت بيفشل من غير توكن، فكان العميل بيعدّل كارت ويضغط انشر وما
       بيحصلش حاجة ولا بيشوف خطأ — الأرقام بس اللي كانت بتتغير. */
    await writePublished(env, { reviews: built.reviewsJson, googleReviews: built.googleJson }, {
      reviews: await baseHash(docContent(await assetJson(env, request, '/assets/data/reviews.json'))),
      googleReviews: await baseHash(docContent(await assetJson(env, request, '/assets/data/google-reviews.json')))
    });
    let commit = null, commitError = null;
    try { commit = await commitFiles(env, 'InShield admin: التقييمات من اللوحة', files); }
    catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('reviews:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, aggregate: aggregate, cards: cards.length, publishedAt: new Date().toISOString() });
  }

  /* ---- الأكثر مبيعاً وقسم الكهربا ---- */
  if (path === 'featured' && method === 'GET') {
    const cat = (await publishedCatalogueDoc(env, request)) || {};
    const shipped = {
      featured: (cat.featured || []).slice(),
      title: Object.assign({ ar: 'الأكثر مبيعاً', en: 'Best sellers' }, cat.featuredTitle || {}),
      electric: ((cat.electric && cat.electric.models) || []).slice()
    };
    const draftDoc = await kvJson(env, 'featured:draft');
    const draft = draftDoc && draftDoc.featured ? draftDoc : null;
    const rows = rowsForPicker(cat);
    const byKey = {};
    rows.forEach((r) => { byKey[r.brandId + '/' + r.id] = r; });
    const label = (k) => {
      const r = byKey[k];
      return r ? { key: k, ar: r.ar || r.name, known: true } : { key: k, ar: k, known: false };
    };
    return jsonResp({
      ok: true,
      featured: (draft ? draft.featured : shipped.featured).map(label),
      title: draft ? draft.title : shipped.title,
      electric: (draft ? draft.electric : shipped.electric).map(label),
      shipped: { featured: shipped.featured, title: shipped.title, electric: shipped.electric },
      hasDraft: !!draft,
      differs: !!draft && JSON.stringify({ f: draft.featured, t: draft.title, e: draft.electric }) !== JSON.stringify({ f: shipped.featured, t: shipped.title, e: shipped.electric }),
      draftUpdatedAt: (draftDoc && draftDoc.updatedAt) || null,
      canPublish: !!env.GITHUB_TOKEN
    });
  }

  if (path === 'featured/draft' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const fv = validateKeys(body.featured, 'الأكثر مبيعاً', 40);
    if (!fv.ok) return jsonResp({ ok: false, error: fv.error }, 400);
    const ev = validateKeys(body.electric, 'قسم الكهربا', 200);
    if (!ev.ok) return jsonResp({ ok: false, error: ev.error }, 400);
    const title = { ar: String((body.title && body.title.ar) || '').trim(), en: String((body.title && body.title.en) || '').trim() };
    if (!title.ar) return jsonResp({ ok: false, error: 'عنوان الشريط بالعربي مطلوب' }, 400);
    if (!env.CATALOGUE_KV) return jsonResp({ ok: false, error: 'مخزن الإعدادات مش مربوط' }, 503);
    const doc = { featured: fv.keys, electric: ev.keys, title: title, updatedAt: new Date().toISOString() };
    await env.CATALOGUE_KV.put('featured:draft', JSON.stringify(doc));
    return jsonResp({ ok: true, featured: doc.featured, electric: doc.electric, title: title, updatedAt: doc.updatedAt });
  }

  if (path === 'featured/reset' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('featured:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'featured/discard' && method === 'POST') {
    if (env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('featured:draft');
    return jsonResp({ ok: true });
  }

  if (path === 'featured/publish' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    let payload = null;
    if (body && Array.isArray(body.featured)) {
      const fv = validateKeys(body.featured, 'الأكثر مبيعاً', 40);
      if (!fv.ok) return jsonResp({ ok: false, error: fv.error }, 400);
      const ev = validateKeys(body.electric, 'قسم الكهربا', 200);
      if (!ev.ok) return jsonResp({ ok: false, error: ev.error }, 400);
      const title = { ar: String((body.title && body.title.ar) || '').trim(), en: String((body.title && body.title.en) || '').trim() };
      if (!title.ar) return jsonResp({ ok: false, error: 'عنوان الشريط بالعربي مطلوب' }, 400);
      payload = { featured: fv.keys, electric: ev.keys, title: title };
    } else {
      const doc = await kvJson(env, 'featured:draft');
      if (!doc || !doc.featured) return jsonResp({ ok: false, error: 'مفيش حاجة في المسودة تنشرها' }, 400);
      payload = doc;
    }
    const cat = await assetJson(env, request, '/assets/data/catalogue.json');
    /* كل مفتاح لازم يكون لعربية موجودة، وإلا الصف بيتشال من غير ما حد ياخد باله.
       اللي موجود باسم تاني بنلاقيه، واللي مش موجود خالص بنسميه بالعربي ونقول له يشيله. */
    const rows = rowsForPicker(cat);
    const known = {};
    rows.forEach((r) => { known[r.brandId + '/' + r.id] = 1; });
    const unknownOf = (keys) => keys.filter((k) => !known[k]).map((k) => ({ key: k, label: stripKeyLabel(rows, k) }));
    const fUnknown = unknownOf(payload.featured);
    const eUnknown = unknownOf(payload.electric);
    const bad = [];
    if (fUnknown.length) bad.push('الأكثر مبيعاً: ' + fUnknown.map((x) => x.label).join('، '));
    if (eUnknown.length) bad.push('قسم الكهربا: ' + eUnknown.map((x) => x.label).join('، '));
    if (bad.length) {
      return jsonResp({
        ok: false,
        error: 'فيه عربيات مش في الكتالوج: ' + bad.join(' — ') + '. دوس «شيل» على الصف اللي عليه علامة «مش في الكتالوج» وابعت تاني.',
        unknown: fUnknown.concat(eUnknown)
      }, 400);
    }
    const when = new Date().toISOString();
    /* المفاتيح بتتنشر في التخزين الأول: الموقع بيدمجها وقت الطلب، والكوميت مرآة. */
    await writePublished(env, { featured: { keys: payload.featured.slice(), electric: payload.electric.slice(), title: { ar: payload.title.ar, en: payload.title.en || payload.title.ar } } },
      { featured: await baseHash({ keys: cat ? cat.featured : undefined, electric: cat && cat.electric ? cat.electric.models : undefined, title: cat ? cat.featuredTitle : undefined }) });
    let commit = null, commitError = null;
    try {
      const raw = await readRepoFile(env, 'assets/data/catalogue.json');
      if (!raw) throw new Error('الكتالوج مش موجود في الريبو');
      const repoCat = JSON.parse(raw);
      repoCat.featured = payload.featured.slice();
      repoCat.featuredTitle = { ar: payload.title.ar, en: payload.title.en || payload.title.ar };
      repoCat.electric = Object.assign({}, repoCat.electric || {}, { models: payload.electric.slice(), count: payload.electric.length });
      commit = await commitFiles(env, 'InShield admin: الأكثر مبيعاً وقسم الكهربا من اللوحة', [
        { path: 'assets/data/catalogue.json', content: JSON.stringify(repoCat, null, 1) + '\n' }
      ]);
    } catch (e) { commitError = String((e && e.message) || e); }
    /* المسودة بتتمسح بس لما الكوميت ينجح: لو النشر رجع، المسودة لازم ترجع معاه. */
    if (!commitError && env.CATALOGUE_KV) await env.CATALOGUE_KV.delete('featured:draft');
    return jsonResp({ ok: true, commit: commit, commitError: commitError, publishedAt: when, featured: payload.featured.length, electric: payload.electric.length });
  }

  /* ---- المستخدمين والصلاحيات ---- */
  if (path === 'users' && method === 'GET') {
    const users = await listUsers(env);
    return jsonResp({ ok: true, me: publicUser(session.user), perms: PERMS, users: users.map((u) => publicUser(u)) });
  }

  if (path === 'users/add' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const user = String(body.user || '').trim();
    const temp = normPass(body.temp);
    const perms = normPerms(body.perms);
    if (!/^[A-Za-z0-9._@-]{3,32}$/.test(user)) return jsonResp({ ok: false, error: 'اسم المستخدم ٣ حروف على الأقل، حروف إنجليزي وأرقام ونقطة أو شرطة بس' }, 400);
    for (const u of users) if (String(u.user).toLowerCase() === user.toLowerCase()) return jsonResp({ ok: false, error: 'الاسم ده مستخدم' }, 409);
    if (temp.length < 8) return jsonResp({ ok: false, error: 'كلمة المرور المؤقتة ٨ حروف على الأقل' }, 400);
    if (!perms.length) return jsonResp({ ok: false, error: 'اختار له قسم واحد على الأقل' }, 400);
    if (perms.indexOf(OWNER) !== -1) return jsonResp({ ok: false, error: 'مفيش حد بياخد كل الصلاحيات غير صاحب الحساب' }, 400);
    for (const p of perms) if (OWNER_ONLY.indexOf(p) !== -1) return jsonResp({ ok: false, error: 'النشر مش بيتوهب. الصلاحية دي لصاحب الحساب بس.' }, 400);
    const rec = {
      id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      user: user, hash: await hashPassword(temp), perms: perms,
      epoch: Date.now(), mustChange: true, owner: false, createdAt: new Date().toISOString()
    };
    users.push(rec);
    await writeUsersDoc(env, users);
    return jsonResp({ ok: true, user: publicUser(rec) });
  }

  if (path === 'users/update' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const rec = users.filter((u) => u.id === String(body.id || ''))[0];
    if (!rec) return jsonResp({ ok: false, error: 'المستخدم مش موجود' }, 404);
    if (rec.owner) return jsonResp({ ok: false, error: 'صلاحيات صاحب الحساب ما بتتغيرش من هنا' }, 400);
    const perms = normPerms(body.perms);
    if (!perms.length) return jsonResp({ ok: false, error: 'سيب له قسم واحد على الأقل، أو اشيله' }, 400);
    if (perms.indexOf(OWNER) !== -1) return jsonResp({ ok: false, error: 'مفيش حد بياخد كل الصلاحيات غير صاحب الحساب' }, 400);
    for (const p of perms) if (OWNER_ONLY.indexOf(p) !== -1) return jsonResp({ ok: false, error: 'النشر مش بيتوهب. الصلاحية دي لصاحب الحساب بس.' }, 400);
    const changed = perms.length !== rec.perms.length || perms.some((p) => rec.perms.indexOf(p) === -1);
    rec.perms = perms;
    if (changed) rec.epoch = Date.now();
    await writeUsersDoc(env, users);
    return jsonResp({ ok: true, user: publicUser(rec), changed: changed });
  }

  if (path === 'users/password' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const rec = users.filter((u) => u.id === String(body.id || ''))[0];
    if (!rec) return jsonResp({ ok: false, error: 'المستخدم مش موجود' }, 404);
    if (rec.owner) return jsonResp({ ok: false, error: 'كلمة مرور صاحب الحساب بتتغير من قسم بيانات الدخول' }, 400);
    const temp = normPass(body.temp);
    if (temp.length < 8) return jsonResp({ ok: false, error: 'كلمة المرور المؤقتة ٨ حروف على الأقل' }, 400);
    rec.hash = await hashPassword(temp);
    rec.mustChange = true;
    rec.epoch = Date.now();
    await writeUsersDoc(env, users);
    return jsonResp({ ok: true, user: publicUser(rec) });
  }

  if (path === 'users/remove' && method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) { return jsonResp({ ok: false, error: 'بيانات غير مقروءة' }, 400); }
    const users = await listUsers(env);
    const rec = users.filter((u) => u.id === String(body.id || ''))[0];
    if (!rec) return jsonResp({ ok: false, error: 'المستخدم مش موجود' }, 404);
    if (rec.id === session.uid) return jsonResp({ ok: false, error: 'ما تقدرش تشيل نفسك' }, 400);
    /* صاحب الحساب بيتشال لو فيه صاحب حساب تاني بيفضل. آخر صاحب حساب في اللوحة
       ما بيتشالش أبداً: من غيره مفيش حد يقدر يدخل ولا يرجّع حد. */
    const kept = users.filter((u) => u.id !== rec.id);
    if (!kept.some((u) => u.owner)) {
      return jsonResp({ ok: false, error: 'ما ينفعش تشيل آخر صاحب حساب. لازم يفضل واحد على الأقل.' }, 400);
    }
    await writeUsersDoc(env, kept);
    return jsonResp({ ok: true, removed: rec.id });
  }

  return jsonResp({ ok: false, error: 'مسار غير معروف' }, 404);
}


/* الكاش: الملف اللي بيتنادى بـ?v= رقم ثابت مايتغيرش، فبيتخزن سنة immutable.
   الصور اللي من غير نسخة بتتخزن أسبوع، والـjs/css من غير نسخة يوم، والـHTML
   نفسه مايتخزنش عشان أي نشر يبان فوراً. */
/* الحدود المجانية اللي إحنا عايشين تحتها، من صفحات كلاودفلير نفسها،
   وكل صفحة عربية بتكلّفنا كام طلب — من القياس اللي اتعمل على الموقع. */
const LIMITS = {
  worker_requests: { day: 100000, label: 'طلبات الوركر' },
  kv_reads: { day: 100000, label: 'قرايات KV' },
  kv_writes: { day: 1000, label: 'كتابات KV' },
  do_requests: { day: 100000, label: 'طلبات الـDurable Object' }
};
const PER_VIEW = { worker: 11, kv_read: 4, do_request: 1 };

function cacheControlFor(pathname, search) {
  if (/[?&]v=\d+/.test(search || '')) return 'public, max-age=31536000, immutable';
  if (/\.(?:webp|jpe?g|png|avif|gif|svg|ico)$/i.test(pathname)) return 'public, max-age=604800';
  if (/\.(?:woff2?|ttf|otf)$/i.test(pathname)) return 'public, max-age=31536000, immutable';
  if (/\.(?:css|js|mjs)$/i.test(pathname)) return 'public, max-age=86400';
  return 'public, max-age=0, must-revalidate';
}

/* ترويسات أمان على كل رد: نفس الحاجة على الصفحات والأصول والأخطاء.
   سياسة المحتوى مفتوحة على اللي الموقع فعلاً بيستخدمه (سكربت فيسبوك للتعليقات،
   صور من نفس الموقع، خطوط محلية) وضيقة على أي حاجة تانية. */
const SECURITY_HEADERS = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'permissions-policy': 'geolocation=(), microphone=(), camera=(), payment=()',
  'content-security-policy': [
    "default-src 'self'",
    /* بيكن Cloudflare Web Analytics: سكربت من نطاقهم وبيبعت ليهم. الحاجات
       دي بس اللي بتتفتح، والباقي زي ما هو. */
    "script-src 'self' https://connect.facebook.net https://static.cloudflareinsights.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://www.facebook.com https://connect.facebook.net",
    "font-src 'self'",
    "media-src 'self'",
    "connect-src 'self' https://connect.facebook.net https://www.facebook.com https://cloudflareinsights.com",
    "frame-src https://www.facebook.com https://web.facebook.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'"
  ].join('; ')
};

function withSecurityHeaders(res) {
  const out = new Response(res.body, res);
  for (const k in SECURITY_HEADERS) if (!out.headers.has(k)) out.headers.set(k, SECURITY_HEADERS[k]);
  return out;
}

/* صفحة واحدة بشكل الموقع لل404 وللقفل المؤقت، من غير أي ملف خارجي. */
function plainPage(title, heading, line, extra) {
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex">' +
    '<title>' + title + ' | InShield</title><style>' +
    'html,body{margin:0;padding:0;background:#050f0a;color:#e9f3ec;' +
    'font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif}' +
    '.w{max-width:640px;margin:0 auto;padding:56px 20px;text-align:center}' +
    'img{width:190px;height:auto;margin-bottom:26px}' +
    'h1{font-size:24px;margin:0 0 12px}p{color:#93a89b;line-height:1.8;margin:0 0 26px;font-size:15px}' +
    'a.go{display:inline-block;background:#95CB73;color:#04120b;font-weight:700;text-decoration:none;' +
    'padding:12px 26px;border-radius:12px}' +
    '</style></head><body><div class="w">' +
    '<img src="/assets/img/logo.webp" alt="InShield" width="386" height="138">' +
    '<h1>' + heading + '</h1><p>' + line + '</p>' + (extra || '') +
    '<a class="go" href="/" data-i18n="work.crumbHome">الرئيسية</a></div></body></html>';
}

/* صفحة 404: صفحة كاملة مستقلة، مش قالب الموقع، عشان ما تتكسرش لو القالب اتغير.
   كل مسار مش معروف بيرجّعها بستاتس 404 بدل شاشة بيضا فاضية. */
function notFoundPage(suggest) {
  const sug = Array.isArray(suggest) ? suggest : [];
  const sugHTML = sug.length
    ? '<div style="margin:6px 0 18px"><div style="color:#93a89b;font-size:13px;margin-bottom:8px">يمكن تقصد واحدة من دول:</div>' +
      sug.map((x) => '<a class="btn" href="' + String(x.href).replace(/"/g, '&quot;') + '">' + String(x.label).replace(/[<>&]/g, '') + '</a>').join('') +
      '</div>'
    : '';
  return `<!doctype html><html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>الصفحة مش موجودة — إن شيلد InShield</title>
<meta name="robots" content="noindex,follow">
<meta name="theme-color" content="#050706">
<style>
:root{--ink:#050706;--green:#95CB73;--txt:#e9f3ec;--muted:#93a89b}
*{box-sizing:border-box}html,body{margin:0;padding:0}
body{background:radial-gradient(120% 90% at 50% -10%,#0d2417 0%,var(--ink) 60%);color:var(--txt);
font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;min-height:100vh;display:grid;place-items:center;padding:24px}
.card{max-width:520px;text-align:center}
.code{font:800 64px/1 "Segoe UI",Arial,sans-serif;color:var(--green);letter-spacing:2px}
h1{font-size:22px;margin:14px 0 8px}
p{color:var(--muted);font-size:15px;line-height:1.7;margin:0 0 20px}
a.btn{display:inline-block;margin:6px 4px;padding:12px 18px;border-radius:12px;text-decoration:none;
border:1px solid rgba(149,203,115,.34);color:var(--txt)}
a.primary{background:linear-gradient(160deg,var(--green),#2fb45a);color:#04120b;border:0;font-weight:700}
.en{direction:ltr;margin-top:26px;font-size:13px;color:var(--muted)}
</style></head><body>
<div class="card">
  <div class="code">404</div>
  <h1>الصفحة اللي بتدور عليها مش موجودة</h1>
  <p>يمكن اللينك اتغيّر أو فيه غلطة في الكتابة. اتفضل ارجع من هنا:</p>
  ${sugHTML}
  <a class="btn primary" href="/">الرئيسية</a>
  <a class="btn" href="/brands">الماركات</a>
  <a class="btn" href="/models">الموديلات</a>
  <a class="btn" href="/search">الكيتات</a>
  <a class="btn" href="https://wa.me/201147020100">واتساب</a>
  <a class="btn" href="tel:+201147020100">اتصال</a>
  <div class="en">
    <strong>Page not found</strong><br>
    The page you are looking for does not exist. <a href="/" style="color:#95CB73">Go to the homepage</a>.
  </div>
</div></body></html>`;
}

const NOT_FOUND_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex'
};

/* ---------- robots.txt وsitemap.xml ----------
   الموقع كله على hash routes دلوقتي، وجوجل مش بيفهرس الجزء اللي بعد #،
   فالسايت ماب بيحط اللينك الأساسي لكل صفحة (اللي جوجل بيفهرسه فعلاً)
   وكمان الـhash route نفسه، عشان لما الرحلات تتحول لمسارات حقيقية
   تتغير دالة واحدة هنا وتفضل الخريطة صحيحة. */
function robotsTxt(url) {
  const base = url.origin;
  return new Response(
    'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ' + base + '/sitemap.xml\n',
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } }
  );
}

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/* كل صفحة في الموقع، من الكتالوج المدمج (الريبو + اللوحة). */
function sitemapRoutes(data, base) {
  const routes = ['/', '/brands', '/models', '/electric', '/material', '/work', '/search', '/about', '/privacy', '/terms', '/credits', '/garage', '/warranty', '/guides/interior-protection', '/guides/which-kit-fits'];
  const years = {};
  for (const b of (data.brands || [])) {
    if (!b || !b.id) continue;
    routes.push(brandPath(b.id));
    for (const m of (b.models || [])) {
      if (!m || !m.id) continue;
      routes.push(pathFor(b.id, m.id));
      for (const span of (m.years || [])) for (let y = span[0]; y <= span[1]; y++) years[y] = 1;
    }
  }
  Object.keys(years).map(Number).sort().forEach((y) => routes.push('/years/' + y));
  return routes.map((r) => base + r);
}

async function sitemapXml(env, request, url, memo) {
  const base = url.origin;
  let data = {};
  try {
    const res = await mergedCatalogue(env, request, memo);
    data = await res.json();
  } catch (e) { data = {}; }
  /* lastmod لكل صفحة على حدة، من ملف مولّد من تاريخ الـgit (tools/lastmod.mjs).
     تاريخ النهاردة لكل الصفحات كان بيخلّي جوجل يتجاهل الإشارة كلها، لأن
     lastmod اللي بيتغيّر كل يوم ما بيقولش إن الصفحة اتغيّرت. الفالباك تاريخ
     آخر نشر من اللوحة، وبعده تاريخ الكتالوج. */
  let stamps = {};
  try {
    const map = await assetJson(env, request, '/assets/data/lastmod.json');
    if (map && map.routes && typeof map.routes === 'object') stamps = map.routes;
  } catch (e) { /* من غير الخريطة: الفالباك */ }
  let published = '';
  try {
    const pub = await readPublished(env, memo);
    published = (pub && pub.updatedAt) ? String(pub.updatedAt).slice(0, 10) : '';
  } catch (e) { published = ''; }
  const fallback = published || ((data && data.updated) ? String(data.updated).slice(0, 10) : '2026-12-17');
  const urls = sitemapRoutes(data, base);
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => {
      const rel = u.slice(base.length) || '/';
      const lastmod = stamps[rel] || fallback;
      return '  <url><loc>' + xmlEscape(u) + '</loc><lastmod>' + xmlEscape(lastmod) + '</lastmod></url>\n';
    }).join('') +
    '</urlset>\n';
  return new Response(body, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
}

/* ---------- المسارات الحقيقية ----------
   الصفحة بتتخدم من نفس الـshell، والعنوان والوصف والcanonical بيتكتبوا في
   الHTML نفسه قبل ما يوصل للمتصفح. يعني crawler أو بوت واتساب بيقرا عنوان
   العربية من غير ما يشغّل جافاسكريبت. الجسم لسه بيترسم في المتصفح زي ما هو. */

let ROUTE_CACHE = { at: 0, cat: null };

/* الكتالوج المدمج، محفوظ في الisolate لمدة دقيقة: كل صفحات الموقع بتقرا
   نفس الملف، وقراءته لكل طلب كانت بتضاعف زمن أول بايت. */
async function routeCatalogue(env, request, memo) {
  const now = Date.now();
  /* الكاش بيتبع اللي اتنشر: لو حد نشر من اللوحة، الصفحات بتقرا الجديد فوراً
     بدل ما تستنى الدقيقة. قراءة المستند المنشور بتحصل أصلاً في كل طلب،
     فالبصمة دي مش بتكلّف قراية زيادة. */
  let stamp = 'none';
  try { const pubNow = await readPublished(env, memo); stamp = (pubNow && pubNow.updatedAt) || 'none'; } catch (e) {}
  if (ROUTE_CACHE.cat && ROUTE_CACHE.stamp === stamp && now - ROUTE_CACHE.at < 60000) return ROUTE_CACHE.cat;
  let data = {};
  try {
    const res = await mergedCatalogue(env, request, memo);
    data = await res.json();
  } catch (e) { data = {}; }
  ROUTE_CACHE = { at: now, cat: data, stamp: stamp };
  return data;
}

/* صفحات الكيت اللي ليها كارت رسم حقيقي: نفس المانيفست اللي الموقع بيقراه،
   فالـ<img> في الـHTML ما بيشاورش على ملف مش موجود. */
let CARDS_CACHE = { at: 0, set: null };

async function cardSet(env, request, memo) {
  const now = Date.now();
  if (CARDS_CACHE.set && now - CARDS_CACHE.at < 60000) return CARDS_CACHE.set;
  const set = new Set();
  try {
    const res = await mergedPages(env, request, memo);
    const man = await res.json();
    for (const p of (man && man.pages) || []) {
      if (p && p.handle && p.card && !p.missingFile) set.add(p.handle);
    }
  } catch (e) { /* من غير مانيفست: مفيش صور، والباقي بيفضل صح */ }
  CARDS_CACHE = { at: now, set };
  return set;
}

/* رقم الواتساب من نفس ملف الإعداد اللي الموقع بيقراه، مش رقم مكتوب هنا. */
let WA_CACHE = { at: 0, n: '' };

async function waDigits(env, request) {
  const now = Date.now();
  if (WA_CACHE.n && now - WA_CACHE.at < 600000) return WA_CACHE.n;
  let n = '';
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/assets/js/config.js', request.url), { headers: request.headers }));
    const m = (await res.text()).match(/whatsapp\s*:\s*["']([0-9+]+)["']/);
    if (m) n = m[1].replace(/[^0-9]/g, '');
  } catch (e) { n = ''; }
  WA_CACHE = { at: now, n };
  return n;
}

function findRow(cat, brandId, modelId) {
  for (const b of (cat && cat.brands) || []) {
    if (b.id !== brandId) continue;
    for (const m of (b.models || [])) if (m.id === modelId) return { brand: b, model: m };
  }
  return null;
}

function yearsText(m) {
  const ys = (m && m.years) || [];
  const first = ys[0];
  if (!first) return '';
  return first[0] === first[1] ? String(first[0]) : first[0] + '-' + first[1];
}

/* نفس كلام العناوين اللي في app.js، مكتوب هنا كمان لأن ده اللي البوت بيقراه. */
/* عدد القطع = عدد الأرقام على الرسم، مش عدد صفوف القايمة: «6-9» أربع قطع. */
function pieceTotal(pieces) {
  const seen = new Set();
  for (const p of (pieces || [])) {
    const raw = String((p && p.n) || '').replace(/[\u2013\u2014]/g, '-');
    for (const part of raw.split(/[,\s]+/)) {
      const t = part.trim();
      if (!t) continue;
      const m = /^(\d+)-(\d+)$/.exec(t);
      if (m) { const a = +m[1], b = +m[2]; if (a > 0 && b >= a && b <= 99) for (let i = a; i <= b; i++) seen.add(i); }
      else if (/^\d+$/.test(t)) seen.add(+t);
    }
  }
  return seen.size;
}

/* لغة الصفحة من الكوكي: العنوان والوصف بيتكتبوا على السيرفر، فلو الزائر
   مختار الإنجليزي لازم العنوان يوصله إنجليزي من أول بايت مش بعد ما الجافاسكريبت
   يشتغل. الكوكي هي نفسها اللي app.js بيقراها (inshield_lang). */
function wantsEn(request) {
  const c = request.headers.get('cookie') || '';
  return /(?:^|;\s*)inshield_lang=en(?:;|$)/.test(c);
}

function headFor(kind, cat, hit, index, en) {
  const ORIGIN = 'https://inshield-catalogue.inshield-eg.workers.dev';
  if (kind.kind === 'model' && hit) {
    const b = hit.brand, m = hit.model;
    const nm = (b.ar || b.name) + ' ' + (m.nameAr || m.name || '');
    const yrs = yearsText(m);
    const n = pieceTotal(m.pieces);
    const some = (m.pieces || []).slice(0, 3).map((p) => p.ar).filter(Boolean).join('، ');
    if (!n) {
      /* العربية اللي قطعها لسه ما اترسمتش: الصفحة موجودة، بس الكلام بيقول
         الحقيقة بدل «كيت من ٠ قطعة». */
      return {
        title: 'فيلم حماية داخلي ' + nm + (yrs ? ' ' + yrs : '') + ' — كيت مقصوص على المقاس',
        desc: 'بنقصّ كيت حماية داخلية لـ ' + nm + (yrs ? ' ' + yrs : '') + ' على المقاس. ابعتلنا صورة الكابينة على واتساب ونأكدلك القطع.',
        image: ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg',
        noindex: false
      };
    }
    return {
      title: 'فيلم حماية داخلي ' + nm + (yrs ? ' ' + yrs : '') + ' — كيت من ' + piecesPhrase(n),
      desc: 'كيت حماية داخلية لـ ' + nm + (yrs ? ' ' + yrs : '') + ': كيت من ' + piecesPhrase(n) + ' على المقاس' + (some ? ' زي ' + some : '') + '. فيلم TPU شفاف بيحمي من الخدوش.',
      /* موديل من غير رسم صح: كارت الرسم بتاعه مش بتاعه، فبيتشارك بصورة
         الموقع العامة بدل صورة عربية تانية. */
      image: m.status === 'no_diagram' ? ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg' : ORIGIN + '/assets/img/cards/' + (m.handle || m.id) + '.webp?v=6',
      imageType: m.status === 'no_diagram' ? 'image/jpeg' : 'image/webp',
      /* مقاس الصورة الحقيقي: كارت الرسم 558x370، والصورة العامة 1200x630.
         كان مكتوب 1116x1116 على 648 صفحة، والكاش في واتساب بيعتمد عليه. */
      imageWidth: m.status === 'no_diagram' ? 1200 : 558,
      imageHeight: m.status === 'no_diagram' ? 630 : 370,
      twitterImage: m.status === 'no_diagram' ? ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg' : ORIGIN + '/assets/img/cards/' + (m.handle || m.id) + '.webp?v=6',
      noindex: false
    };
  }
  if (kind.kind === 'brand' && hit) {
    const b = hit.brand;
    const n = (b.models || []).length;
    const nm = b.ar || b.name;
    return {
      title: 'حماية سيارات ' + nm + ' — ' + n + ' موديل بكيتات مقصوصة | إن شيلد',
      desc: 'كل موديلات ' + nm + ' اللي بنقصّ لها كيت حماية داخلي، ' + n + ' موديل. اختار موديلك وشوف القطع.',
      image: ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg',
      noindex: false
    };
  }
  if (kind.kind === 'year') {
    return {
      title: 'موديلات ' + kind.year + ' — كيتات حماية داخلية | إن شيلد',
      desc: 'كل العربيات موديل ' + kind.year + ' اللي عندنا لها كيت حماية داخلي مقصوص على المقاس.',
      image: ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg',
      noindex: false
    };
  }
  const names = {
    brands: ['ماركات العربيات — كيتات حماية مقصوصة | إن شيلد', 'اتفرج على كل ماركة بنقصّ لها كيت حماية داخلي، ووصل لموديل عربيتك.'],
    models: ['كل موديلات العربيات — كيتات حماية داخلية | إن شيلد', 'كل موديلات العربيات: حماية داخلية TPU مقصوصة على المقاس. دوّر بالعربية أو بالقطعة.'],
    electric: ['العربيات الكهربائية — كيتات حماية داخلية | إن شيلد', 'حماية داخلية TPU مقصوصة على المقاس للعربيات الكهربائية اللي عندنا.'],
    material: ['الفيلم — حماية إن شيلد', 'الفيلم اللي بنقصّه على مقاس عربيتك: TPU شفاف بيحمي من الخدوش.'],
    work: ['شغلنا — إن شيلد', 'صور من شغل إن شيلد: كيتات حماية داخلية على عربيات حقيقية.'],
    search: ['بحث قطع الحماية — إن شيلد', 'دوّر على عربيتك أو على قطعة حماية معينة.'],
    credits: ['حقوق الصور — إن شيلد', 'مصادر صور الكابينة، ورسمات الكيت، وتقييمات العملاء، وأسماء الماركات وشعاراتها.']
  };
  const namesEn = {
    brands: ['Car makes - pre-cut protection kits | InShield', 'Browse every make we cut an interior protection kit for, and get to your model.'],
    models: ['All car models - interior protection kits | InShield', 'Every car model: TPU interior protection cut to fit. Search by car or by piece.'],
    electric: ['Electric cars - interior protection kits | InShield', 'TPU interior protection cut to fit for the electric cars we cover.'],
    material: ['The film - InShield protection', 'The film we cut to your car: clear TPU that guards against scratches.'],
    work: ['Our work | InShield', "Photos of InShield's work: interior protection kits on real cars."],
    search: ['Search protection pieces | InShield', 'Find your car, or a specific protection piece.'],
    credits: ['Image credits | InShield', 'Where the cabin photos, kit drawings, customer reviews and brand names and logos come from.']
  };
  const table = en ? namesEn : names;
  const pair = table[kind.kind === 'section' ? kind.name : 'models'] || table.models;
  return { title: pair[0], desc: pair[1], image: ORIGIN + '/assets/img/og/inshield-share-1200x630.jpg', noindex: kind.kind === 'section' && kind.name === 'search' };
}

/* ---------- structured data للصفحات اللي السيرفر بيبنيها ----------
   صفحات الموديلات عندها BreadcrumbList + WebPage من زمان. الباقي (الماركات،
   السنين، صفحات الأقسام، الدلائل) كان من غير أي schema، فجوجل مش فاهم إنها
   صفحات قوايم. كل بلوك هنا مبني من نفس البيانات اللي الصفحة بتعرضها. */
function ldScript(obj) {
  return '<script type="application/ld+json">' + JSON.stringify(obj).replace(/</g, '\\u003c') + '</script>';
}

function yearModelRows(cat, year) {
  const rows = [];
  for (const b of (cat && cat.brands) || []) {
    for (const m of (b.models || [])) {
      if (!m || !m.id) continue;
      const inYear = (m.years || []).some((r) => year >= r[0] && year <= (r[1] == null ? r[0] : r[1]));
      if (inYear) rows.push({ b: b, m: m });
    }
  }
  return rows;
}

function jsonLdFor(kind, cat, hit, url) {
  const ORIGIN = 'https://inshield-catalogue.inshield-eg.workers.dev';
  try {
    if (!kind) return '';
    if (kind.kind === 'brand' && hit && hit.brand) {
      const b = hit.brand;
      const ar = b.ar || b.name || '';
      const models = (b.models || []).filter((m) => m && m.id);
      return ldScript({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'كيتات حماية إن شيلد — ' + ar,
        inLanguage: 'ar',
        url: ORIGIN + brandPath(b.id),
        isPartOf: { '@type': 'WebSite', name: 'InShield', url: ORIGIN + '/' },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: models.length,
          itemListElement: models.map((m, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: (ar + ' ' + (m.nameAr || m.name || '')).trim(),
            url: ORIGIN + pathFor(b.id, m.id)
          }))
        }
      });
    }
    if (kind.kind === 'year') {
      const rows = yearModelRows(cat, kind.year);
      return ldScript({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'موديلات ' + kind.year + ' — كيتات حماية إن شيلد',
        inLanguage: 'ar',
        url: ORIGIN + '/years/' + kind.year,
        isPartOf: { '@type': 'WebSite', name: 'InShield', url: ORIGIN + '/' },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: rows.length,
          itemListElement: rows.map((r, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: ((r.b.ar || r.b.name || '') + ' ' + (r.m.nameAr || r.m.name || '')).trim(),
            url: ORIGIN + pathFor(r.b.id, r.m.id)
          }))
        }
      });
    }
    if (kind.kind === 'section') {
      const head = headFor(kind, cat, hit, null, false);
      return ldScript({
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: head.title,
        description: head.desc,
        inLanguage: 'ar',
        url: ORIGIN + (url ? new URL(url).pathname : '/'),
        isPartOf: { '@type': 'WebSite', name: 'InShield', url: ORIGIN + '/' }
      });
    }
  } catch (e) { /* الschema ما يصحش يوقف الصفحة */ }
  return '';
}

function injectHead(html, head, canonical, noindex) {
  /* البانرات بتتحقن هنا، في نقطة واحدة، عشان كل صفحة بيبنيها السيرفر تعدي عليها. */
  try { html = injectBanners(html, new URL(canonical).pathname); } catch (e) {}
  try { html = injectSectionNav(html, SECTION_DOC, false); } catch (e) {}
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/, '<title>' + esc(head.title) + '</title>');
  out = out.replace(/<meta name="description" content="[\s\S]*?">/, '<meta name="description" content="' + esc(head.desc) + '">');
  out = out.replace(/<meta property="og:title" content="[\s\S]*?">/, '<meta property="og:title" content="' + esc(head.title) + '">');
  out = out.replace(/<meta property="og:description" content="[\s\S]*?">/, '<meta property="og:description" content="' + esc(head.desc) + '">');
  out = out.replace(/<meta property="og:image" content="[\s\S]*?">/, '<meta property="og:image" content="' + esc(head.image) + '">');
  out = out.replace(/<meta name="twitter:title" content="[\s\S]*?">/, '<meta name="twitter:title" content="' + esc(head.title) + '">');
  out = out.replace(/<meta name="twitter:description" content="[\s\S]*?">/, '<meta name="twitter:description" content="' + esc(head.desc) + '">');
  /* صورة المشاركة: النوع والأبعاد ونسخة تويتر لازم يتبعوا نفس الصورة.
     صفحات الموديلات صورتها كارت webp مربّع، وكانت بتتقدّم كـjpeg 1200×630. */
  out = out.replace(/<meta property="og:image:type" content="[\s\S]*?">/, '<meta property="og:image:type" content="' + esc(head.imageType || 'image/jpeg') + '">');
  out = out.replace(/<meta property="og:image:width" content="[\s\S]*?">/, '<meta property="og:image:width" content="' + esc(String(head.imageWidth || 1200)) + '">');
  out = out.replace(/<meta property="og:image:height" content="[\s\S]*?">/, '<meta property="og:image:height" content="' + esc(String(head.imageHeight || 630)) + '">');
  out = out.replace(/<meta name="twitter:image" content="[\s\S]*?">/, '<meta name="twitter:image" content="' + esc(head.twitterImage || head.image) + '">');
  /* canonical واحد بس في الصفحة: لو الـshell جابه، بنستبدله، مش بنضيف
     واحد تاني - اتنين canonical معناهم إن جوجل يختار واحد منهم بنفسه. */
  const canonicalTag = '<link rel="canonical" href="' + esc(canonical) + '">';
  if (/<link rel="canonical"[^>]*>/.test(out)) out = out.replace(/<link rel="canonical"[^>]*>/, canonicalTag);
  const extra = '<meta property="og:url" content="' + esc(canonical) + '">' +
    (noindex ? '<meta name="robots" content="noindex,follow">' : '');
  out = out.replace('</head>', (out.indexOf('rel="canonical"') > -1 ? '' : canonicalTag) + extra + '\n</head>');
  /* structured data للصفحة اللي بيبنيها السيرفر: بلوك واحد قبل </head>. */
  if (head.jsonld) out = out.replace('</head>', () => head.jsonld + '\n</head>');
  /* بيانات المحل على كل صفحة بيبنيها السيرفر، مش على الرئيسية بس */
  out = withLocalBusiness(out);
  return out;
}

/* id الموديل -> مساره. دي الحقيقة اللي المتصفح بيقراها عشان يبني اللينكات. */
/* خريطة المسارات للصفحات اللي مش بتعدي على serveRoute: الرئيسية والأدلة
   والصفحات التعريفية. من غيرها الأبلكيشن مالوش id لكل slug، فـ#/kit/<brand>/<slug>
   كان بيروح /models بدل صفحة الكيت. */
async function routeMapTagFor(env, request, memo) {
  try {
    const cat = await routeCatalogue(env, request, memo || {});
    if (!cat || !cat.brands) return '';
    return routeMapTag(cat);
  } catch (e) { return ''; }
}

function routeMapTag(cat) {
  const map = {};
  for (const b of (cat && cat.brands) || []) {
    for (const m of (b.models || [])) {
      if (m && m.id) map[m.id] = pathFor(b.id, m.id);
    }
  }
  const brands = {};
  for (const b of (cat && cat.brands) || []) if (b && b.id) brands[b.id] = brandPath(b.id);
  return '<script type="application/json" id="route-map">' +
    JSON.stringify({ models: map, brands: brands }).replace(/</g, '\\u003c') + '</script>';
}

async function serveRoute(env, request, url, memo) {
  const path = url.pathname;
  /* مسار واحد لكل صفحة: شرطة زيادة أو حروف كبيرة بيتحوّلوا بـ301. */
  /* خطوة واحدة لكل تعديل: مسار واحد لكل صفحة، مش سلسلة تحويلات. */
  /* الشكل الواحد: شرطة زيادة، حروف كبيرة، وشرطة سفلية بتبقى شرطة عادية. */
  const cleanPath = (path.length > 1 ? path.replace(/\/+$/, '') : path).replace(/_/g, '-');
  const canonPath = cleanPath.toLowerCase();
  if (canonPath !== path) {
    return new Response(null, { status: 301, headers: { location: canonPath + url.search, 'cache-control': 'public, max-age=3600' } });
  }
  /* الكتالوج بيتقرا مرة واحدة للصفحة: الفهرس والعنوان من نفس القراءة،
     بدل تلات قراءات ودمج في كل طلب. */
  const cat = await routeCatalogue(env, request, memo);
  const index = buildIndex(cat);
  /* شكل واحد لكل لينك: /brands/<brand>/<slug>. أي شكل قريب بيتحوّل بـ301
     خطوة واحدة، مش سلسلة. الأشكال: بالـid بدل الـslug، من غير /brands،
     حروف كبيرة (اتعمل فوق)، شرطة في الآخر (اتعمل فوق). */
  const segs = path.split('/').filter(Boolean);
  if (segs.length === 2) {
    const bId = decodeURIComponent(segs[0]).toLowerCase();
    const map = index.brands[bId];
    if (map) {
      const token = decodeURIComponent(segs[1]).toLowerCase();
      const mId = map[token] || map[token.replace(/-+$/, '')];
      if (mId) {
        return new Response(null, {
          status: 301,
          headers: { location: pathFor(bId, mId) + url.search, 'cache-control': 'public, max-age=3600' }
        });
      }
    }
  }
  let kind = resolvePath(index, path);
  /* /brands/<brand>/<بدون سنين>: موديل واحد بس بيطابق → 301 ليه، أكتر من
     واحد → صفحة الماركة. قبل كده كان 404. */
  if (!kind && segs.length === 3 && segs[0] === 'brands') {
    const bId = decodeURIComponent(segs[1]).toLowerCase();
    const map = index.brands[bId];
    if (map) {
      const token = decodeURIComponent(segs[2]).toLowerCase();
      const ids = {};
      Object.keys(map).forEach((k) => { if (k === token || k.indexOf(token + '-') === 0) ids[map[k]] = 1; });
      const list = Object.keys(ids);
      if (list.length === 1) {
        return new Response(null, { status: 301, headers: { location: pathFor(bId, list[0]) + url.search, 'cache-control': 'public, max-age=3600' } });
      }
      if (list.length > 1) {
        return new Response(null, { status: 301, headers: { location: brandPath(bId) + url.search, 'cache-control': 'public, max-age=3600' } });
      }
    }
  }
  /* الموديل اللي اتحلّ: لو المسار مش هو الصيغة الصح (مكتوب بالإيد مثلاً)
     بنحوّله على الصيغة الصح بـ301 بدل ما نخدمه على عنوانين. */
  if (kind && kind.kind === 'model') {
    const canon = pathFor(kind.brandId, kind.modelId);
    if (canon !== path) {
      return new Response(null, {
        status: 301,
        headers: { location: canon + url.search, 'cache-control': 'public, max-age=3600' }
      });
    }
  }
  let hit = null;
  if (kind && (kind.kind === 'model' || kind.kind === 'brand')) {
    for (const b of cat.brands || []) {
      if (b.id !== kind.brandId) continue;
      if (kind.kind === 'brand') { hit = { brand: b }; break; }
      const m = (b.models || []).filter((x) => x.id === kind.modelId)[0];
      if (m) { hit = { brand: b, model: m }; break; }
    }
  }
  BANNER_DOC = await readBanners(env);
  SECTION_DOC = await readSections(env);
  const shell = await env.ASSETS.fetch(new Request(new URL('/index.html', url), { headers: request.headers }));
  let html = await shell.text();
  /* خريطة المسارات: المتصفح بيبني بيها لينكات الكروت والكروت من غير ما يبقى
     عنده نسخة تانية من قاعدة الslug. بتتكتب كـJSON مش كسكربت، فسياسة
     المحتوى (script-src 'self') ما بتوقفش حاجة. */
  html = html.replace('</body>', routeMapTag(cat) + '\n</body>');
  const notFound = !kind || (kind.kind !== 'section' && kind.kind !== 'year' && !hit) || (kind.kind === 'brand' && !hit);
  const head = headFor(kind || { kind: 'models' }, cat, hit, index, wantsEn(request));
  head.jsonld = jsonLdFor(kind, cat, hit, url);
  if (notFound) {
    /* مسار قريب من موديل: بنقترح أقرب الموديلات بدل صفحة 404 جافة. */
    let suggest = [];
    try {
      const bId = segs.length >= 2 && segs[0] === 'brands' ? decodeURIComponent(segs[1]).toLowerCase() : (segs.length ? decodeURIComponent(segs[0]).toLowerCase() : '');
      const token = (segs.length >= 3 && segs[0] === 'brands') ? decodeURIComponent(segs.slice(2).join('-')).toLowerCase() : (segs.length >= 2 ? decodeURIComponent(segs[1]).toLowerCase() : '');
      const b = (cat.brands || []).filter((x) => x.id === bId)[0];
      if (b && token) {
        const words = token.split('-').filter((w) => w && !/^\d{4}$/.test(w));
        const scored = (b.models || []).map((m) => {
          const sl = slug(b.id, m.id);
          let sc = 0;
          words.forEach((w) => { if (sl.indexOf(w) > -1) sc += 1; });
          return { m, sl, sc };
        }).filter((x) => x.sc > 0).sort((a, c) => c.sc - a.sc).slice(0, 6);
        suggest = scored.map((x) => ({ href: pathFor(b.id, x.m.id), label: x.m.nameAr || x.m.name || x.sl }));
      } else if (b) {
        suggest = (b.models || []).slice(0, 6).map((m) => ({ href: pathFor(b.id, m.id), label: m.nameAr || m.name || slug(b.id, m.id) }));
      }
    } catch (e) { suggest = []; }
    return new Response(notFoundPage(suggest), { status: 404, headers: NOT_FOUND_HEADERS });
  }
  /* الجسم: نفس الكلام اللي في العنوان، مكتوب في الـHTML. #view-home بيتخفي
     و#view-app بياخد المحتوى، وأبلكيشن المتصفح بيستبدله بالعرض التفاعلي. */
  const _pd = await readPrices(env);
  const _pk = hit && hit.model ? (hit.model.handle || hit.model.id) : '';
  const _p = _pk ? (_pd.handles || {})[_pk] : null;
  const _price = (!pricesHidden(_pd) && _p && _p.show !== false && String(_p.v || '').trim()) ? ('السعر: ' + String(_p.v).trim()) : '';
  const block = buildSsr({ kind, cat, hit, cards: await cardSet(env, request, memo), wa: await waDigits(env, request), price: _price, trim: (url.searchParams.get('t') || '').trim() });
  if (block) {
    html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
    /* عنوان h1 واحد في الصفحة: عنوان العربية. عنوان الرئيسية في الهوم شل
       بيتحول لـdiv على مسارات المحتوى، عشان أول h1 اللي جوجل بيقراه في
       صفحة عربية يبقى اسم العربية مش شعار الموقع. */
    html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
    html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app">' + block + '</section>');
  }
  const canonical = url.origin + path;
  return new Response(injectHead(html, head, canonical, !!head.noindex), {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' }
  });
}

/* صفحة دليل أو صفحة تعريفية: نفس الـshell بتاع الموقع، بس الهوم بيتخفي
   والبودي الثابت بيتحط في #view-app، والعنوان والوصف بيتكتبوا في الهيد.
   لو أي واحد من الاتنين string match فشل، الصفحة بتطلع هوم بعنوان دليل —
   عشان كده الفحص بعد النشر بيبص على التلاتة: الهوم مش موجود، البودي موجود،
   والعنوان صح. */
/* صفحة قسم: نفس الـshell بتاع الموقع (هيدر وفوتر وخطوط)، والبودي بيتحط في
   #view-app زي صفحات الأدلة. مفيش قالب جديد ومفيش تنسيق جديد. */
/* الهيدر والفوتر وزرار اللغة بلغة العميل على السيرفر.
   الصفحات اللي السيرفر بيبنيها (الضمان، الجراج، الأقسام) الأبلكيشن ما بيدخلهاش،
   فكانت القوايم والاتجاه وزرار اللغة بيفضلوا عربي والبودي إنجليزي: صفحة نص نص. */
const SHELL_EN = [
  ['الرئيسية', 'Home'], ['الماركات', 'Brands'], ['الموديلات', 'Models'],
  ['سابقة الأعمال', 'Our work'], ['الكيتات', 'Kits'], ['القطع', 'Kits'],
  ['الماتريال', 'Material'], ['الضمان', 'Warranty'], ['الجراج', 'Garage'],
  ['ليه إن شيلد', 'Why InShield'], ['تواصل', 'Contact'], ['واتساب', 'WhatsApp'],
  ['اللغة', 'Language'], ['تسوّق', 'Shop'], ['الكتالوج', 'Catalogue'],
  ['ابحث عن عربيتك', 'Find your car'], ['الأسئلة الشائعة', 'FAQ'],
  ['إيه اللي الكيت بيحميه', 'What the kit protects'],
  ['إزاي تعرف كيت عربيتك', 'How to know your kit'],
  ['من نحن', 'About us'], ['سياسة الخصوصية', 'Privacy policy'],
  ['الشروط والأحكام', 'Terms'], ['اتصال وواتساب', 'Call and WhatsApp'],
  ['فيسبوك', 'Facebook'], ['افتح صفحتنا', 'Open our page'],
  ['اللوكيشن', 'Location'], ['افتح اللوكيشن على الخريطة', 'Open the location on the map'],
  ['مصادر الصور', 'Image credits'], ['دخول الإدارة', 'Admin login']
];

function shellLang(html, en) {
  if (!en) return html;
  /* علامة data-static-page بتتحط قبل الدالة دي، فالاستبدال على السمتين نفسهم */
  let out = html.replace(/<html([^>]*)\blang="ar"([^>]*)dir="rtl"/, '<html$1lang="en"$2dir="ltr"');
  out = out.replace('placeholder="دور على ماركة أو موديل…"', 'placeholder="Search a make or model…"');
  out = out.replace(/(<button class="lang-btn" id="langToggle"[^>]*>)EN(<\/button>)/, '$1ع$2');
  out = out.replace(/(<button class="lang-btn" id="langToggle2"[^>]*>)EN(<\/button>)/, '$1ع$2');
  for (const pair of SHELL_EN) out = out.split('>' + pair[0] + '<').join('>' + pair[1] + '<');
  return out;
}

async function sectionPage(env, request, url, path, sec) {
  SECTION_DOC = await readSections(env);
  const en = wantsEn(request);
  const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
  let html = await assetRes.text();
  const before = html;
  html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
  const body = sectionBodyHtml(sec, en, await waDigits(env, request).catch(function () { return ''; }));
  html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + body + '</section>');
  html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
  if (html === before) return new Response('section shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
  /* علامة للعميل: الصفحة دي بيبنيها السيرفر كاملة، فالأبلكيشن ما ياخدهاش ويحط
     مكانها «مش موجود» ولا الرئيسية. */
  html = html.replace('<html', '<html data-static-page="1"');
  html = injectSectionNav(html, SECTION_DOC, en);
  const title = en ? (sec.titleEn || sec.titleAr) : (sec.titleAr || sec.titleEn);
  const raw = en ? (sec.body && (sec.body.textEn || sec.body.textAr)) : (sec.body && (sec.body.textAr || sec.body.textEn));
  const desc = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 155);
  return new Response(injectHead(html, {
    title: title + ' | InShield',
    desc: desc,
    image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg',
    jsonld: ldScript({
      '@context': 'https://schema.org',
      '@type': /^\/(about|credits)/.test(path) ? 'AboutPage' : 'WebPage',
      name: title,
      description: desc,
      inLanguage: en ? 'en' : 'ar',
      url: url.origin + path,
      isPartOf: { '@type': 'WebSite', name: 'InShield', url: url.origin + '/' }
    })
  }, url.origin + path, false), {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' }
  });
}

async function guidePage(env, request, url, path) {
  const g = GUIDES[path.replace(/^\//, '')];
  if (!g) return new Response('Not found', { status: 404 });
  BANNER_DOC = await readBanners(env);
  SECTION_DOC = await readSections(env);
  const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
  let html = await assetRes.text();
  const before = html;
  html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
  html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + g.body + '</section>');
  /* عنوان h1 واحد في الصفحة: الهوم بيتخفي، بس عنوانه البطل بيفضل في الـbytes.
     بنحوّله لـdiv زي ما بنعمل في صفحات الموديل، عشان أول h1 اللي جوجل بيقراه
     في صفحة الدليل يبقى عنوان الدليل مش شعار الموقع. */
  html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
  if (html === before) {
    return new Response('guide shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
  }
  /* الصفحات دي جسمها عربي بس: لو مفيش نسخة إنجليزية للجسم، الصفحة كلها
     عربي (عنوان ولغة واتجاه) بدل عنوان إنجليزي وجسم عربي. */
  const en = wantsEn(request) && !!g.bodyEn;
  const rmap = await routeMapTagFor(env, request, {});
  if (rmap && html.indexOf('id="route-map"') < 0) html = html.replace('</body>', rmap + '\n</body>');
  const head = {
    title: (en && g.titleEn) || g.title,
    desc: (en && g.descEn) || g.desc,
    image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg',
    jsonld: ldScript({
      '@context': 'https://schema.org',
      /* الدلائل مقالات؛ الصفحات التعريفية (/about و/privacy و/terms) بتتبني
         من نفس القالب بس مش مقال: Article عليها بيقول لجوجل حاجة مش صحيحة. */
      '@type': (/^\/(about|privacy|terms)$/.test(path)) ? (/^\/about$/.test(path) ? 'AboutPage' : 'WebPage') : 'Article',
      headline: (en && g.titleEn) || g.title,
      description: (en && g.descEn) || g.desc,
      inLanguage: 'ar',
      mainEntityOfPage: url.origin + path,
      datePublished: '2026-12-15',
      dateModified: '2026-12-19',
      author: { '@type': 'Organization', name: 'InShield', url: url.origin + '/' },
      publisher: { '@type': 'Organization', name: 'InShield', url: url.origin + '/' }
    })
  };
  return new Response(injectHead(html, head, url.origin + path, false), {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' }
  });
}

function isRoutePath(path) {
  const parts = path.split('/').filter(Boolean);
  const head = parts[0] || '';
  if (!head) return false;
  const h = head.toLowerCase();
  if (SECTIONS.indexOf(h) > -1 || h === 'years' || h === 'brands') return true;
  /* /<brand>/<model>: الشكل القديم اللي كان بيرجع 404. بيدخل serveRoute اللي
     بيحوّله 301 على /brands/<brand>/<slug>. أي مسار تاني من جزئين بيرجع
     صفحة 404 بتصميمنا بدل ملف مش موجود. */
  return parts.length === 2 && /^[a-z0-9-]+$/.test(h);
}

/* ---------------- عدّاد استهلاكنا ----------------
   كلاودفلير مش بتدّي الوركر عدّاده، فبنعدّ بنفسنا: كل نداء بيتحسب هنا في
   الذاكرة، وبيتجمّع ويتشحن للـDurable Object كل FLUSH_EVERY نداء بدل كل نداء،
   عشان القياس نفسه ما يبقاش حمل. الرقم ده بيقيس اللي كودنا بيطلبه، مش فاتورة
   كلاودفلير: قراية KV جوّه نافذة الـcacheTtl مش بتتحسب قراية عندهم، فعدّادنا
   بيكبّرها. علاقته بالحقيقة: حد أقصى واتجاه، مش فاتورة. */
const USAGE = { worker: 0, kv_read: 0, kv_write: 0, pending: 0 };
let METERED = null;
const FLUSH_EVERY = 25;

function wrapKV(binding) {
  if (!binding) return binding;
  return new Proxy(binding, {
    get(target, prop) {
      const v = target[prop];
      if (typeof v !== 'function') return v;
      if (prop === 'get') return function (...a) { USAGE.kv_read++; return v.apply(target, a); };
      if (prop === 'put') return function (...a) {
        USAGE.kv_write++;
        /* القراية بعد الكتابة لازم تشوف الجديد، مش اللي في الكاش. */
        kvMemBust(a[0]);
        const p = v.apply(target, a);
        return (p && typeof p.then === 'function') ? p.then(function (r) { kvMemBust(a[0]); return r; }) : p;
      };
      if (prop === 'delete') return function (...a) {
        kvMemBust(a[0]);
        const p = v.apply(target, a);
        return (p && typeof p.then === 'function') ? p.then(function (r) { kvMemBust(a[0]); return r; }) : p;
      };
      return v.bind(target);
    }
  });
}

function utcDay() { return new Date().toISOString().slice(0, 10); }

function flushUsage(env, ctx) {
  USAGE.pending++;
  if (USAGE.pending < FLUSH_EVERY || !env.VIEWS) return;
  const d = utcDay();
  const body = JSON.stringify({ d: d, worker: USAGE.worker, kv_read: USAGE.kv_read, kv_write: USAGE.kv_write });
  USAGE.worker = 0; USAGE.kv_read = 0; USAGE.kv_write = 0; USAGE.pending = 0;
  /* أي فشل هنا بيتاكل بصمت: العدّاد عمره ما يكسر صفحة. */
  try {
    const p = env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch('https://views/meter', { method: 'POST', body: body, headers: { 'content-type': 'application/json' } }).catch(function () {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(p);
  } catch (e) { /* ignore */ }
}

async function handleRequest(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    /* كل نداء = طلب واحد عند كلاودفلير. بنعدّه هنا، والشحن بيتجمّع. */
    USAGE.worker++;
    if (env.CATALOGUE_KV) {
      if (!METERED || METERED.raw !== env.CATALOGUE_KV) METERED = { raw: env.CATALOGUE_KV, wrapped: wrapKV(env.CATALOGUE_KV) };
      env = Object.assign({}, env, { CATALOGUE_KV: METERED.wrapped });
    }
    try { flushUsage(env, ctx); } catch (e) { /* never break a page */ }
    /* ذاكرة الطلب الواحد: نفس المستند بيتقرا مرة واحدة مهما اتطلب كام مرة. */
    const memo = {};
    /* أي طلب جاي على http بيتحول لـhttps بـ308 دائم، بنفس المسار والاستعلام. */
    const proto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')).toLowerCase();
    if (proto === 'http') {
      const httpsUrl = new URL(request.url);
      httpsUrl.protocol = 'https:';
      return new Response(null, { status: 308, headers: { location: httpsUrl.toString(), 'cache-control': 'public, max-age=3600' } });
    }
    try {
      if (path === '/api/warranty/check') return await warrantyCheckApi(request, env);
      if (path === '/api/cert.pdf') return await certPdfResponse(env, url, request);
      if (path === '/cert-sample.pdf') return await certSampleResponse(env, request);
      if (path === '/contact-links.js') {
        return new Response(CONTACT_LINKS_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=600' } });
      }
      if (path === '/cert-draw.js' || path === '/cert-boot.js') {
        return new Response(CERT_BOOT_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=600' } });
      }
      if (path === '/assets/data/prices.json') {
        const pd = await readPrices(env);
        return new Response(JSON.stringify({ handles: pd.handles || {}, allOff: !!pd.allOff }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache' } });
      }
      if (path.startsWith('/api/admin/')) return await api(request, env, url, ctx);
      if (path === '/api/view' && request.method === 'POST') return await recordView(request, env, ctx);
      /* نقرة على واتساب. مفيش أي بيانات عن الشخص: ماركة وموديل الصفحة وبس،
         زي عدّاد الفتح بالظبط. وأي فشل هنا بيترجع 204 برضه — النقرة بتكمل. */
      if (path === '/api/tap' && request.method === 'POST') {
        try {
          const body = (await request.text() || '').slice(0, 200);
          const q = new URLSearchParams(body);
          if (env.VIEWS) {
            const d = utcDay();
            const u2 = 'https://views/tap?d=' + d + '&b=' + encodeURIComponent((q.get('b') || '').slice(0, 60)) + '&m=' + encodeURIComponent((q.get('m') || '').slice(0, 80));
            const pr = env.VIEWS.get(env.VIEWS.idFromName('v1')).fetch(u2, { method: 'POST' }).catch(function () {});
            if (ctx && ctx.waitUntil) ctx.waitUntil(pr);
          }
        } catch (e) { /* never break anything */ }
        return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
      }
      /* ملف تأكيد ملكية الموقع في Search Console. جوجل طالب المسار ده بالحرف
         في جذر الموقع، والملف نفسه في assets/ عشان الوركفلو بينسخ assets كلها
         لـdist - مفيش ملف جديد في الجذر محتاج خطوة نسخ زيادة. */
      if (path === '/googleff99a0882e0c6932.html') {
        return await env.ASSETS.fetch(new Request(new URL('/assets/googleff99a0882e0c6932.html', url), { headers: request.headers }));
      }
      /* فروق اللوحة المنشورة، للقراءة بس. دي نفس الحاجة اللي الموقع بيعرضها،
         فمفيش حاجة خاصة هنا؛ وبتتقرا عشان تنكتب في الريبو كنسخة دائمة. */
      if (path === '/api/published' && request.method === 'GET') {
        const pub = await readPublished(env);
        return new Response(JSON.stringify(pub), {
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }
        });
      }
      /* سكربت اللوحة كملف، عشان سياسة المحتوى تفضل ضيقة على مسار الإدارة كمان. */
      if (path === '/admin-login.js' || path === '/admin-panel.js') {
        return new Response(path === '/admin-login.js' ? LOGIN_JS : PANEL_JS, {
          headers: {
            'content-type': 'application/javascript; charset=utf-8',
            'cache-control': 'no-store',
            'x-robots-tag': 'noindex, nofollow'
          }
        });
      }
      if (path === '/admin' || path === '/admin/' || path === '/admin/index.html') {
        /* الباب اللي بيوصل للنشر. محاولات الدخول القديمة (Basic) بتتحسب فشل
           وبتتقفل بعد حد، والزائر العادي اللي بيفتح اللوجين مش محاولة فاشلة. */
        const adminIp = clientIp(request);
        const adminKey = 'lock:admin:' + adminIp;
        if (tooManyFails(adminIp) || (await sharedFailCount(env, adminKey)) >= FAIL_LIMIT) {
          return new Response(plainPage('محاولات كتير', 'محاولات كتير', 'استنى ربع ساعة وجرّب تاني.'), {
            status: 429,
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'no-store',
              'retry-after': '900',
              'x-robots-tag': 'noindex, nofollow'
            }
          });
        }
        if (request.headers.get('authorization')) {
          noteFail(adminIp);
          await noteSharedFail(env, adminKey);
          return new Response(loginPage(), {
            status: 401,
            headers: {
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'no-store',
              'x-frame-options': 'DENY',
              'x-robots-tag': 'noindex, nofollow',
              'referrer-policy': 'same-origin'
            }
          });
        }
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
      if (path === '/theme.css') return await themeStyles(env, request);
      if (path === '/fonts.css') return await fontStyles(env, request);
      /* robots وsitemap بيتولدوا من نفس الكتالوج اللي الموقع بيعرضه، فمستحيل
         يفرقوا عنه: موديل يتضاف في اللوحة يظهر في الخريطة من غير ديبلوي. */
      if (path === '/robots.txt') return robotsTxt(url);
      if (path === '/sitemap.xml') return await sitemapXml(env, request, url, memo);
      /* الرئيسية بتتبني من قايمة الأقسام، والفالباك جواها. */
      /* صفحات الأدلة والصفحات التعريفية: نفس الـshell، عنوان ووصف مكتوبين،
         وبودي ثابت. مفيش أي مسار موجود بيتغير. */
      if (GUIDE_PATHS.indexOf(path) > -1) return await guidePage(env, request, url, path);
      if (path === '/' || path === '/index.html') return await homePage(env, request, path, memo);
      /* صفحة فحص الضمان: صفحة عامة، بنفس الهيدر والفوتر. السكربت بتاعها ملف
         منفصل عشان سياسة المحتوى ما بتسمحش بسكربت جوّه الصفحة. */
      if (path === '/warranty') {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
        let html = await assetRes.text();
        const before = html;
        html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
        html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + warrantyCheckBody(wantsEn(request)) + '</section>');
        html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
        if (html === before) return new Response('warranty shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
        html = html.replace('<html', '<html data-static-page="1"');
        html = shellLang(html, wantsEn(request));
        if (html.indexOf('/contact-links.js') < 0) html = html.replace('</body>', '<script src="/contact-links.js"></script></body>');
        html = html.replace('</body>', '<script src="/warranty-check.js" defer></script></body>');
        return new Response(injectHead(html, {
          /* عنوان التاب بلغة الصفحة: في وضع EN كان بيفضل عربي. */
          title: wantsEn(request) ? 'Warranty check | InShield' : 'فحص الضمان | InShield',
          desc: wantsEn(request) ? 'Type your plate or phone number to see the warranty record of your interior protection kit.' : 'اكتب رقم لوحتك أو تليفونك وشوف سجل ضمان كيت الحماية الداخلي بتاعك.',
          image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg'
        }, url.origin + '/warranty', false), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' } });
      }
      if (path === '/garage' || path === '/garage/') {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
        let html = await assetRes.text();
        const before = html;
        html = html.replace('<section id="view-home">', '<section id="view-home" hidden>');
        html = html.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + garageBody(wantsEn(request)) + '</section>');
        html = html.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
        if (html === before) return new Response('garage shell mismatch', { status: 500, headers: { 'cache-control': 'no-store' } });
        html = html.replace('<html', '<html data-static-page="1"');
        html = shellLang(html, wantsEn(request));
        /* index.html بيحمّل garage.js أصلاً، فالسطر ده كان بيحمّله مرتين. */
        if (html.indexOf('/garage.js') < 0) html = html.replace('</body>', '<script src="/garage.js" defer></script></body>');
        if (html.indexOf('/contact-links.js') < 0) html = html.replace('</body>', '<script src="/contact-links.js"></script></body>');
        return new Response(injectHead(html, {
          title: wantsEn(request) ? 'Garage | InShield' : 'الجراج | InShield',
          desc: wantsEn(request) ? 'The cars you saved in this browser, each with a link to its kit page.' : 'العربيات اللي حفظتها في متصفحك، كل واحدة بلينك صفحة الكيت بتاعها.',
          image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg'
        }, url.origin + '/garage', false), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' } });
      }
      if (path === '/garage.js') {
        return new Response(GARAGE_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (path === '/warranty-check.js') {
        return new Response(WARRANTY_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' } });
      }
      /* قسم من اللوحة: /<slug>. بياخد أولوية على الملفات، ولو مفيش قسم بالاسم
         ده بنكمل عادي. القسم المخفي أو الفاضي مش بيتلاقى هنا، فبيرجع 404 من
         مسار الموقع العادي - مش صفحة فاضية. */
      /* صفحة عنصر: /<قسم>/<عنصر>. */
      {
        const parts = path.replace(/^\//, '').split('/');
        if (parts.length === 2 && parts[0] && parts[1]) {
          const sdoc2 = await readSections(env);
          const sec2 = liveSections(sdoc2).filter(function (x) { return String(x.slug).toLowerCase() === parts[0].toLowerCase(); })[0];
          if (sec2) {
            const it2 = (sec2.items || []).filter(function (x) { return String(x.slug || x.id).toLowerCase() === parts[1].toLowerCase(); })[0];
            if (it2) {
              const en2 = wantsEn(request);
              const assetRes2 = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString(), { headers: request.headers }));
              let h2 = await assetRes2.text();
              const before2 = h2;
              h2 = h2.replace('<section id="view-home">', '<section id="view-home" hidden>');
              h2 = h2.replace('<section id="view-app" hidden></section>', '<section id="view-app" class="guide-page">' + itemPageBody(sec2, it2, en2, await waDigits(env, request).catch(function () { return ''; }), url.origin) + '</section>');
              h2 = h2.replace(/<h1(\s[^>]*data-i18n-html="hero\.h1"[^>]*)>([\s\S]*?)<\/h1>/, '<div$1>$2</div>');
              if (h2 !== before2) {
                h2 = h2.replace('<html', '<html data-static-page="1"');
                h2 = injectSectionNav(h2, sdoc2, en2);
                const t2 = en2 ? (it2.titleEn || it2.titleAr) : (it2.titleAr || it2.titleEn);
                return new Response(injectHead(h2, { title: t2 + ' | InShield', desc: String((en2 ? it2.lineEn : it2.lineAr) || '').slice(0, 155), image: url.origin + '/assets/img/og/inshield-share-1200x630.jpg' }, url.origin + path, false), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' } });
              }
            }
          }
        }
      }
      const seg = path.replace(/^\//, '');
      if (seg && seg.indexOf('/') === -1 && RESERVED_PATHS.indexOf(seg.toLowerCase()) === -1) {
        const sdoc = await readSections(env);
        const hitSec = liveSections(sdoc).filter(function (x) { return String(x.slug).toLowerCase() === seg.toLowerCase(); })[0];
        if (hitSec) return await sectionPage(env, request, url, path, hitSec);
      }
      /* سجلات داخلية للشغل، مش للزوار: ما بتتخدمش على أي لينك حتى لو اتحطت في dist. */
      if (path === '/assets/data/year-spans-held.json' || path === '/assets/data/plate-rerender-queue.json') {
        return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
      }
      /* رسمة رفعها صاحب الموقع بإيده: نفس مسار التخزين بتاع اللوحة، وبادئة
         مختلفة عشان تتقرا وتتشال لوحدها. */
      if (path.startsWith('/assets/img/pages/admin-') || path.startsWith('/assets/img/pages/hand-')) return await serveKit(env, request, path);
      /* صور الصالون اللي بترفع من اللوحة بتتحفظ في التخزين، فبتتخدم من هناك
         لحد ما الديبلوي يشيلها. لو مش موجودة في التخزين بنروح للملف. */
      if (path.startsWith('/assets/img/interiors/admin-')) return await serveKit(env, request, path);
      /* صور السلايدر وسابقة الأعمال اللي بترفع من اللوحة بتتحفظ في التخزين،
         فبتتخدم من هناك زي صور الصالون. من غير السطرين دول الصورة بتوصل
         للموقع مكسورة لحد ما حد يعمل ديبلوي. */
      if (path.startsWith('/assets/img/hero/admin-')) return await serveKit(env, request, path);
      if (path.startsWith('/assets/media/admin-')) return await serveKit(env, request, path);
      if (path.startsWith('/assets/img/brands/admin-')) return await serveKit(env, request, path);
      /* بانرات رفعها من اللوحة: نفس التخزين، بادئة لوحدها. */
      if (path.startsWith('/assets/img/banners/admin-')) return await serveKit(env, request, path);
      if (path === '/assets/data/catalogue.json') return await mergedCatalogue(env, request, memo);
      if (path === '/assets/data/brand-logos.json') return await mergedBrandLogos(env, request, memo);
      if (path === '/assets/data/gallery.json') return await mergedPublished(env, request, 'gallery', memo);
      if (path === '/assets/data/reviews.json') return await mergedPublished(env, request, 'reviews', memo);
      /* الكروت: نفس الحكاية، ملف تاني بيقراه السكربت في المتصفح. */
      if (path === '/assets/data/google-reviews.json') return await mergedPublished(env, request, 'googleReviews', memo);
      if (path === '/assets/data/pages-manifest.json') return await mergedPages(env, request, memo);
      /* الصفحات بقت مسارات حقيقية: نفس الـshell بعنوان ووصف مكتوبين في الHTML. */
      if (request.method === 'GET' && isRoutePath(path)) return await serveRoute(env, request, url, memo);
      const res = await env.ASSETS.fetch(request);
      /* لينك غلط: صفحة الموقع نفسها مش صفحة بيضا. الأصول (صور، css، js)
         بترجع 404 فاضي زي ما هي. */
      /* مسار من غير امتداد = طلب صفحة، حتى لو الطالب مش متصفح (سكانر أو curl).
         الأصول (صور، css، js) بترجع 404 فاضي زي ما هي. */
      const looksLikePage = /\.(png|jpe?g|webp|gif|svg|ico|css|js|mjs|json|xml|txt|pdf|woff2?|ttf|mp4|webm)$/i.test(path) === false;
      if (res.status === 404 && looksLikePage &&
          ((request.headers.get('accept') || '').indexOf('text/html') !== -1 || request.headers.get('accept') === null || (request.headers.get('accept') || '').indexOf('*/*') !== -1)) {
        return new Response(notFoundPage(), { status: 404, headers: NOT_FOUND_HEADERS });
      }
      const out = new Response(res.body, res);
      out.headers.set('cache-control', cacheControlFor(path, url.search));
      return out;
    } catch (err) {
      const msg = (err && err.message) ? String(err.message) : 'unknown';
      /* مسارات اللوحة كلها بترجع JSON، فالخطأ المفاجئ لازم يرجع JSON كمان:
         اللوحة ما بتعرفش تقرا نص عادي، وبتعرض «النشر فشل» من غير السبب.
         الرسالة دي جاية من السيرفر، ومحدش بيشوفها غير بعد الجلسة. */
      if (path.startsWith('/api/admin/')) {
        /* تفاصيل الخطأ بتتسجل للمطور، واللي بيشوفه صاحب الحساب جملة يعرف يتصرف بيها. */
        console.error('admin route failed (' + path + '): ' + msg);
        return jsonResp({ ok: false, error: 'حصلت مشكلة والتغيير ما اتنشرش. جرّب تاني بعد شوية، ولو اتكرر قول لمحمود.' }, 500);
      }
      return new Response('Server error: ' + msg, { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
}


/* ---- نسخة احتياطية من حالة البانل، على فرع `backup` في جيت ----
   ليه هنا: توكن جيت موجود في الوركر أصلاً (اللوحة بتستخدمه)، وتوكن كلاودفلير
   مينفعش يتنقل لريبو تاني من غير ما حد يلزقه بإيده. النسخة على GitHub وKV على
   Cloudflare، فنظامين مختلفين.
   ليه فرع لوحده: أي push على main بيشغّل ديبلوي كامل، والنسخة كل ٦ ساعات.
   اللي بيتنسخ: المفاتيح اللي في القايمة دي وبس — مستحيل تدخل بيانات حساب أو
   كلمة مرور، لأنها مش في القايمة. القايمة نسخة من tools/backup/allowlist.json. */
const BACKUP_KEYS = ['published:v1', 'home:v1', 'home:lastgood', 'theme:live', 'fonts:live'];
/* سجل الضمان بيتخزن في التخزين بس، ومش داخل BACKUP_KEYS بالعمد: النسخة
   الاحتياطية بتروح على فرع في ريبو عام، واسم عميل وتليفونه مش مكانهم هناك. */
const WARRANTY_KEY = 'warranty:v1';

/* شهادة الضمان بالشكل اللي اتراجع واتوافق عليه ١٨ ديسمبر ٢٠٢٦: شريط أسود
   فيه الشعار، عنوان الشهادة، رقم الضمان في إطار متقطّع، بيانات العميل، قطع
   كأقراص، وشريط أخضر فيه المتبقي من الخمس سنين.
   قاعدة واحدة فوق كل ده: الشهادة دي بتاعة العميل، فمفيش فيها غير سجله هو -
   مفيش ملاحظات داخلية، ولا سجل تاني، ولا رقم إداري. والخانة الفاضية بتختفي
   بسطرها مش بتطبع عنوان من غير قيمة. */
function warrantyCertPage(rec, origin, certTok) {
  const e = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  const v = function (x) { return String(x == null ? '' : x).trim(); };
  /* رقم الضمان: ثابت للسجل، مش بيتغير مع كل فتح. من الهاندل نفسه. */
  const num = warrantyNum(rec);
  const at = rec.at ? new Date(rec.at) : null;
  const fmt = function (d) { return d ? (String(d.getDate()).padStart(2, '0') + ' / ' + String(d.getMonth() + 1).padStart(2, '0') + ' / ' + d.getFullYear()) : ''; };
  /* المتبقي من الضمان: خمس سنين من تاريخ التركيب. */
  const left = warrantyLeft(rec) || '';
  const chips = v(rec.pieces).split(/[،,\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
  const chipsCount = chips.length;
  const rows = [
    ['الاسم', v(rec.name), ''],
    ['العربية', v(rec.model), v(rec.model) ? '' : ''],
    ['رقم اللوحة', v(rec.plate), 'ltr'],
    ['تاريخ التركيب', fmt(at), 'ltr']
  ].filter(function (r) { return r[1]; }).map(function (r) {
    const extra = (r[0] === 'العربية' && chipsCount) ? '<i class="cnt">' + chipsCount + ' قطعة مقصوصة</i>' : '';
    return '<div class="row"><span class="k">' + e(r[0]) + '</span><span style="text-align:start"><b' + (r[2] ? ' dir="ltr"' : '') + '>' + e(r[1]) + '</b>' + extra + '</span></div>';
  }).join('');
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">' +
    '<title>شهادة ضمان — ' + e(v(rec.name)) + '</title><style>' +
    '*{box-sizing:border-box}body{margin:0;background:#eef2ef;font-family:"IBM Plex Sans Arabic",system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;color:#12211a;padding:16px}' +
    '.card{max-width:430px;margin:0 auto;background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08)}' +
    '.band{background:#0a0f0c;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px}.band img{margin:0 auto}' +
    '.band img{height:44px;width:auto;display:block}' +
    '.pill{background:#17301f;color:#7ee2a1;border:1px solid #2b5c3c;border-radius:999px;font-size:12px;padding:6px 12px;white-space:nowrap}' +
    '.body{padding:18px 16px 0}' +
    'h1{font-size:25px;margin:0 0 6px;font-weight:800}' +
    '.sub{color:#4c6a58;font-size:13.5px;margin:0 0 16px}' +
    '.num{border:1.5px dashed #c9d9cf;border-radius:14px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;margin-bottom:18px}' +
    '.num b{font-size:30px;color:#1f8b45;letter-spacing:1px;font-weight:800}' +
    '.num span{color:#4c6a58;font-size:13px}' +
    '.row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #e8efe9}' +
    '.row .k{color:#4c6a58;font-size:13.5px}.row b{font-size:16px;font-weight:700}.row .cnt{display:block;font-style:normal;color:#7b9186;font-size:12px;margin-top:3px}' +
    '.pieces{margin:16px 0;border:1px solid #e3ece6;border-radius:14px;padding:12px}' +
    '.pieces h2{font-size:13px;margin:0 0 10px;color:#22392e;font-weight:700}' +
    '.chips{display:flex;flex-wrap:wrap;gap:8px}' +
    '.chip{border:1px solid #dbe7df;border-radius:999px;padding:7px 12px;font-size:13px;color:#1d3527;background:#fff}' +
    '.left{background:#1f8b45;color:#fff;border-radius:14px;padding:16px;margin:16px 0 0}' +
    '.left .top{display:flex;align-items:center;justify-content:space-between;gap:10px}' +
    '.left .pct{font-size:30px;font-weight:800;line-height:1}' +
    '.left .rest{font-size:19px;font-weight:800;text-align:start}' +
    '.left .lbl{font-size:12.5px;opacity:.92;margin-top:4px}' +
    '.foot{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:14px 16px 18px;font-size:12px;color:#4c6a58;line-height:1.8}' +
    '.foot b{color:#12211a;font-size:13px;white-space:nowrap}' +
    '.noprint{max-width:430px;margin:16px auto 0;text-align:center}.noprint button{font:inherit;padding:12px 22px;border-radius:12px;border:0;background:#1f8b45;color:#fff;font-weight:700;cursor:pointer}' +
    '@page{size:A4;margin:10mm}' +
    '@media print{html,body{background:#fff !important;padding:0 !important;margin:0 !important}' +
    'body>*:not(.card){display:none !important}' +
    '.card{box-shadow:none !important;max-width:100% !important;border-radius:0 !important;width:100% !important;margin:0 !important}' +
    '.noprint{display:none !important}}' +
    '</style></head><body>' +
    '<div class="card">' +
    '<div class="band"><span class="pill">ضمان 5 سنين</span><img src="' + e(origin) + '/assets/img/logo-lock.png" alt="InShield"><span style="width:' + '96' + 'px"></span></div>' +
    '<div class="body">' +
    '<h1>شهادة ضمان</h1><p class="sub">فيلم حماية داخلية — كيت مقصوص على مقاس العربية</p>' +
    '<div class="num"><b dir="ltr">' + e(num) + '</b><span>رقم الضمان</span></div>' +
    rows +
    (chips.length ? '<div class="pieces"><h2>القطع اللي اتركبت</h2><div class="chips">' + chips.map(function (c) { return '<span class="chip">' + e(c) + '</span>'; }).join('') + '</div></div>' : '') +
    (left ? '<div class="left"><div class="top"><div><div class="pct">' + left.pct + '%</div><div class="lbl">باقي من 5 سنين</div></div>' +
      '<div style="text-align:start"><div class="lbl">فاضل من الضمان</div><div class="rest">' + left.y + ' سنين و ' + left.m + ' شهر</div></div></div></div>' : '') +
    '</div>' +
    '<div class="foot"><b>InShield · إن شيلد</b><span>الضمان بيغطي عيب التركيب أو عيب الخامة. رقم العربية ورقم الضمان هما اللي بيتحققوا بيهم.</span></div>' +
    '</div><div class="noprint">' +
    '<button id="pdfbtn" type="button" onclick="window.print()" style="font:inherit;padding:12px 22px;border-radius:12px;border:0;background:#1f8b45;color:#fff;font-weight:700;cursor:pointer">حفظ الشهادة PDF</button>' +
    '<p class="muted" style="font-size:12px;color:#4c6a58;margin-top:8px">هتفتح شاشة الطباعة: اختار «حفظ PDF» أو «طبع»، والورقة A4 وبس الشهادة اللي هتطلع.</p>' +
    '<a id="pdflink" href="/api/cert.pdf?id=' + e(encodeURIComponent(String(rec.id || ''))) + '&t=' + e(certTok) + '" style="display:inline-block;margin-top:10px;padding:12px 22px;border-radius:12px;background:#12211a;color:#fff;font-weight:700;text-decoration:none">حفظ الشهادة PDF (ملف)</a>' +
    '<p class="muted" id="pdfnote" style="font-size:12px;color:#4c6a58;margin-top:6px">الزرار الغامق بينزّل الملف على طول. الزرار الأخضر للطباعة لو الملف مش عايز ينزل.</p></div>' +
    '</body></html>';
}

/* رقم الضمان والمتبقي منه: مصدر واحد، الصفحة والقايمة بياخدوا منه. */
/* رقم الضمان: ستة أرقام. السجلات القديمة اتطبع عليها رقم محسوب من الـid
   (دالة hash)، والرقم ده مينفعش يتغير - الشهادة في إيد العميل. فلو السجل
   شايل num بنستخدمه زي ما هو، ولو مش شايل (سجل قديم) بنحسب نفس الرقم القديم
   بالحرف. السجلات الجديدة بتاخد رقم متسلسل من العدّاد، مش من الـhash. */
function warrantyNum(rec) {
  const stored = rec && rec.num != null ? String(rec.num).trim() : '';
  if (/^\d{6}$/.test(stored)) return stored;
  let h = 0;
  const str = String(rec.id || rec.name || '');
  for (let k = 0; k < str.length; k++) h = (h * 31 + str.charCodeAt(k)) % 900000;
  return String(100000 + h);
}
/* أول رقم في السلسلة الجديدة: بيكمّل من أكبر رقم موجود في السجل، ومبيقلّش
   عن ٣٤١٣١٢ اللي اتكتب على الشهادة اللي شافها. الرقم المتسلسل بيتخزن في
   KV لوحده، فالرقم اللي اتمسح سجله مبيترجعش يتوزع على حد تاني. */
async function warrantyNextNum(env, items) {
  let seq = 0;
  try {
    const raw = await env.CATALOGUE_KV.get('warranty:seq');
    const n = parseInt(String(raw || ''), 10);
    if (isFinite(n) && n > seq) seq = n;
  } catch (e) {}
  /* السلسلة الجديدة بتبدأ من ٣٤١٣١٢ اللي اتكتب على الشهادة، مش من أكبر رقم
     قديم محسوب - الأرقام القديمة محسوبة بالـhash ومش سلسلة. والرقم اللي
     مستخدم في أي سجل بيتخطّى، فالرقم مبيتوزّعش مرتين. */
  const used = {};
  (items || []).forEach(function (x) { used[String(warrantyNum(x))] = 1; });
  let next = Math.max(seq, 341312) + 1;
  while (used[String(next)]) next++;
  try { await env.CATALOGUE_KV.put('warranty:seq', String(next)); } catch (e) {}
  return String(next);
}

/* تثبيت أرقام السجلات القديمة: السجل اللي اتطبع له رقم محسوب (من غير num
   متخزن) بيثبت نفس الرقم اللي اطبع عليه - مبيتغيّرش، لأن الشهادة في إيد
   العميل. بتحصل مرة واحدة، بعلم في التخزين، ومحسوبة في الذاكرة بعد كده. */
const WARRANTY_NUM_FLAG = 'warranty:numbered:v1';
let warrantyNumMem = null;
async function warrantyNumberOnce(env, items) {
  if (warrantyNumMem) return warrantyNumMem;
  const flag = await kvJson(env, WARRANTY_NUM_FLAG);
  if (flag && flag.done) { warrantyNumMem = flag; return flag; }
  if (!env.CATALOGUE_KV) return null;
  let numbered = 0, kept = 0;
  (items || []).forEach(function (r) {
    if (!r) return;
    if (/^\d{6}$/.test(String(r.num || '').trim())) { kept++; return; }
    r.num = warrantyNum(r);
    numbered++;
  });
  if (numbered) {
    await env.CATALOGUE_KV.put(WARRANTY_KEY, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items: items }));
    kvMemBust(WARRANTY_KEY);
  }
  const report = { done: true, at: new Date().toISOString(), numbered: numbered, kept: kept, total: (items || []).length };
  await env.CATALOGUE_KV.put(WARRANTY_NUM_FLAG, JSON.stringify(report));
  kvMemBust(WARRANTY_NUM_FLAG);
  warrantyNumMem = report;
  return report;
}
function warrantyLeft(rec) {
  if (!rec.at) return null;
  const at = new Date(rec.at);
  const end = new Date(at.getTime());
  end.setFullYear(end.getFullYear() + 5);
  const ms = Math.max(0, end.getTime() - Date.now());
  const months = Math.floor(ms / (30.44 * 864e5));
  return { y: Math.floor(months / 12), m: months % 12, pct: Math.max(0, Math.min(100, Math.round(ms / (5 * 365.25 * 864e5) * 100))) };
}
function warrantyPdfData(rec) {
  const chips = String(rec.pieces == null ? '' : rec.pieces).split(/[،,\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
  return certPdfData(rec, warrantyNum(rec), '', chips, warrantyLeft(rec));
}

/* لينك الشهادة: توقيع على السجل وصلاحيته أسبوع. اللينك بيتخدم من غير جلسة،
   عشان الموبايل ينزّل الملف على طول - والتوقيع هو اللي بيمنع أي حد يخمّن سجل
   حد تاني. */
async function certToken(env, id, expMs) {
  const exp = expMs || (Date.now() + 7 * 864e5);
  const secret = String(env.SESSION_SECRET || 'inshield-cert');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret + '|' + id + '|' + exp));
  const hex = Array.from(new Uint8Array(buf)).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  return String(exp) + '.' + hex;
}
async function certTokenOk(env, id, token) {
  const t = String(token || '');
  const dot = t.indexOf('.');
  if (dot < 1) return false;
  const exp = Number(t.slice(0, dot));
  if (!exp || exp < Date.now()) return false;
  const want = await certToken(env, id, exp);
  if (want.length !== t.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ t.charCodeAt(i);
  return diff === 0;
}

/* الشهادة كملف PDF من السيرفر: لينك عادي، الموبايل بينزّله على طول. الصورة
   اللي جواه هي اللي المتصفح رَسمها (هو اللي بيشكّل العربي صح)، والسيرفر بيلفّها
   في صفحة A4. مفيش خط ولا تشكيل هنا، فمفيش حرف بيطلع مربع. */
/* لينكات التواصل في صفحة الجراج وصفحة الضمان كانت href="#" ومفيش حاجة بتحطها:
   الصفحتين بيتخدموا من غير app.js اللي بيعمله في باقي الموقع. السكربت ده بيعمل
   نفس الحاجة من نفس الإعدادات، فمفيش نسخة تانية من الأرقام. */
const CONTACT_LINKS_JS = "(function(){var c=(window.INSHIELD_CONFIG||{}).contact||{};" +
  "if(!c.whatsapp&&!c.phoneIntl)return;" +
  "var m={wa:c.whatsapp?('https://wa.me/'+c.whatsapp):'',tel:c.phoneIntl?('tel:'+c.phoneIntl):'',fb:c.facebook||'',maps:c.mapsUrl||''};" +
  "[].forEach.call(document.querySelectorAll('[data-wa],[data-tel],[data-fb],[data-maps]'),function(a){" +
  "var k=a.hasAttribute('data-wa')?'wa':a.hasAttribute('data-tel')?'tel':a.hasAttribute('data-fb')?'fb':'maps';" +
  "if(!m[k])return;a.setAttribute('href',m[k]);" +
  "if(k==='wa'||k==='fb'||k==='maps')a.setAttribute('target','_blank');a.setAttribute('rel','noopener');});" +
  "[].forEach.call(document.querySelectorAll('[data-phone]'),function(e){if(c.phoneDisplay)e.textContent=c.phoneDisplay;});" +
  "})();";

/* الرسم التقيل (مكتبة الـPDF + الخطوط + تشكيل العربي) بقى في عامل تاني
   (inshield-certs)، عشان كود الموقع ما يتحمّلش ٤٫٥ م.ب مع كل تشغيل. الموقع
   بيبعت السجل جاهز والعامل بيرجّع الملف؛ نفس الكود ونفس الخطوط، فالملف هو هو.
   لو العامل مش مربوط أو وقع، بنرمي خطأ عشان الخطة البديلة (صورة الشهادة
   المخزّنة) تشتغل زي الأول. */
async function certWorker(env, path, init) {
  if (!env.CERTS) throw new Error("عامل الشهادات مش مربوط");
  const r = await env.CERTS.fetch("https://certs" + path, init);
  if (!r.ok) throw new Error("عامل الشهادات: " + r.status);
  return r;
}

async function renderCertViaWorker(env, rec, num) {
  const r = await certWorker(env, "/render", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ rec: rec, num: num })
  });
  return new Uint8Array(await r.arrayBuffer());
}

async function certPdfResponse(env, url, request) {
  const id = String(url.searchParams.get('id') || '');
  if (!(await certTokenOk(env, id, url.searchParams.get('t')))) return new Response('اللينك مش صالح', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const items = await warrantyList(env);
  const rec = items.filter(function (x) { return String(x.id) === id; })[0];
  const name = 'inshield-cert-' + (rec ? warrantyNum(rec) : id).replace(/[^A-Za-z0-9_-]/g, '') + '.pdf';
  const headers = {
    'content-type': 'application/pdf',
    'content-disposition': 'attachment; filename="' + name + '"',
    'cache-control': 'private, max-age=60',
    'x-robots-tag': 'noindex, nofollow'
  };
  /* الملف بيتكتب نص على السيرفر: عربي متشكّل صح، وحجم صغير، وبيتفتح على أي جهاز.
     الرسم بيتكاش في حافة كلاودفلير (مش في KV)، فالشهادة اللي بتتشاف تاني
     مبتكلفش أي عملية تخزين. مفتاح الكاش فيه الرقم وتاريخ آخر تعديل. */
  if (rec) {
    const num = warrantyNum(rec);
    const stamp = certStamp(rec, num);
    /* الملف بيتحفظ في التخزين أول ما الرسم ينجح مرة واحدة. عامل الشهادات
       بيسقط في التشغيل البارد لما الـCPU يعدّي الحد (المكتبة ٤٫٥ م.ب
       بتتحمّل مع أول طلب)، فكان التحميل بيرجع «الملف لسه بيتجهز» لكل
       الشهادات. بعد الحفظ، التحميل بقى قراية من التخزين - مفيش رسم خالص. */
    const pdfKey = certPdfKey(id, stamp);
    if (env.CATALOGUE_KV) {
      try {
        const saved = await env.CATALOGUE_KV.get(pdfKey, 'arrayBuffer');
        if (saved && saved.byteLength > 1000) return new Response(saved, { status: 200, headers: headers });
      } catch (e) { /* التخزين ما ردّش: نكمّل بالرسم */ }
    }
    let cacheKey = null;
    try { cacheKey = new Request(url.origin + '/api/cert.pdf?id=' + encodeURIComponent(id) + '&v=' + encodeURIComponent(stamp)); } catch (e) {}
    const edge = (typeof caches !== 'undefined' && caches && caches.default) ? caches.default : null;
    if (cacheKey && edge) { try { const hit = await edge.match(cacheKey); if (hit) return hit; } catch (e) {} }
    /* تلات محاولات: المحاولة اللي بتقع في تشغيل بارد اللي بعدها بتيجي على
       نسخة سخنة فبتنجح. */
    const pdf = await renderCertRetry(env, rec, num, 3);
    if (pdf) {
      const res = new Response(pdf, { status: 200, headers: headers });
      if (env.CATALOGUE_KV) { try { await env.CATALOGUE_KV.put(pdfKey, pdf.buffer); } catch (e) {} }
      if (cacheKey && edge) { try { await edge.put(cacheKey, res.clone()); } catch (e) {} }
      return res;
    }
  }
  let img = null;
  try { img = await env.CATALOGUE_KV.get('certimg:v1:' + id, 'arrayBuffer'); } catch (e) {}
  if (!img || !img.byteLength) return new Response('الملف مش جاهز دلوقتي. اضغط تاني بعد لحظة.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '2', 'cache-control': 'no-store' } });
  return new Response(buildPdfFromJpeg(new Uint8Array(img), 1240, 1754), { status: 200, headers: headers });
}

/* بصمة نسخة الشهادة: لو السجل اتعدّل، البصمة بتتغيّر والملف بيترسم من جديد. */
function certStamp(rec, num) {
  /* الرقم وتاريخ آخر تعديل والشهر. الشهر مش اليوم: الشهادة فيها «فاضل من
     الضمان كام»، فلازم تتجدد، بس مرة في الشهر كفاية - التجديد اليومي كان
     بيخلي الملف يترسم كل يوم من غير داعي، والرسم هو اللي كان بيسقط. */
  return [String(num == null ? '' : num), rec.updatedAt || rec.at || '', cairoToday().slice(0, 7)].join('|');
}
function stampHash(str) {
  let h = 0x811c9dc5;
  const t = String(str || '');
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
  return h.toString(36);
}
function certPdfKey(id, stamp) {
  return 'certpdf:v1:' + String(id || '') + ':' + stampHash(stamp);
}
async function renderCertRetry(env, rec, num, tries) {
  const n = tries || 1;
  for (let attempt = 0; attempt < n; attempt++) {
    try {
      const out = await renderCertViaWorker(env, rec, num);
      if (out && out.byteLength > 1000) return out;
    } catch (e) { /* المحاولة اللي بعدها */ }
    if (attempt < n - 1) await new Promise(function (r) { setTimeout(r, 200); });
  }
  return null;
}
/* تسخين ملفات الشهادات في الخلفية وقت ما اللوحة تفتح سجل الضمان: العميل
   اللي بينزّل شهادته بعد كده بياخدها من التخزين على طول. */
async function warmCerts(env, items) {
  if (!env.CATALOGUE_KV) return;
  let done = 0;
  for (const x of (items || [])) {
    if (done >= 3) break;
    const id = String((x && x.id) || '');
    if (!id) continue;
    const num = warrantyNum(x);
    const key = certPdfKey(id, certStamp(x, num));
    let have = null;
    try { have = await env.CATALOGUE_KV.get(key); } catch (e) { continue; }
    if (have) continue;
    done++;
    const pdf = await renderCertRetry(env, x, num, 2);
    if (pdf) { try { await env.CATALOGUE_KV.put(key, pdf.buffer); } catch (e) {} }
  }
}

/* شهادة نموذجية ببيانات مكتوبة، عشان نتأكد إن السيرفر بيرسم العربي صح
   على الحقيقي. مفيش فيها بيانات عميل ولا سجل حقيقي. */
async function certSampleResponse(env, request) {
  /* الشهادة النموذجية بتترسم في عامل الشهادات بنفس الكود القديم بالظبط،
     عشان مكتبة الـPDF ما ترجعش لكود الموقع. */
  const sample = await certWorker(env, "/sample", { method: "GET" });
  const pdf = await sample.arrayBuffer();
  return new Response(pdf, { status: 200, headers: {
    'content-type': 'application/pdf',
    'content-disposition': 'inline; filename="inshield-certificate-sample.pdf"',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow'
  } });
}

async function warrantyList(env) {
  const d = await kvJson(env, WARRANTY_KEY);
  return d && Array.isArray(d.items) ? d.items : [];
}

/* نسخة السجل في ريبو خاص على جيتهاب: ناقل تاني غير كلاودفلير، ومجاني.
   الريبو العام (الكتالوج) ممنوع فيه بيانات عملا. لو التوكن مش مسموح له
   بإنشاء ريبو أو الكتابة فيه، الدالة بترجع الخطأ والنسخة المحلية بتفضل شغّالة،
   واللوحة بتقول الحقيقة بدل ما تدّعي إن فيه نسخة. */
const WARRANTY_REPO_DEFAULT = 'inshield-warranty';

function warrantyCsv(items) {
  const q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
  const head = ['التاريخ', 'الاسم', 'التليفون', 'اللوحة', 'العربية', 'القطع'].map(q).join(',');
  const rows = items.map(function (x) {
    return [x.at, x.name, x.phone, x.plate, x.model, x.pieces].map(q).join(',');
  });
  return '\ufeff' + [head].concat(rows).join('\r\n') + '\r\n';
}

async function warrantyRepo(env) {
  const owner = String(env.GITHUB_OWNER || 'mahmoudsherif96');
  return owner + '/' + String(env.WARRANTY_REPO || WARRANTY_REPO_DEFAULT);
}

async function warrantyEnsureRepo(env, repo) {
  const r = await fetch('https://api.github.com/repos/' + repo, { headers: ghHeaders(env) });
  if (r.ok) return;
  if (r.status !== 404) throw new Error('github repo ' + r.status);
  const name = repo.split('/')[1];
  const made = await fetch('https://api.github.com/user/repos', {
    method: 'POST', headers: ghHeaders(env),
    body: JSON.stringify({ name: name, private: true, auto_init: true, description: 'InShield warranty register (private)' })
  });
  if (!made.ok) {
    const j = await made.json().catch(function () { return {}; });
    throw new Error('github create repo ' + made.status + ' ' + (j.message || ''));
  }
  await new Promise(function (res) { setTimeout(res, 1200); });
}

async function warrantyMirror(env, items) {
  if (!env.GITHUB_TOKEN) return { ok: false, error: 'توكن GitHub مش متظبط' };
  const repo = await warrantyRepo(env);
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const msg = 'warranty: ' + stamp + ' (' + items.length + ')';
  const files = [{ path: 'warranty.csv', content: warrantyCsv(items) }];
  /* الترتيب هنا هو الإصلاح: بنكتب الأول، وبنسأل عن إنشاء الريبو بس لو
     الكتابة قالت إن الريبو مش موجود (404). قبل كده كان بيسأل «الريبو موجود؟»
     وبعدين ينشئه - وجيت هب بيرجّع 404 للتوكن اللي مش شايف الريبو، فكل حفظ
     كان بيحاول ينشئ ريبو موجود بالفعل، وبيفشل بـ403، واللوايح بتقول للراجل
     إن النسخة الخارجية وقعت وهو ملهاش ذنب.
     لو الريبو موجود والتوكن مش مسموح له بيه، الكتابة نفسها هي اللي هتقول. */
  try {
    try {
      const commit = await commitFiles(env, msg, files, { repo: repo, branch: 'main', attempts: 2 });
      return { ok: true, repo: repo, commit: commit && commit.url };
    } catch (e) {
      const m = String((e && e.message) || e);
      if (!/ 404(\s|$)/.test(m)) throw e;
      await warrantyEnsureRepo(env, repo);
      const commit = await commitFiles(env, msg, files, { repo: repo, branch: 'main', attempts: 2 });
      return { ok: true, repo: repo, commit: commit && commit.url };
    }
  } catch (e) {
    const m = String((e && e.message) || e);
    /* رسالة بتقول السبب الحقيقي، مش رسالة إنشاء ريبو مش مفهومة */
    let why = m;
    if (/create repo 403/.test(m)) why = 'التوكن مش مسموح له بإنشاء ريبو';
    else if (/ 404(\s|$)/.test(m)) why = 'الريبو الخاص ' + repo + ' مش ظاهر للتوكن (محتاج صلاحية عليه)';
    else if (/ 401(\s|$)| 403(\s|$)/.test(m)) why = 'التوكن مش مسموح له بالكتابة في ' + repo;
    return { ok: false, repo: repo, error: why };
  }
}

function warrantyClean(raw) {
  const s = function (v, n) { return String(v == null ? '' : v).trim().slice(0, n); };
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    name: s(src.name, 80),
    phone: s(src.phone, 30),
    plate: s(src.plate, 20),
    model: s(src.model, 80),
    year: s(src.year, 4),
    vin: s(src.vin, 40),
    kit: s(src.kit, 120),
    pieces: s(src.pieces, 300),
    installer: s(src.installer, 80)
  };
}
const BACKUP_BRANCH = 'backup';

async function ensureBranch(env, repo, branch) {
  const r = await fetch('https://api.github.com/repos/' + repo + '/git/ref/heads/' + branch, { headers: ghHeaders(env) });
  if (r.ok) return;
  if (r.status !== 404) throw new Error('github ref ' + r.status);
  const mainRef = await fetch('https://api.github.com/repos/' + repo + '/git/ref/heads/main', { headers: ghHeaders(env) });
  if (!mainRef.ok) throw new Error('github main ref ' + mainRef.status);
  const main = await mainRef.json();
  const made = await fetch('https://api.github.com/repos/' + repo + '/git/refs', {
    method: 'POST', headers: ghHeaders(env),
    body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: main.object.sha })
  });
  if (!made.ok) throw new Error('github create branch ' + made.status + ' ' + (await made.text()).slice(0, 120));
}

async function runKvBackup(env) {
  const repo = env.GITHUB_REPO || 'mahmoudsherif96/inshield-catalogue';
  const status = { at: new Date().toISOString(), keys: {}, images: 0, ok: false, error: null };
  const files = [];
  try {
    for (const k of BACKUP_KEYS) {
      const v = await env.CATALOGUE_KV.get(k);
      if (v === null) { status.keys[k] = 'absent'; continue; }
      files.push({ path: 'backups/' + k.replace(/[/:]/g, '_') + '.json', content: v });
      status.keys[k] = v.length;
    }
    let cursor = null;
    do {
      const page = await env.CATALOGUE_KV.list({ prefix: 'img:', limit: 1000, cursor: cursor || undefined });
      for (const key of page.keys) {
        const buf = await env.CATALOGUE_KV.get(key.name, 'arrayBuffer');
        if (!buf) continue;
        files.push({ path: 'backups/img/' + key.name.slice(4), content: new Uint8Array(buf) });
        status.images++;
      }
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
    status.ok = true;
    files.push({ path: 'backups/_status.json', content: JSON.stringify(status, null, 2) + '\n' });
    await ensureBranch(env, repo, BACKUP_BRANCH);
    const commit = await commitFiles(env, 'backup: ' + status.at, files, { branch: BACKUP_BRANCH });
    status.commit = commit && commit.sha;
  } catch (e) {
    /* فشل النسخة لازم يبان: بنكتب الحالة في التخزين حتى لو الكوميت نفسه فشل.
       العلامة اللي حد بيشوفها: آخر كوميت على فرع backup — لو وقف، النسخة وقفت. */
    status.error = String((e && e.message) || e);
    files.push({ path: 'backups/_status.json', content: JSON.stringify(status, null, 2) + '\n' });
    try { await commitFiles(env, 'backup FAILED: ' + status.at, files, { branch: BACKUP_BRANCH }); } catch (e2) {}
  }
  try { await env.CATALOGUE_KV.put('backup:last', JSON.stringify(status)); } catch (e) {}
  return status;
}

export default {
  /* كرون كلاودفلير: نسخة احتياطية من حالة البانل. مش بتلمس الموقع. */
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runKvBackup(env));
    /* نسخة سجل الضمان في الريبو الخاص، كل ٦ ساعات، حتى لو محدش فتح اللوحة. */
    ctx.waitUntil((async function () {
      try {
        const items = await warrantyList(env);
        if (items.length) await warrantyMirror(env, items);
      } catch (e) { /* النسخة الجاية تحاول تاني */ }
    })());
  },
  async fetch(request, env, ctx) {
    return withSecurityHeaders(await handleRequest(request, env, ctx));
  }
};
