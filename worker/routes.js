/* مسارات حقيقية بدل الـhash.
   الحقيقة الواحدة هنا: slug() و pathFor() و resolve() — العامل والخريطة
   والاختبارات كلهم بيستخدموا الدوال دي، فمفيش نسخة تانية تتفرّق عنها.

   الصيغة: /brands/<brand>/<slug>، والslug هو id الموديل من غير بادئة الماركة
   ومن غير الزيادة اللي سابها المصدر (interior-protection-kit وأخواتها)،
   وبعد طي أي سنة مكررة ورا بعضها. */

const NOISE = [
  '-interior-protection-kit-pre-cut-film',
  '-interior-protection-kit',
  '-interior-protection-pre-cut-film',
  '-interior-protection',
  '-protection-kit-pre-cut-film',
  '-protection-kit',
  '-pre-cut-film'
];

/* تصحيح سنة في الـslug من غير لمس الـid: الـid مفتاح البيانات والصور،
   والـslug هو العنوان اللي الناس بتشوفه. الجدول ده المصدر الوحيد للتصحيح،
   وكل شكل قديم بيفضل بيتحل عشان يتحوّل 301 على الصح. */
export const SLUG_FIX = {
  'nissan-juke-2021-2026': 'juke-2025-2026',
  'jac-js6-2020-2026': 'js6-2020-2024',
  'mitsubishi-outlander-sport-2025-2026': 'outlander-sport-2025-2027',
  'lexus-ls-2022-2023': 'ls-2022-2024'
};

export function slug(brandId, modelId) {
  const fixed = SLUG_FIX[String(modelId || '')];
  if (fixed) return fixed;
  return slugBase(brandId, modelId);
}

export function slugBase(brandId, modelId) {
  let s = String(modelId || '');
  const b = String(brandId || '');
  if (b && s.indexOf(b + '-') === 0) s = s.slice(b.length + 1);
  /* الزيادة بتتشال من أي مكان، مش من آخر الاسم بس: فيه ids زي
     bentley-continental-gt-type1-interior-protection-kit-2020-2024
     الزيادة في وسطها والسنين بعدها. */
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of NOISE) {
      const i = s.indexOf(n);
      if (i > -1) { s = s.slice(0, i) + s.slice(i + n.length); changed = true; }
    }
  }
  /* سنة مكررة ورا بعضها: 2025-2025-2027 -> 2025-2027 */
  s = s.replace(/\b((?:19|20)\d{2})-\1\b/g, '$1');
  return s.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

export function pathFor(brandId, modelId) {
  return '/brands/' + encodeURIComponent(brandId) + '/' + slug(brandId, modelId);
}

export function brandPath(brandId) { return '/brands/' + encodeURIComponent(brandId); }

export const SECTIONS = ['brands', 'models', 'electric', 'material', 'work', 'search', 'credits'];

/* فهرس المسارات: بيتبني مرة من الكتالوج، ومفتاحه لكل ماركة:
   الslug -> id الموديل، وكمان بقية الid زي ما هي (لينك مكتوب بالإيد). */
export function buildIndex(cat) {
  const brands = {};
  const order = [];
  for (const b of (cat && cat.brands) || []) {
    if (!b || !b.id) continue;
    const map = {};
    for (const m of (b.models || [])) {
      if (!m || !m.id) continue;
      const s = slug(b.id, m.id);
      if (!map[s]) map[s] = m.id;
      /* الشكل القديم قبل تصحيح السنة: لازم يفضل بيتحل عشان يتحوّل 301. */
      const legacy = slugBase(b.id, m.id);
      if (!map[legacy]) map[legacy] = m.id;
      const raw = String(m.id).indexOf(b.id + '-') === 0 ? String(m.id).slice(b.id.length + 1) : String(m.id);
      if (!map[raw]) map[raw] = m.id;
      /* الأشكال القديمة: الـid كامل، والموديل مكتوب بالماركة قبله (bmw-x3-2026-2027).
         كلهم بيتحوّلوا 301 على الصيغة الصح بدل 404. */
      if (!map[String(m.id).toLowerCase()]) map[String(m.id).toLowerCase()] = m.id;
      const pref = (b.id + '-' + s).toLowerCase();
      if (!map[pref]) map[pref] = m.id;
      /* الـhandle الكامل (بزيادة interior-protection-kit وأخواتها) كان بيدي 404. */
      if (m.handle && !map[String(m.handle).toLowerCase()]) map[String(m.handle).toLowerCase()] = m.id;
    }
    brands[b.id] = map;
    order.push(b.id);
  }
  return { brands, order, models: countModels(cat) };
}

function countModels(cat) {
  let n = 0;
  for (const b of (cat && cat.brands) || []) n += (b.models || []).length;
  return n;
}

/* resolve(pathname) -> {kind, ...} أو null لو مش صفحة معروفة. */
export function resolve(index, pathname) {
  const parts = String(pathname || '/').split('/').filter(Boolean);
  if (!parts.length) return { kind: 'home' };
  const head = parts[0].toLowerCase();
  if (SECTIONS.indexOf(head) > -1 && parts.length === 1) return { kind: 'section', name: head };
  if (head === 'years' && parts.length === 2 && /^\d{4}$/.test(parts[1])) return { kind: 'year', year: Number(parts[1]) };
  if (head === 'brands' && parts.length >= 2) {
    const brandId = decodeURIComponent(parts[1]).toLowerCase();
    const map = index.brands[brandId];
    if (!map) return null;
    if (parts.length === 2) return { kind: 'brand', brandId };
    const want = decodeURIComponent(parts.slice(2).join('-')).toLowerCase();
    const modelId = map[want];
    if (!modelId) return null;
    return { kind: 'model', brandId, modelId };
  }
  return null;
}
