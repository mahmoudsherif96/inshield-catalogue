/* الأسئلة الشائعة: الصفوف بقت بيانات في assets/data/faq.json، و index.html
   بيتولد منها بنفس الدالة اللي اللوحة بتنشر بيها. الشرط زي السلايدر: الناتج
   لازم يطابق اللي في الصفحة حرف بحرف، عشان الشكل ما يتغيرش من غير ما حد يطلب.

   الصفوف دي كلامه هو. الكود ده ما بيكتبش سؤال ولا بيحسّن جواب: بياخد اللي
   في الملف زي ما هو، وبيرفض الصف الفاضي بدل ما يسيبه يتحفظ. */

export const MAX_FAQ = 12;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function renderFaq(items) {
  /* المفتاح الإنجليزي هو نص السؤال العربي نفسه: قاموس الترجمة في app.js
     بيتفتش بالمفتاح ده، فالسؤال المعروف بيتترجم زي ما هو، والسؤال اللي هو
     كتبه أو غيّره بيفضل عربي لحد ما حد يترجمه — أحسن من ترجمة قديمة غلط. */
  const rows = items.map((x) =>
    '        <details class="faq"><summary data-i18n="' + esc(x.q) + '">' + esc(x.q) + '</summary><p data-i18n="' + esc(x.a) + '">' + esc(x.a) + '</p></details>'
  ).join('\n');
  return '      <div class="faq-list">\n' + rows + '\n      </div>';
}

export function replaceFaq(html, items) {
  const start = html.indexOf('      <div class="faq-list">');
  if (start === -1) return null;
  const endMark = '      </div>';
  const end = html.indexOf(endMark, start);
  if (end === -1) return null;
  return html.slice(0, start) + renderFaq(items) + html.slice(end + endMark.length);
}

/* بيرجع {ok, error, items}. أي صف ناقص بيرجع خطأ بالعربي بدل ما يتصلح لوحده. */
export function validateFaq(list) {
  if (!Array.isArray(list)) return { ok: false, error: 'الأسئلة مش مقروءة' };
  if (!list.length) return { ok: false, error: 'لازم سؤال واحد على الأقل' };
  if (list.length > MAX_FAQ) return { ok: false, error: 'أقصى عدد أسئلة ' + MAX_FAQ };
  const out = [];
  const seen = {};
  for (let i = 0; i < list.length; i++) {
    const raw = list[i] || {};
    const q = String(raw.q == null ? '' : raw.q).trim().replace(/\s+/g, ' ');
    const a = String(raw.a == null ? '' : raw.a).trim().replace(/\s+/g, ' ');
    const n = i + 1;
    if (!q) return { ok: false, error: 'السؤال رقم ' + n + ' فاضي. اكتب السؤال أو شيل الصف.' };
    if (!a) return { ok: false, error: 'جواب السؤال رقم ' + n + ' فاضي. اكتب الجواب أو شيل الصف.' };
    if (q.length < 3) return { ok: false, error: 'السؤال رقم ' + n + ' قصير أوي' };
    if (q.length > 160) return { ok: false, error: 'السؤال رقم ' + n + ' طويل أوي، ١٦٠ حرف كفاية' };
    if (a.length > 700) return { ok: false, error: 'جواب السؤال رقم ' + n + ' طويل أوي، ٧٠٠ حرف كفاية' };
    let id = String(raw.id == null ? '' : raw.id).trim();
    if (!/^faq-[a-z0-9]{1,12}$/.test(id) || seen[id]) id = 'faq-' + Date.now().toString(36) + n;
    seen[id] = 1;
    out.push({ id: id, q: q, a: a });
  }
  return { ok: true, items: out };
}

export function faqFromDoc(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const list = Array.isArray(doc.items) ? doc.items : (Array.isArray(doc.faq) ? doc.faq : null);
  if (!list) return null;
  const v = validateFaq(list);
  return v.ok ? v.items : null;
}
