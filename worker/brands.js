/* الماركات: الاسم العربي والاسم اللاتيني والترتيب، والعلامة لو حب يغيّرها.

   الكتالوج هو المصدر: ٨٤ ماركة، كل واحدة ليها id ثابت واسم عربي واسم لاتيني،
   والعلامات في brand-logos.json لوحدها. التعديل هنا ما بيمسّش الـid: الاسم
   بس، والترتيب، والعلامة. الـid هو اللي المسارات (/brands/<id>) والموديلات
   بتشاور عليه، فلو اتغير أي حاجة بتتكسر.

   زي الأسئلة الشائعة: أي تعديل بيتحفظ في مسودة، والموقع ما بيتغيرش غير لما
   ينشر. والاسم الفاضي بيترفض بدل ما يتصلح لوحده. */

export const MAX_BRAND_NAME = 60;

function clean(s) {
  return String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
}

/* قايمة الماركات اللي في الكتالوج، بترتيبها. دي "اللي في الريبو" وبتتستخدم
   كأساس للمقارنة ولمعرفة هل فيه تعديل ولا لأ. */
export function shippedBrands(cat) {
  const out = [];
  for (const b of (cat && cat.brands) || []) {
    if (!b || !b.id) continue;
    out.push({ id: String(b.id), ar: String(b.ar == null ? '' : b.ar), name: String(b.name == null ? '' : b.name) });
  }
  return out;
}

/* بيرجع {ok, error, names, order}. names مفتاحها الـid، وorder قايمة ids
   بترتيب العرض. أي id مش في الكتالوج بيترفض: التعديل مش بيعمل ماركة جديدة. */
export function validateBrands(input, known) {
  const ids = {};
  for (const id of known || []) ids[id] = 1;
  const doc = input && typeof input === 'object' ? input : {};
  const names = {};
  const raw = doc.names && typeof doc.names === 'object' ? doc.names : {};
  for (const id of Object.keys(raw)) {
    if (!ids[id]) return { ok: false, error: 'ماركة مش موجودة: ' + id };
    const row = raw[id] || {};
    const ar = clean(row.ar);
    const name = clean(row.name);
    if (!ar) return { ok: false, error: 'الاسم العربي فاضي لماركة: ' + id };
    if (ar.length > MAX_BRAND_NAME) return { ok: false, error: 'الاسم العربي طويل أوي: ' + id };
    if (name.length > MAX_BRAND_NAME) return { ok: false, error: 'الاسم اللاتيني طويل أوي: ' + id };
    names[id] = { ar: ar, name: name };
  }
  let order = [];
  if (Array.isArray(doc.order)) {
    const seen = {};
    for (const rawId of doc.order) {
      const id = String(rawId == null ? '' : rawId).trim();
      if (!id || seen[id]) continue;
      if (!ids[id]) return { ok: false, error: 'ترتيب فيه ماركة مش موجودة: ' + id };
      seen[id] = 1;
      order.push(id);
    }
  }
  return { ok: true, names: names, order: order };
}

/* التطبيق على الكتالوج قبل ما يتخدم: الاسمين، وبعدين الترتيب.
   الترتيب الناقص (ماركة مش مذكورة) بيفضل في مكانه بعد المرتبين. */
export function applyBrands(data, doc) {
  if (!data || !Array.isArray(data.brands) || !doc) return data;
  const names = doc.names && typeof doc.names === 'object' ? doc.names : {};
  for (const b of data.brands) {
    const n = names[b && b.id];
    if (!n) continue;
    if (n.ar) b.ar = n.ar;
    if (n.name) b.name = n.name;
  }
  const order = Array.isArray(doc.order) ? doc.order : [];
  if (order.length) {
    const rank = {};
    order.forEach(function (id, i) { rank[id] = i; });
    const at = function (b) { const r = rank[b && b.id]; return r === undefined ? order.length + 1e6 : r; };
    data.brands.sort(function (a, b) { return at(a) - at(b); });
  }
  return data;
}

/* العلامة: الملف بيتحفظ في التخزين واسمه بيتحفظ هنا. null معناها "رجّع
   العلامة الأصلية"، فبنشيل التعديل وبنسبة الملف اللي في brand-logos.json. */
export function applyBrandMarks(logoDoc, marks) {
  if (!logoDoc || !marks || typeof marks !== 'object') return logoDoc;
  if (!logoDoc.brands || typeof logoDoc.brands !== 'object') logoDoc.brands = {};
  for (const id of Object.keys(marks)) {
    const file = marks[id];
    if (file === null) continue;
    if (typeof file !== 'string' || !file) continue;
    const row = logoDoc.brands[id] || (logoDoc.brands[id] = { plate: 'light' });
    row.file = file;
  }
  return logoDoc;
}

/* الملف اللي بيتخزن لازم يكون اللي اللوحة رفعته: نفس المسار اللي بيخدمه
   serveKit من التخزين. أي حاجة تانية بتترفض. */
export function isUploadedMark(file) {
  return /^assets\/img\/brands\/admin-[A-Za-z0-9._-]+\.(?:png|jpg|jpeg|webp|svg)$/i.test(String(file || ''));
}

/* والعلامة الأصلية مقبولة كقيمة كمان: «رجّع العلامة الأصلية» بيبعت مسار
   الملف اللي في الريبو، ولازم يعدّي. الحاجة الوحيدة اللي بتترفض هي مسار
   بره مجلد علامات الماركات (لينك خارجي، أو ../). */
export function isBrandMark(file) {
  return /^assets\/img\/brands\/[A-Za-z0-9._-]+\.(?:png|jpg|jpeg|webp|svg)$/i.test(String(file || ''));
}

export function validateMarks(input) {
  const out = {};
  const raw = input && typeof input === 'object' ? input : {};
  for (const id of Object.keys(raw)) {
    const file = raw[id];
    if (file === null) { out[id] = null; continue; }
    if (!isBrandMark(file)) return { ok: false, error: 'ملف العلامة مش من مجلد الماركات: ' + id };
    out[id] = String(file);
  }
  return { ok: true, marks: out };
}
