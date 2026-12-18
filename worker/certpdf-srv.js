/* شهادة الضمان كملف PDF حقيقي، بيتعمل على السيرفر من نص، مش من صورة.
   المتصفح على الموبايل بيمنع أي ملف بيتعمل من الصفحة نفسها، فالملف لازم
   يطلع من السيرفر على لينك عادي. pdf-lib + fontkit بيعملوا تشكيل العربي
   بنفسهم، فالنص بيتكتب خام زي ما هو من غير أي معالجة قبله.

   الخطوط: Noto Sans Arabic للنص العربي (مفيهوش حروف لاتيني) و Liberation
   Sans للاتيني والأرقام. الاتنين بيتقروا من ملفات الموقع وقت الطلب، فمش
   داخلين في حجم الـWorker. */
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const A4 = { w: 595.276, h: 841.89 };
const M = 42;                      /* الهامش */
const INK = rgb(0.07, 0.13, 0.1);
const SOFT = rgb(0.3, 0.42, 0.35);
const GREEN = rgb(0.12, 0.55, 0.27);
const LINE = rgb(0.91, 0.94, 0.92);
const BAND = rgb(0.04, 0.06, 0.05);

const AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LAT = /[0-9A-Za-z\u00C0-\u024F]/;

/* الخطوط بتتحمّل مرة واحدة للـisolate وبعد كده بتفضل في الذاكرة */
const fontCache = {};
async function bytes(env, request, name) {
  if (fontCache[name]) return fontCache[name];
  const res = await env.ASSETS.fetch(new Request(new URL('/assets/fonts/' + name, request.url).toString()));
  if (!res.ok) throw new Error('font ' + name + ' ' + res.status);
  const b = new Uint8Array(await res.arrayBuffer());
  fontCache[name] = b;
  return b;
}

/* تقسيم السطر لِقطع عربي/لاتيني. علامات الترقيم والمسافات بتفضل مع القطعة
   اللي قبلها، عشان المسافة تتحسب في مكانها. */
/* المسافة بتتحسب بين الكلمات كمسافة حقيقية، مش كحرف جوّه سطر عربي: المتصفح
   والخطوط بيقلموا المسافة اللي في آخر السطر، فكانت الكلمة ورقمها يلزقوا. */
function words(text) {
  return String(text == null ? '' : text).split(/\s+/).filter(function (w) { return w.length; });
}

function makeKit(page, ar, arB, la, laB) {
  const font = (kind, bold) => (kind === 'ar' ? (bold ? arB : ar) : (bold ? laB : la));
  const gap = (size) => ar.widthOfTextAtSize(' ', size);

  /* سطر بيبدأ من اليمين: لو فيه عربي، كل كلمة بتترسم لوحدها من اليمين للشمال؛
     ولو لاتيني بالكامل (تاريخ أو موديل) بيتكتب سطر واحد زي ما هو. */
  function rtl(text, xRight, y, size, opts) {
    const o = opts || {};
    const color = o.color || INK;
    const t = String(text == null ? '' : text);
    if (!AR.test(t)) {
      const f = font('la', o.bold);
      const w = f.widthOfTextAtSize(t, size);
      page.drawText(t, { x: xRight - w, y: y, size: size, font: f, color: color });
      return xRight - w;
    }
    let x = xRight;
    words(t).forEach(function (w, i) {
      if (i) x -= gap(size);
      const f = font(AR.test(w) ? 'ar' : 'la', o.bold);
      const wpx = f.widthOfTextAtSize(w, size);
      page.drawText(w, { x: x - wpx, y: y, size: size, font: f, color: color });
      x -= wpx;
    });
    return x;
  }
  function rtlWidth(text, size, opts) {
    const o = opts || {};
    const t = String(text == null ? '' : text);
    if (!AR.test(t)) return font('la', o.bold).widthOfTextAtSize(t, size);
    const ws = words(t);
    let w = 0;
    ws.forEach(function (x, i) {
      if (i) w += gap(size);
      w += font(AR.test(x) ? 'ar' : 'la', o.bold).widthOfTextAtSize(x, size);
    });
    return w;
  }
  function rtlAt(text, xLeft, y, size, opts) {
    return rtl(text, xLeft + rtlWidth(text, size, opts), y, size, opts);
  }
  function ltr(text, x, y, size, opts) {
    const o = opts || {};
    page.drawText(String(text), { x: x, y: y, size: size, font: font('la', o.bold), color: o.color || INK });
  }
  return { rtl, rtlAt, ltr, rtlWidth, width: (t, kind, size, bold) => font(kind, bold).widthOfTextAtSize(t, size) };
}

