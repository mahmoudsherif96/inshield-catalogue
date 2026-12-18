/* السلايدر: الشرائح بقت بيانات في assets/data/slides.json، و index.html بيتولد
   منها بالدالة اللي تحت دي. نفس الدالة بتستخدمها اللوحة لما بتنشر، وبيستخدمها
   tools/check-slides.mjs في الديبلوي، فمفيش نسختين من التوليد.
   الشرط: الناتج لازم يطابق اللي في الصفحة حرف بحرف، عشان الشكل ما يتغيرش. */

export const MAX_SLIDES = 8;

export const KINDS = [
  { id: 'plain', ar: 'شريحة عادية (صورة كبيرة + كلام)' },
  { id: 'photo', ar: 'صورة + كلام' },
  { id: 'service-ship', ar: 'خدمة الشحن' },
  { id: 'service-home', ar: 'خدمة التركيب في البيت' },
  { id: 'ev', ar: 'قسم الكهربا' }
];

const KIND_CLASS = {
  plain: '',
  photo: 'has-photo',
  'service-ship': 'is-service is-ship has-photo',
  'service-home': 'is-service is-home has-photo',
  ev: 'is-ev has-photo'
};

const IMG_RE = /^assets\/img\/hero\/[A-Za-z0-9._-]+\.(?:jpg|jpeg|png|webp|avif)$/;
const HREF_RE = /^(?:#\/[A-Za-z0-9?=&/_.-]*|\/[A-Za-z0-9?=&/_.-]*)$/;

/* قص الشريحة لكل مقاس: نفس قواعد الجاليري - نسبة 0-100 وزوم 1-2.5.
   الضبط الافتراضي بيتشال عشان ملف الشرائح ما يتلخبطش. */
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

/* الصفحة بقت بتتخدم على مسارات عميقة (/brands/bmw/x3-2026-2027)، فأي
   مسار نسبي جوه الـshell بيروح تحت المسار ده. كل مسار أصل بيتكتب من الجذر. */
function rootPath(u) { return /^assets\//.test(String(u)) ? '/' + u : u; }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* بيرجع {ok, error, slides}. أي شريحة بايظة بترجع خطأ بالعربي بدل ما تتصلح لوحدها. */
export function validateSlides(list) {
  if (!Array.isArray(list)) return { ok: false, error: 'الشرائح مش مقروءة' };
  if (!list.length) return { ok: false, error: 'لازم شريحة واحدة على الأقل' };
  if (list.length > MAX_SLIDES) return { ok: false, error: 'أقصى عدد شرائح ' + MAX_SLIDES };
  const out = [];
  const ids = {};
  for (let i = 0; i < list.length; i++) {
    const raw = list[i] || {};
    const n = i + 1;
    const id = String(raw.id || '').trim() || 's' + n;
    if (!/^[a-z0-9-]{1,24}$/.test(id)) return { ok: false, error: 'شريحة ' + n + ': المعرّف غلط' };
    if (ids[id]) return { ok: false, error: 'شريحة ' + n + ': المعرّف مكرر' };
    ids[id] = 1;
    const kind = String(raw.kind || 'photo');
    if (!KIND_CLASS.hasOwnProperty(kind)) return { ok: false, error: 'شريحة ' + n + ': النوع مش معروف' };
    const img = String(raw.img || '').trim();
    if (!IMG_RE.test(img)) return { ok: false, error: 'شريحة ' + n + ': الصورة لازم تكون تحت assets/img/hero/' };
    const imgD = String(raw.imgD || '').trim();
    if (imgD && !IMG_RE.test(imgD)) return { ok: false, error: 'شريحة ' + n + ': صورة الديسكتوب لازم تكون تحت assets/img/hero/' };
    if (kind === 'plain' && imgD) return { ok: false, error: 'شريحة ' + n + ': الشريحة العادية بتاخد صورة واحدة' };
    if (kind !== 'plain' && !imgD) return { ok: false, error: 'شريحة ' + n + ': محتاجة صورة موبايل وصورة ديسكتوب' };
    const w = parseInt(raw.w, 10);
    const h = parseInt(raw.h, 10);
    if (!w || !h || w < 100 || h < 100 || w > 6000 || h > 6000) return { ok: false, error: 'شريحة ' + n + ': مقاس الصورة غلط' };
    const href = String(raw.href || '').trim();
    if (!HREF_RE.test(href)) return { ok: false, error: 'شريحة ' + n + ': اللينك لازم يبدأ بـ #/ أو /' };
    const arH = String(raw.arH || '').trim();
    const enH = String(raw.enH || '').trim();
    const arCta = String(raw.arCta || '').trim();
    const enCta = String(raw.enCta || '').trim();
    if (!arH) return { ok: false, error: 'شريحة ' + n + ': العنوان العربي مطلوب' };
    if (arH.length > 120) return { ok: false, error: 'شريحة ' + n + ': العنوان طويل' };
    if (!arCta) return { ok: false, error: 'شريحة ' + n + ': نص الزرار العربي مطلوب' };
    if (arCta.length > 60) return { ok: false, error: 'شريحة ' + n + ': نص الزرار طويل' };
    const crop = normCrop(raw.crop);
    out.push({
      id: id, kind: kind, img: img, imgD: imgD,
      crop: crop || undefined,
      alt: String(raw.alt || '').trim().slice(0, 160),
      w: w, h: h, href: href, clearDelivery: !!raw.clearDelivery,
      arH: arH, enH: enH || arH, arCta: arCta, enCta: enCta || arCta
    });
  }
  return { ok: true, slides: out };
}

function slideHtml(s, i, total) {
  const cls = ['hs-slide'];
  if (i === 0) cls.push('is-on');
  const extra = KIND_CLASS[s.kind];
  if (extra) cls.push(extra);
  const first = i === 0;
  const aria = ' aria-roledescription="slide" aria-label="' + (i + 1) + ' / ' + total + '"' + (first ? '' : ' aria-hidden="true"');
  const load = first ? ' fetchpriority="high" decoding="async"' : ' loading="lazy" decoding="async"';
  const body = '          <div class="hs-body wrap">\n' +
    '            <h2 class="hs-h" data-slide-h data-ar="' + esc(s.arH) + '" data-en="' + esc(s.enH) + '">' + esc(s.arH) + '</h2>\n' +
    '            <a class="btn btn-primary hs-cta" href="' + esc(s.href) + '"' + (s.clearDelivery ? ' data-clear-delivery' : '') +
    ' data-slide-cta data-ar="' + esc(s.arCta) + '" data-en="' + esc(s.enCta) + '">' + esc(s.arCta) + '</a>\n' +
    '          </div>\n';
  let media;
  /* الضبط بيتحط على <img> نفسه في الحالتين: في is-two الـ<source> بيغير
     الصورة عند 760px، والعنصر اللي بيتعرض هو هو، فالتبديل بين ضبط الموبايل
     والديسكتوب بـCSS عند نفس النقطة (760px). */
  const cropAttr = s.crop
    ? ' class="hs-img crop-slide" style="--cxm:' + s.crop.m.x + '%;--cym:' + s.crop.m.y + '%;--czm:' + s.crop.m.z +
      ';--cxd:' + s.crop.d.x + '%;--cyd:' + s.crop.d.y + '%;--czd:' + s.crop.d.z + '"'
    : ' class="hs-img"';
  if (s.kind === 'plain') {
    media = '          <div class="hs-fill" aria-hidden="true" style="background-image:url(\'' + esc(rootPath(s.img)) + '\')"></div>\n' +
      '          <img' + cropAttr + ' src="' + esc(rootPath(s.img)) + '" alt="' + esc(s.alt) + '" width="' + s.w + '" height="' + s.h + '"' + load + '>\n';
  } else {
    media = '          <picture class="hs-photo">\n' +
      '            <source media="(min-width:760px)" srcset="' + esc(rootPath(s.imgD)) + '">\n' +
      '            <img' + cropAttr + ' src="' + esc(rootPath(s.img)) + '" alt="' + esc(s.alt) + '" width="' + s.w + '" height="' + s.h + '"' + load + '>\n' +
      '          </picture>\n';
  }
  return '        <article class="' + cls.join(' ') + '"' + aria + '>\n' + media + body + '        </article>\n';
}

/* الـHTML الكامل للقسم، بنفس المسافات اللي في index.html. */
export function renderSlider(slides) {
  const total = slides.length;
  let out = '    <section class="hslider is-two" id="hslider" aria-roledescription="carousel" aria-label="InShield">\n';
  out += '      <div class="hs-slides" id="hsSlides">\n';
  slides.forEach((s, i) => { out += slideHtml(s, i, total); });
  out += '      </div>\n';
  out += '      <div class="hs-dots" id="hsDots" role="tablist" aria-label="InShield">\n';
  slides.forEach((s, i) => {
    out += '        <button class="hs-dot' + (i === 0 ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + (i === 0 ? 'true' : 'false') + '" aria-label="' + (i + 1) + '"></button>\n';
  });
  out += '      </div>\n';
  out += '    </section>\n';
  return out;
}

/* بيبدّل القسم في index.html بالكامل. بيرجع null لو مفيش قسم سلايدر في الصفحة. */
export function replaceSlider(html, slides) {
  const start = html.indexOf('    <section class="hslider is-two"');
  if (start === -1) return null;
  const endMark = '    </section>\n';
  const end = html.indexOf(endMark, start);
  if (end === -1) return null;
  return html.slice(0, start) + renderSlider(slides) + html.slice(end + endMark.length);
}
