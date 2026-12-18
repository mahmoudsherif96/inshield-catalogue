/* سابقة الأعمال: assets/data/gallery.json هو المصدر الوحيد. الموقع بيرسم الشبكة
   من الملف ده في المتصفح، فاللوحة بتكتب الملف وبس - مفيش HTML بيتولد هنا.
   الشيت اللي كان مسار تاني اتشال، عشان ما يبقاش فيه كاتبين لحاجة واحدة. */

export const MAX_ITEMS = 24;

const IMG_RE = /^assets\/(?:media|video|img)\/[A-Za-z0-9._\/-]+\.(?:jpg|jpeg|png|webp|avif)$/i;
const VID_RE = /^assets\/(?:media|video)\/[A-Za-z0-9._\/-]+\.(?:mp4|webm)$/i;
const FB_RE = /^https:\/\/(?:www\.)?(?:facebook\.com|fb\.watch)\/[A-Za-z0-9._\/?=&%-]+$/i;

/* قص الصورة لكل مقاس: نقطة التركيز نسبة مئوية جوه الإطار، والزوم من ١ لـ٢.٥.
   بيتحفظ مع البند في gallery.json والموقع بيقريه. الضبط الافتراضي بيتشال. */
function normCrop(c) {
  if (!c || typeof c !== 'object') return null;
  const n = (v, d, lo, hi) => { const q = Number(v); return isFinite(q) ? Math.max(lo, Math.min(hi, q)) : d; };
  const one = (o) => {
    if (!o || typeof o !== 'object') return { x: 50, y: 50, z: 1 };
    return { x: Math.round(n(o.x, 50, 0, 100)), y: Math.round(n(o.y, 50, 0, 100)), z: Math.round(n(o.z, 1, 1, 2.5) * 100) / 100 };
  };
  const m = one(c.m), d = one(c.d);
  if (m.x === 50 && m.y === 50 && m.z === 1 && d.x === 50 && d.y === 50 && d.z === 1) return null;
  return { m: m, d: d };
}

export function validateItems(list) {
  if (!Array.isArray(list)) return { ok: false, error: 'البنود مش مقروءة' };
  if (list.length > MAX_ITEMS) return { ok: false, error: 'أقصى عدد ' + MAX_ITEMS + ' بند' };
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const raw = list[i] || {};
    const n = i + 1;
    const type = String(raw.type || '').trim().toLowerCase();
    if (type !== 'photo' && type !== 'video' && type !== 'fb') return { ok: false, error: 'بند ' + n + ': النوع لازم صورة أو فيديو أو فيديو فيسبوك' };
    const src = String(raw.src || '').trim();
    if (!src) return { ok: false, error: 'بند ' + n + ': مفيش ملف أو لينك' };
    const poster = String(raw.poster || '').trim();
    if (type === 'photo' && !IMG_RE.test(src)) return { ok: false, error: 'بند ' + n + ': الصورة لازم تكون تحت assets/media/ أو assets/img/' };
    if (type === 'video') {
      if (!VID_RE.test(src)) return { ok: false, error: 'بند ' + n + ': الفيديو لازم يكون تحت assets/video/ أو assets/media/ وبصيغة mp4 أو webm' };
      if (!IMG_RE.test(poster)) return { ok: false, error: 'بند ' + n + ': الفيديو لازم معاه صورة غلاف' };
    }
    if (type === 'fb' && !FB_RE.test(src)) return { ok: false, error: 'بند ' + n + ': اللينك لازم يكون لينك فيديو على فيسبوك' };
    const capAr = String(raw.capAr || '').trim();
    const capEn = String(raw.capEn || '').trim();
    if (capAr.length > 140 || capEn.length > 140) return { ok: false, error: 'بند ' + n + ': الكلام طويل (١٤٠ حرف أقصى)' };
    const fit = String(raw.fit || '').trim().toLowerCase();
    if (fit && fit !== 'contain') return { ok: false, error: 'بند ' + n + ': طريقة العرض لازم تكون فاضي أو contain' };
    const model = String(raw.model || '').trim();
    if (model.length > 80) return { ok: false, error: 'بند ' + n + ': اسم الموديل طويل' };
    const item = { type: type, src: src };
    if (type === 'video') item.poster = poster;
    if (type === 'photo' && fit) item.fit = fit;
    const crop = normCrop(raw.crop);
    if (crop) item.crop = crop;
    item.capAr = capAr;
    item.capEn = capEn;
    if (model) item.model = model;
    out.push(item);
  }
  return { ok: true, items: out };
}