export async function buildCertPdf(env, request, d) {
  const [ar, arB, la, laB] = await Promise.all([
    bytes(env, request, 'cert-ar-400.ttf'),
    bytes(env, request, 'cert-ar-700.ttf'),
    bytes(env, request, 'cert-la-400.ttf'),
    bytes(env, request, 'cert-la-700.ttf')
  ]);

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const F = {
    ar: await pdf.embedFont(ar, { subset: true }),
    arB: await pdf.embedFont(arB, { subset: true }),
    la: await pdf.embedFont(la, { subset: true }),
    laB: await pdf.embedFont(laB, { subset: true })
  };
  const page = pdf.addPage([A4.w, A4.h]);
  const k = makeKit(page, F.ar, F.arB, F.la, F.laB);
  const right = A4.w - M;

  /* الشريط الغامق واللوجو */
  page.drawRectangle({ x: 0, y: A4.h - 92, width: A4.w, height: 92, color: BAND });
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/assets/img/logo-head.png', request.url).toString()));
    if (res.ok) {
      const png = await pdf.embedPng(new Uint8Array(await res.arrayBuffer()));
      const h = 34, w = png.width * (h / png.height);
      page.drawImage(png, { x: (A4.w - w) / 2, y: A4.h - 92 + (92 - h) / 2, width: w, height: h });
    }
  } catch (e) { /* الشريط بيفضل غامق من غير لوجو بدل ما الملف يقع */ }

  /* العنوان */
  let y = A4.h - 150;
  k.rtl('شهادة ضمان', right, y, 30, { bold: true });
  y -= 24;
  k.rtl('فيلم حماية داخلية - كيت مقصوص على مقاس العربية', right, y, 11.5, { color: SOFT });

  /* رقم الضمان */
  y -= 46;
  const boxH = 74;
  page.drawRectangle({ x: M, y: y - boxH + 22, width: A4.w - 2 * M, height: boxH, borderColor: rgb(0.79, 0.85, 0.81), borderWidth: 1, color: rgb(1, 1, 1) });
  k.ltr(String(d.num || ''), M + 16, y - boxH + 52, 24, { bold: true, color: GREEN });
  k.rtl('رقم الضمان', right - 16, y - boxH + 52, 11.5, { color: SOFT });
  y = y - boxH + 22 - 26;

  /* صفوف البيانات: التسمية فوق القيمة، الاتنين على اليمين */
  const rows = (d.rows || []).slice(0, 6);
  for (const r of rows) {
    y -= 12;
    k.rtl(String(r[0] || ''), right, y, 10.5, { color: SOFT });
    y -= 22;
    const val = String(r[1] == null ? '' : r[1]);
    const size = 16;
    let vw = k.rtlWidth(val, size, { bold: true });
    /* القيمة الطويلة بتتصغّر لحد ما تدخل في العرض */
    let s = size;
    while (vw > A4.w - 2 * M && s > 9) { s -= 0.5; vw = k.rtlWidth(val, s, { bold: true }); }
    k.rtl(val, right, y, s, { bold: true });
    y -= 14;
    page.drawLine({ start: { x: M, y: y }, end: { x: right, y: y }, thickness: 0.8, color: LINE });
  }

  /* القطع */
  const chips = (d.chips || []).slice(0, 24);
  if (chips.length) {
    y -= 26;
    k.rtl('القطع اللي اتركبت', right, y, 10.5, { color: SOFT });
    y -= 20;
    let cx = right;
    const pad = 9, gap = 6, ph = 20;
    for (const raw of chips) {
      const t = String(raw);
      const tw = k.width(t, AR.test(t) ? 'ar' : 'la', 10, false);
      const w = tw + pad * 2;
      if (cx - w < M) { cx = right; y -= ph + gap; }
      page.drawRectangle({ x: cx - w, y: y - 5, width: w, height: ph, borderColor: rgb(0.86, 0.91, 0.88), borderWidth: 0.8, color: rgb(1, 1, 1) });
      if (AR.test(t)) k.rtl(t, cx - pad, y, 10, { color: rgb(0.11, 0.21, 0.15) });
      else k.ltr(t, cx - w + pad, y, 10, { color: rgb(0.11, 0.21, 0.15) });
      cx -= w + gap;
    }
    y -= ph + 8;
  }

  /* المتبقي من الضمان */
  if (d.left) {
    y -= 22;
    const bh = 74;
    page.drawRectangle({ x: M, y: y - bh + 18, width: A4.w - 2 * M, height: bh, color: GREEN });
    const mid = y - bh + 18 + bh / 2;
    k.rtl('باقي من 5 سنين', right - 16, mid + 8, 10.5, { color: rgb(1, 1, 1) });
    k.rtl(String(d.left.pct == null ? '' : d.left.pct) + '%', right - 16, mid - 16, 26, { bold: true, color: rgb(1, 1, 1) });
    k.rtlAt('فاضل من الضمان', M + 16, mid + 8, 10.5, { color: rgb(1, 1, 1) });
    k.rtlAt(String(d.left.y) + ' سنين و ' + String(d.left.m) + ' شهر', M + 16, mid - 16, 15, { bold: true, color: rgb(1, 1, 1) });
    y = y - bh + 18;
  }

  /* التذييل */
  const fw = k.rtl('إن شيلد', right, 78, 11, { bold: true });
  k.ltr('InShield', fw - 6 - k.width('InShield', 'la', 11, true), 78, 11, { bold: true });
  k.rtl('الضمان بيغطي عيب التركيب أو عيب الخامة.', right, 60, 9.5, { color: SOFT });

  pdf.setTitle('شهادة ضمان ' + String(d.num || ''));
  pdf.setProducer('InShield');
  pdf.setCreationDate(new Date());
  return await pdf.save();
}

export default buildCertPdf;
