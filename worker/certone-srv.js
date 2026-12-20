/* غلاف الشهادة على السيرفر: بيجيب الخطوط والختم من أصول الموقع، وبيحوّل
   سجل الضمان لبيانات الشهادة، وبيرسم بنفس الكود اللي رسم النسخة المعتمدة. */
import { renderCertPdf } from './vendor/certone-bundle.js';
import { warrantyWindow, cairoToday } from './certdates.js';

const FONTS = {
  laR: '/assets/fonts/quicksand-la-400.ttf',
  laM: '/assets/fonts/quicksand-la-500.ttf',
  laB: '/assets/fonts/quicksand-la-700.ttf',
  arR: '/assets/fonts/cert-ar-400.ttf',
  arB: '/assets/fonts/cert-ar-700.ttf',
  kufiR: '/assets/fonts/notokufi-ar-400.ttf',
  kufiB: '/assets/fonts/notokufi-ar-700.ttf'
};
const IMAGES = { mark: '/assets/img/cert-seal-mark.png', lock: '/assets/img/cert-lockup.png' };
const cache = {};

async function asset(env, request, path) {
  if (cache[path]) return cache[path];
  const res = await env.ASSETS.fetch(new Request(new URL(path, request.url).toString()));
  if (!res.ok) throw new Error('asset ' + path + ' ' + res.status);
  const b = new Uint8Array(await res.arrayBuffer());
  cache[path] = b;
  return b;
}

/* القطع بتتخزن مفصولة بفاصلة أو سطر، والچيب بيتكتب بنقطة في النص. */
function piecesLine(v) {
  return String(v == null ? '' : v).split(/[،,\n]/).map(function (x) { return x.trim(); }).filter(Boolean).join(' · ');
}

export function certRecFrom(rec, num) {
  const v = function (x) { return String(x == null ? '' : x).trim(); };
  return {
    num: String(num == null ? '' : num),
    name: v(rec.name), phone: v(rec.phone), plate: v(rec.plate), model: v(rec.model),
    year: v(rec.year), vin: v(rec.vin), kit: v(rec.kit),
    pieces: piecesLine(rec.pieces), installer: v(rec.installer),
    fitted: rec.at ? String(rec.at) : '', now: cairoToday()
  };
}

export async function buildCertOne(env, request, rec, num) {
  const fonts = {};
  for (const k of Object.keys(FONTS)) fonts[k] = await asset(env, request, FONTS[k]);
  const mark = await asset(env, request, IMAGES.mark);
  const lock = await asset(env, request, IMAGES.lock);
  const out = await renderCertPdf({ rec: certRecFrom(rec, num), fonts: fonts, mark: mark, lock: lock });
  return out.bytes;
}

export { warrantyWindow, cairoToday };
