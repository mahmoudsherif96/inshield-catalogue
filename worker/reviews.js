/* التقييمات: ملفين، وحقيقة واحدة.
   reviews.json هو تقييم الهيدر (الرقم والعدد واللينك)، و google-reviews.json هو
   السلايدر (نفس الرقم والعدد + كروت الآراء). الخمسة المشتركين بينهم بيتكتبوا من
   مكان واحد بس: التجميع في اللوحة، وبعدين الملفين بيتكتبوا في كوميت واحد.
   tools/check-reviews.mjs بيفشل الديبلوي لو اختلفوا، وبيقول أنهي حقل. */

/* الحقول المشتركة. الـurl مش منهم: في reviews.json هو لينك «اكتب تقييم»، وفي
   google-reviews.json هو لينك صفحة المكان. حاجتين مختلفتين، مش حقل واحد. */
export const SHARED = ['rating', 'count', 'listing', 'readAt'];

export function validateAggregate(a) {
  const raw = a || {};
  const rating = Number(raw.rating);
  const count = parseInt(raw.count, 10);
  const listing = String(raw.listing || '').trim();
  const url = String(raw.url || '').trim();
  const readAt = String(raw.readAt || '').trim();
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) return { ok: false, error: 'التقييم لازم يكون رقم من ٠ لـ ٥' };
  if (!Number.isFinite(count) || count < 0 || count > 100000) return { ok: false, error: 'عدد التقييمات لازم يكون رقم' };
  if (!listing) return { ok: false, error: 'اسم المكان مطلوب' };
  if (listing.length > 80) return { ok: false, error: 'اسم المكان طويل' };
  if (url && !/^https:\/\//i.test(url)) return { ok: false, error: 'اللينك لازم يبدأ بـ https://' };
  if (url && !/(google\.|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(url)) return { ok: false, error: 'اللينك لازم يكون لينك جوجل' };
  if (readAt && !/^\d{4}-\d{2}-\d{2}$/.test(readAt)) return { ok: false, error: 'تاريخ القراءة لازم يكون YYYY-MM-DD' };
  return {
    ok: true,
    aggregate: {
      rating: Math.round(rating * 10) / 10,
      count: count,
      listing: listing,
      url: url,
      readAt: readAt
    }
  };
}

export function validateCards(list) {
  if (!Array.isArray(list)) return { ok: false, error: 'الكروت مش مقروءة' };
  if (list.length > 60) return { ok: false, error: 'أقصى عدد كروت ٦٠' };
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i] || {};
    const name = String(c.name || '').trim();
    const date = String(c.date || '').trim();
    const text = c.text == null ? null : String(c.text).trim();
    const rating = parseInt(c.rating, 10);
    if (!name) return { ok: false, error: 'كارت ' + (i + 1) + ': الاسم مطلوب' };
    if (name.length > 60) return { ok: false, error: 'كارت ' + (i + 1) + ': الاسم طويل' };
    if (!(rating >= 1 && rating <= 5)) return { ok: false, error: 'كارت ' + (i + 1) + ': التقييم من ١ لـ ٥' };
    if (text && text.length > 1200) return { ok: false, error: 'كارت ' + (i + 1) + ': الكلام طويل' };
    const rec = { name: name, rating: rating, date: date };
    if (text) rec.text = text;
    if (c.id) rec.id = String(c.id).slice(0, 120);
    out.push(rec);
  }
  return { ok: true, cards: out };
}

/* بيبني الملفين من حقيقة واحدة، وبيحافظ على أي حقل تاني كان فيهم. */
export function buildFiles(aggregate, cards, prevReviews, prevGoogle) {
  const a = aggregate;
  const reviewsJson = Object.assign({}, prevReviews || {}, {
    rating: a.rating,
    count: a.count,
    listing: a.listing,
    readAt: a.readAt
  });
  const googleJson = Object.assign({}, prevGoogle || {}, {
    listing: a.listing,
    rating: a.rating,
    count: a.count,
    readAt: a.readAt,
    reviews: cards.map((c) => Object.assign({}, c))
  });
  if (!googleJson.source) googleJson.source = 'خرائط Google';
  return { reviewsJson: reviewsJson, googleJson: googleJson };
}

/* الفحص: بيقول أنهي حقل و أنهي ملفين. */
export function compareFiles(reviewsJson, googleJson) {
  const bad = [];
  for (const f of SHARED) {
    const a = reviewsJson ? reviewsJson[f] : undefined;
    const b = googleJson ? googleJson[f] : undefined;
    if (String(a == null ? '' : a) !== String(b == null ? '' : b)) {
      bad.push({ field: f, reviews: a, google: b });
    }
  }
  return { ok: bad.length === 0, mismatches: bad };
}
