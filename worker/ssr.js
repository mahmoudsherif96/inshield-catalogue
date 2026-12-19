/* المحتوى في الـHTML نفسه.
   كل مسار حقيقي بيوصل للزائر ولجوجل بنفس الكلام: اسم العربية، السنين، قايمة
   القطع، الرسم كـ<img> حقيقي، وواتساب - مكتوبين في الصفحة اللي بترجع من
   السيرفر، مش بيتولدوا بجافاسكريبت بعد كده. الجسم ده بيتحط جوه #view-app
   والـshell بيخفي #view-home، وأبلكيشن المتصفح بيستبدل #view-app بالعرض
   التفاعلي لما يشتغل، فالزائر ما بيشوفش نسختين.
   الروابط هنا <a href> حقيقية بين الموديل والماركة والسنة، عشان جوجل توصل
   لكل الـ677 صفحة من غير ما تعتمد على كليكات. */

import { pathFor, brandPath } from './routes.js';

const esc = (x) => String(x == null ? '' : x)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const AR = 'ar', EN = 'en';

/* سنين الموديل: [[2026,2027]] أو من صفوف الكيت. */
function yearsOf(m) {
  if (m && m.years && m.years.length) return m.years;
  const out = [];
  ((m && m.kitRows) || []).forEach((r) => {
    const a = parseInt(r && r.yf, 10), b = parseInt(r && r.yt, 10);
    if (!isNaN(a)) out.push([a, isNaN(b) ? a : b]);
  });
  return out;
}

function yearsText(m) {
  const ys = yearsOf(m);
  if (!ys.length) return '';
  const f = ys[0];
  if (f[1] == null) return String(f[0]);
  return f[0] === f[1] ? String(f[0]) : f[0] + '-' + f[1];
}

const nameAr = (b, m) => (((b && b.ar) || '') + ' ' + ((m && (m.nameAr || m.name)) || '')).replace(/\s+/g, ' ').trim();
const nameEn = (b, m) => (((b && b.name) || '') + ' ' + ((m && m.name) || '')).replace(/\s+/g, ' ').trim();

function waHref(wa, text) {
  if (!wa) return '';
  return 'https://wa.me/' + wa + (text ? '?text=' + encodeURIComponent(text) : '');
}

function crumb(parts) {
  /* parts: [[href, ar, i18nKey?]...] آخر واحد من غير لينك.
     المفتاح اختياري: لو موجود، العنصر بياخد data-i18n فالعميل بيترجمه مع باقي
     الصفحة. الصفحات اللي العميل بيرسمها بنفسه مش محتاجة المفتاح. */
  return '<nav class="crumb">' + parts.map((p, i) => {
    const sep = i ? '<span>›</span>' : '';
    const attr = p[2] ? ' data-i18n="' + esc(p[2]) + '"' : '';
    return sep + (p[0] ? '<a href="' + esc(p[0]) + '"' + attr + '>' + esc(p[1]) + '</a>' : '<span' + attr + '>' + esc(p[1]) + '</span>');
  }).join('') + '</nav>';
}

/* كارت الموديل في الشبكة: سطرين - عربي ولاتيني - وسنينه. لينك حقيقي. */
/* عدد القطع اللي العميل بياخدها = عدد الأرقام المطبوعة على الرسم، مش عدد
 صفوف القايمة. صف واحد زي «6-9» أربع قطع، وعدّه كواحد بيوعد العميل بأقل
 من اللي في العلبة. */
function pieceTotal(pieces) {
var seen = {};
(pieces || []).forEach(function (p) {
String((p && p.n) || '').replace(/[\u2013\u2014]/g, '-').split(/[,\s]+/).forEach(function (part) {
part = part.trim();
if (!part) return;
var m = /^(\d+)-(\d+)$/.exec(part);
if (m) {
var a = +m[1], b = +m[2];
if (a > 0 && b >= a && b <= 99) { for (var i = a; i <= b; i++) seen[i] = 1; }
} else if (/^\d+$/.test(part)) { seen[+part] = 1; }
});
});
return Object.keys(seen).length;
}

function modelCard(b, m) {
  const yrs = yearsText(m);
  const n = pieceTotal(m.pieces);
  return '<a class="ssr-card" href="' + esc(pathFor(b.id, m.id)) + '">' +
    '<span class="ssr-ar">' + esc(nameAr(b, m)) + '</span>' +
    '<span class="ssr-en" dir="ltr">' + esc(nameEn(b, m)) + (yrs ? ' · ' + esc(yrs) : '') + '</span>' +
    (n ? '<span class="ssr-n">' + n + ' قطعة</span>' : '') +
    '</a>';
}

function grid(list) {
  return '<div class="model-grid ssr-grid">' + list.join('') + '</div>';
}

function waButton(wa, text, label) {
  const href = waHref(wa, text);
  if (!href) return '';
  return '<a class="btn btn-wa ap-go" href="' + esc(href) + '" rel="noopener" target="_blank"><span>' + esc(label || 'واتساب') + '</span></a>';
}

function pageOpen(inner) { return '<div class="wrap page">' + inner + '</div>'; }

function siblings(brand, model, limit) {
  return ((brand && brand.models) || [])
    .filter((x) => x.id !== model.id)
    .sort((a, c) => (c.pieces || []).length - (a.pieces || []).length)
    .slice(0, limit || 12)
    .map((x) => modelCard(brand, x));
}

function yearsLinks(m) {
  const ys = yearsOf(m);
  const out = [];
  ys.forEach((r) => {
    for (let y = r[0]; y <= (r[1] == null ? r[0] : r[1]); y++) if (out.indexOf(y) === -1) out.push(y);
  });
  return out.map((y) => '<a href="/years/' + y + '">' + y + '</a>').join(' · ');
}

/* ---------- صفحة موديل ---------- */
/* صفحة من غير رسم ومن غير صورة صالون: نفس جسم القطع اللي app.js بيرسمه
   (kp-stage + النقط + الليجنيد التلاتة)، عشان اللي بيوصل من السيرفر يبقى
   نفس اللي بيشوفه اللي الجافاسكريبت شغال عنده. */
function stageArt() {
  const pin = (n, x, y) => '<span class="kp-pin" style="--x:' + x + '%;--y:' + y + '%">' + n + '</span>';
  const pieces = ['شاشات', 'عدادات', 'بيانو بلاك'];
  return '<figure class="ap-art kp-stage-wrap">' +
    '<div class="kp-stage">' +
    '<img class="kp-stage-img" src="/assets/img/hero/car-1.jpg" alt="إن شيلد — كيت حماية داخلي" width="1080" height="1920" loading="lazy" decoding="async">' +
    pin(1, 68, 28) + pin(2, 35, 25) + pin(3, 55, 50) +
    '</div>' +
    '<ol class="kp-legend3">' + pieces.map((p, i) => '<li><span class="kpn">' + (i + 1) + '</span>' + p + '</li>').join('') + '</ol>' +
    '<figcaption>الرسم قيد التجهيز</figcaption>' +
    '</figure>';
}

/* عدد القطع بالعربي: واحد واتنين ليهم صيغة، وتلاتة لعشرة صيغة تانية،
   وأحداشر وفوق بيرجع للمفرد. «كيت من 1 قطع» و«كيت من 2 قطع» غلط. */
export function piecesPhrase(n) {
  const k = Number(n) || 0;
  if (k === 1) return 'قطعة واحدة مقصوصة';
  if (k === 2) return 'قطعتين مقصوصتين';
  if (k >= 3 && k <= 10) return k + ' قطع مقصوصة';
  return k + ' قطعة مقصوصة';
}

function modelBlock(brand, model, cards, wa, price, trim) {
  const yrs = yearsText(model);
  /* المدى «2022-2027» كان بيتكسر بعد الشرطة على 390، فالعنوان كان بيقرا
     «T5 2022-» وسطر تاني «2027». الشرطة غير القابلة للكسر بتخلي المدى وحدة
     واحدة مهما ضاق العرض. */
  const yrsSolid = yrs ? yrs.replace(/-/g, '\u2011') : '';
  const pieces = model.pieces || [];
  /* العدد اللي بيتكتب هنا لازم يبقى نفس اللي الزائر بيشوفه في الصفحة الحقيقية:
     الصفوف سبع مجموعات، بس الشارات المرقّمة ١٢ (3-4 و5-6 و9-12 كل واحدة
     شارة بكذا رقم). العدد القديم كان بيعد الصفوف فيقول 7 والصفحة بتقول 12. */
  const n = pieces.reduce((sum, p) => {
    const m = String((p && p.n) || '').match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) return sum + Math.max(0, (+m[2]) - (+m[1]) + 1);
    return sum + 1;
  }, 0);
  const ar = nameAr(brand, model), en = nameEn(brand, model);
  const bpath = brandPath(brand.id);
  const piecesNote = pieces.map((p) => p.ar).filter(Boolean).slice(0, 3).join('، ');
  const head = n
    ? 'حماية ' + ar + (yrsSolid ? ' ' + yrsSolid : '') + ' — كيت من ' + piecesPhrase(n)
    : 'حماية ' + ar + (yrsSolid ? ' ' + yrsSolid : '');
  const line = n
    ? 'كيت حماية داخلية لـ ' + ar + (yrs ? ' ' + yrs : '') + ': ' + piecesPhrase(n) + ' على المقاس' +
      (piecesNote ? ' زي ' + piecesNote : '') + '. فيلم TPU شفاف بيحمي من الخدوش.'
    : 'بنقصّ كيت حماية داخلية لـ ' + ar + (yrs ? ' ' + yrs : '') + ' على المقاس. ابعتلنا صورة الكابينة على واتساب ونأكدلك القطع.';

  const pieceList = n
    ? '<ul class="ssr-pieces">' + pieces.map((p) =>
        '<li class="kp-row"><span class="kp-num" dir="ltr">' + esc(p.n) + '</span>' +
        '<span class="kp-names"><span class="kp-ar">' + esc(p.ar || p.en || '') + '</span>' +
        '<span class="kp-en" dir="ltr">' + esc(p.en || p.ar || '') + '</span></span></li>').join('') + '</ul>'
    : '';

  const handle = model.handle || '';
  /* موديل اتعلّم «no_diagram»: الرسم اللي على الـhandle بتاعه مش بتاع سنته،
     فما بيتعرضش خالص. قاعدة المستخدم: رسمة غلط أسوأ من مفيش رسمة. */
  const card = model.status !== 'no_diagram' && handle && cards && cards.has(handle) ? '/assets/img/cards/' + handle + '.webp?v=6' : '';
  const photo = model.interior ? '/' + String(model.interior).replace(/^\/+/, '') : '';
  /* عربية من غير صورة صالون: صورتها من برّه هي اللي بتقف في المكان، ومكتوب
     تحتها «العربية» مش «الصالون»، عشان حد ما يقراهاش على إنها الكابينة. */
  const ext = model.exterior ? '/' + String(model.exterior).replace(/^\/+/, '') : '';
  const extAlt = 'صورة ' + ar + (yrs ? ' ' + yrs : '') + ' من برّه / exterior photograph of ' + en;
  const imgAlt = n
    ? 'رسم كيت حماية إن شيلد لـ ' + ar + (yrs ? ' ' + yrs : '') + ' — ' + n + ' قطعة / InShield protection kit drawing for ' + en + (yrs ? ' ' + yrs : '') + ', ' + n + ' pieces'
    : 'إن شيلد — ' + ar + ' ' + en;
  /* الرسم الأول، وبعده صورة الصالون، ولو مفيش ولا واحد منهم الصفحة ما تقفش
     من غير صورة: بيتحط جسم القطع نفسه اللي المتصفح بيرسمه، بنفس الصورة
     ونفس النقط ونفس الليجنيد، مع سطر بيقول إن الرسم لسه قيد التجهيز. */
  /* الرسم بيظهر هنا كمان (الصفحة دي أول حاجة الزائر والزحف بيشوفوها)، بس
     محتاج قاعدة عرض في CSS: من غيرها الصورة كانت بتترسم بعرضها الأصلي
     1116 والعمود بيقصّها، فالقطع الجانبية كانت بتختفي من الناحيتين. */
  /* صفحة مفيش لها بلاطة مرسومة: الرسم مش موجود، والزائر مش عارف ليه. سطر
     واحد بنفس نبرة «اسألنا» بيقول السبب، بدل صفحة ساكتة. */
  const noArt = (card || model.status === 'no_diagram') ? '' : '<p class="ap-note">' +
    esc('الرسم لسه مش منشور للموديل ده، اسألنا عليه على واتساب.') + '</p>';
  /* موديل من غير رسم صح: مفيش بلاطة فاضية ولا صورة عربية تانية. كارت
     «اسألنا» بنفس ستايل الموقع، وفيه زر واتساب. */
  const askArt = '<figure class="ap-ask"><div class="ap-ask-in">' +
    '<span class="ap-ask-ico" aria-hidden="true">؟</span>' +
    '<p class="ap-ask-h">' + esc('الرسم لسه مش منشور للموديل ده') + '</p>' +
    '<p class="ap-ask-p">' + esc('الكيت بيتركب على المقاس، والقطع بنأكدها معاك على واتساب قبل الطلب.') + '</p>' +
    (wa ? waButton(wa, 'السلام عليكم، عايز أسأل على كيت حماية ' + ar + (yrs ? ' ' + yrs : ''), 'اسألنا على واتساب') : '') +
    '</div></figure>';
  const art = model.status === 'no_diagram'
    ? askArt
    : (card
      ? '<figure class="ap-art"><img src="' + esc(card) + '" alt="' + esc(imgAlt) + '" width="1116" height="1116" loading="lazy" decoding="async"></figure>'
      : (photo ? '<figure class="ap-photo"><img src="' + esc(photo) + '" alt="' + esc(imgAlt) + '" width="1200" height="800" loading="lazy" decoding="async">' +
        (model.photoCredit && (model.photoCredit.ar || model.photoCredit.en)
          ? '<figcaption class="ap-credit"><a href="' + esc(model.photoCredit.url || '') + '" target="_blank" rel="noopener nofollow">' +
            esc(model.photoCredit.ar || model.photoCredit.en) + '</a></figcaption>'
          : '') + '</figure>'
        : (ext ? '<figure class="ap-photo is-ext"><img src="' + esc(ext) + '" alt="' + esc(extAlt) + '" width="' + (model.exteriorSize ? model.exteriorSize[0] : 1200) + '" height="' + (model.exteriorSize ? model.exteriorSize[1] : 800) + '" loading="lazy" decoding="async"><figcaption>العربية</figcaption></figure>'
        : stageArt())));

  const waText = (n
    ? 'السلام عليكم، عايز كيت حماية ' + ar + (yrs ? ' ' + yrs : '') + ' (' + n + ' قطعة)'
    : 'السلام عليكم، عايز أسأل على كيت حماية ' + ar + (yrs ? ' ' + yrs : ''))
    + (trim ? '\nالفئة: ' + trim : '');

  const sibs = siblings(brand, model, 12);
  /* العنوان الإنجليزي موجود في app.js من زمان، بس جوجل مش بيشوفه لأن التبديل
     بيحصل في المتصفح. هنا بقى في الـHTML اللي السيرفر بيبعته، وفي نفس الوقت
     كـalternateName في الـschema. العنوان الظاهر <title> بيفضل عربي: صفحة
     واحدة، عنوان واحد. */
  const enTitle = 'Interior protection kit for ' + en + (yrs ? ' ' + yrs : '') + (n ? ' — ' + n + ' pieces' : '');
  const enPieces = pieces.map((p2) => (p2 && p2.en) || '').filter(Boolean).slice(0, 3).join(', ');
  const enBlock = '<section class="ap-en-foot" lang="en"><h2>In English</h2><p>' +
    esc(enTitle) + (enPieces ? ': ' + esc(enPieces) + '.' : '.') + ' ' +
    'Pre-cut TPU film, clear and self-healing, cut to the exact model and year. Shipped across Egypt and fitted at your door. Ask for your kit on WhatsApp.</p></section>';
  const arTitle = n
    ? 'فيلم حماية داخلي ' + ar + (yrs ? ' ' + yrs : '') + ' — كيت من ' + piecesPhrase(n)
    : 'فيلم حماية داخلي ' + ar + (yrs ? ' ' + yrs : '') + ' — كيت مقصوص على المقاس';
  const webpageLd = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: arTitle,
    alternateName: enTitle,
    inLanguage: 'ar',
    url: 'https://inshield-catalogue.inshield-eg.workers.dev' + pathFor(brand.id, model.id)
  }).replace(/</g, '\\u003c') + '</script>';
  const jsonld = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: '/' },
      { '@type': 'ListItem', position: 2, name: (brand.ar || brand.name || ''), item: bpath },
      { '@type': 'ListItem', position: 3, name: (model.name || '') + (yrs ? ' ' + yrs : ''), item: pathFor(brand.id, model.id) }
    ]
  }).replace(/</g, '\\u003c') + '</script>';

  return pageOpen(
    crumb([['/', 'الرئيسية'], [bpath, brand.ar || brand.name || ''], [null, (model.name || '') + (yrs ? ' ' + yrs : '')]]) +
    '<section class="ask-panel' + (art ? '' : ' is-solo') + '">' +
      '<div class="ap-txt">' +
        /* عنوان واحد للصفحة. السطر الإنجليزي كان جوه نفس الـh1، فالصفحة
           كانت بتتقري كعنوانين واحد ورا التاني. نزل لسطر نص تحت العنوان. */
        '<h1 class="ap-name"><span class="ap-ar">' + esc(head) + '</span></h1>' +
        '<p class="ap-en" dir="ltr">' + esc('InShield interior protection kit for ' + en + (yrs ? ' ' + yrs : '') + (n ? ' — ' + n + ' pre-cut pieces' : '')) + '</p>' +
        (yrs ? '<p class="ap-years">' + esc(yrs) + '</p>' : '') +
        '<p class="ap-line">' + esc(line) + '</p>' +
        pieceList +
        (price ? '<p class="ap-price" style="margin:10px 0 0;font-weight:700;font-size:16px">' + esc(price) + '</p>' : '') +
        '<div class="ap-acts">' + waButton(wa, waText, 'واتساب') + '</div>' +
        '<p class="ap-back">' + (yearsLinks(model) ? 'موديلات: ' + yearsLinks(model) + ' · ' : '') +
        '<a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>' +
      '</div>' + art + noArt +
    '</section>' +
    (sibs.length ? '<section class="block"><div class="m-head"><h2>موديلات تانية من ' + esc(brand.ar || brand.name || '') + '</h2></div>' +
      grid(sibs) + '</section>' : '') +
    enBlock +
    jsonld + webpageLd
  );
}

/* ---------- صفحة ماركة ---------- */
function brandBlock(brand, wa) {
  const models = (brand.models || []).slice();
  const ar = brand.ar || brand.name || '';
  const withPieces = models.filter((m) => (m.pieces || []).length).length;
  return pageOpen(
    crumb([['/', 'الرئيسية'], ['/brands', 'الماركات'], [null, ar]]) +
    '<div class="m-head"><h1>' + esc('حماية سيارات ' + ar + ' — ' + models.length + ' موديل') + '</h1>' +
    '<p>' + esc('كل موديلات ' + ar + ' اللي بنقصّ لها كيت حماية داخلي: ' + models.length + ' موديل، ' + withPieces + ' منهم الكيت بتاعهم مرسوم على الموقع. اختار موديلك وشوف القطع.') + '</p>' +
    (wa ? '<p>' + waButton(wa, 'السلام عليكم، عايز أسأل على كيت حماية ' + ar, 'واتساب') + '</p>' : '') + '</div>' +
    grid(models.map((m) => modelCard(brand, m))) +
    '<p class="ap-back"><a href="/brands" data-i18n="work.allMakes">كل الماركات</a> · <a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>'
  );
}

/* ---------- صفحة سنة ---------- */
function yearBlock(cat, year, wa) {
  const rows = [];
  (cat.brands || []).forEach((b) => {
    (b.models || []).forEach((m) => {
      const ys = yearsOf(m);
      const inYear = ys.some((r) => year >= r[0] && year <= (r[1] == null ? r[0] : r[1]));
      if (inYear) rows.push(modelCard(b, m));
    });
  });
  return pageOpen(
    crumb([['/', 'الرئيسية'], ['/models', 'الموديلات'], [null, String(year)]]) +
    '<div class="m-head"><h1>' + esc('موديلات ' + year + ' — كيتات حماية داخلية') + '</h1>' +
    '<p>' + esc('كل العربيات موديل ' + year + ' اللي عندنا لها كيت حماية داخلي مقصوص على المقاس: ' + rows.length + ' موديل.') + '</p>' +
    (wa ? '<p>' + waButton(wa, 'السلام عليكم، عايز أسأل على كيت حماية لموديل ' + year, 'واتساب') + '</p>' : '') + '</div>' +
    grid(rows) +
    '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/brands" data-i18n="work.allMakes">كل الماركات</a></p>'
  );
}

/* ---------- الأقسام ---------- */
function brandsBlock(cat) {
  const brands = cat.brands || [];
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, 'الماركات']]) +
    '<div class="m-head"><h1>ماركات العربيات — كيتات حماية مقصوصة</h1>' +
    '<p>' + esc('اتفرج على كل ماركة بنقصّ لها كيت حماية داخلي: ' + brands.length + ' ماركة. اختار الماركة ووصل لموديل عربيتك.') + '</p></div>' +
    grid(brands.map((b) => '<a class="ssr-card" href="' + esc(brandPath(b.id)) + '">' +
      '<span class="ssr-ar">' + esc(b.ar || b.name || '') + '</span>' +
      '<span class="ssr-en" dir="ltr">' + esc(b.name || '') + '</span>' +
      '<span class="ssr-n">' + ((b.models || []).length) + ' موديل</span></a>')) +
    '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>'
  );
}

function modelsBlock(cat) {
  const out = [];
  (cat.brands || []).forEach((b) => {
    const list = (b.models || []).map((m) => modelCard(b, m));
    if (!list.length) return;
    out.push('<section class="block"><div class="m-head"><h2><a href="' + esc(brandPath(b.id)) + '">' + esc(b.ar || b.name || '') + '</a></h2></div>' +
      grid(list) + '</section>');
  });
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, 'الموديلات']]) +
    '<div class="m-head"><h1>كل موديلات العربيات — كيتات حماية داخلية</h1>' +
    '<p>كل موديلات العربيات: حماية داخلية TPU مقصوصة على المقاس. دوّر بالعربية أو بالقطعة.</p></div>' +
    out.join('')
  );
}

function electricBlock(cat) {
  /* مفاتيح القسم في الكتالوج مكتوبة «ماركة/موديل»، والكود القديم كان بيقارنها
     بـ m.id لوحده، فما كانش بيلاقي ولا واحدة — الصفحة كانت بتتقري «0 موديل»
     والزائر يشوف 95 بعد ثانيتين. بنحل المفاتيح بنفس طريقة المتصفح. */
  const el = cat.electric || {};
  const keys = new Set();
  const add = (raw) => {
    const str = String(raw == null ? '' : (typeof raw === 'string' ? raw : (raw.id || raw.model || '')));
    if (!str) return;
    const parts = str.split('/');
    if (parts.length > 1) { keys.add(parts[0] + '/' + parts[1]); keys.add(parts[1]); }
    else keys.add(str);
  };
  (el.models || []).forEach(add);
  (el.ids || []).forEach(add);
  const cards = [];
  (cat.brands || []).forEach((b) => {
    (b.models || []).forEach((m) => {
      if (keys.has(b.id + '/' + m.id) || keys.has(m.id)) cards.push(modelCard(b, m));
    });
  });
  const countLine = cards.length
    ? 'حماية داخلية TPU مقصوصة على المقاس للعربيات الكهربائية اللي عندنا: ' + cards.length + ' موديل.'
    : 'حماية داخلية TPU مقصوصة على المقاس للعربيات الكهربائية اللي عندنا.';
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, 'العربيات الكهربائية']]) +
    '<div class="m-head"><h1>العربيات الكهربائية — كيتات حماية داخلية</h1>' +
    '<p>' + esc(countLine) + '</p></div>' +
    (cards.length ? grid(cards) : '') +
    '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/brands" data-i18n="work.allMakes">كل الماركات</a></p>'
  );
}

function materialBlock(cat) {
  const rows = (cat.material || []).map((r) =>
    '<li class="kp-row"><span class="kp-names"><span class="kp-ar">' + esc(r.ar || '') + '</span>' +
    '<span class="kp-en" dir="ltr">' + esc(r.en || '') + '</span></span></li>').join('');
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, 'الفيلم']]) +
    '<div class="m-head"><h1>الفيلم — حماية إن شيلد</h1>' +
    '<p>الفيلم اللي بنقصّه على مقاس عربيتك: TPU شفاف بيحمي من الخدوش.</p></div>' +
    (rows ? '<ul class="ssr-pieces">' + rows + '</ul>' : '') +
    '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a></p>'
  );
}

/* ---------- حقوق الصور: صفحة مصادر حقيقية، مش سطر فاضي ---------- */
const CRED_SECTIONS = [
  ['cred.cabin.h', [
    'cred.cabin.1',
    'cred.cabin.2',
    'cred.cabin.3',
    'cred.cabin.4'
  ]],
  ['cred.draw.h', ['cred.draw.1', 'cred.draw.2']],
  ['cred.rev.h', ['cred.rev.1']],
  ['cred.mark.h', ['cred.mark.1', 'cred.mark.2']]
];
const CRED_AR = {
  'cred.cabin.h': 'صور الكابينة',
  'cred.cabin.1': 'صور رسمية من المصنّعين ووكلائهم — ٢٥٢ صورة: صور مصنّعين رسمية من ألبومات Autohome (٨٨)، أودي (١٨)، BMW PressClub (١٥)، سبرا وكيل السعودية (٧)، كاديلاك الشرق الأوسط (٣)، لينك آند كو (٣)، جيتور (٣)، ستيلانتيس/بيجو (٣)، سيارات باي وكيل الإمارات (٣)، ومواقع مصنّعين ووكلاء تانية (١٠٠).',
  'cred.cabin.2': 'صور من مواقع ومجلات سيارات — ١٢١ صورة: Autohome (٥٢)، كار واو (٥)، كار آند درايفر (٤)، أوتو بيلد (٤)، ZOL (٤)، زيج ويلز (٤)، موتور تريند (٤)، كوليسا (٤)، لارجوس (٣)، ميديا جنرال موتورز (٣)، وغيرها (٣٤).',
  /* CC BY-SA بيطلب إن الترخيص نفسه يبقى لينك، والليسنك بيتكتب HTML لأن
     data-i18n بيستبدل النص كله ويمسح أي لينك جواه. */
  'cred.cabin.3': 'صور من ويكيميديا كومنز — ١٨٦ صورة، منها <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> (١٤٠)، وCC0 (١٤)، وCC BY 3.0 (١١)، وCC BY 4.0 (٨)، وCC BY 2.0 (٤)، وCC BY-SA 3.0 (٤)، وCC BY-SA 2.0 (٤)، وملكية عامة (١). أصحابها مذكورين في سجل الصور بتاعنا، ومنهم Tokumeigakarinoaoshima و Vauxford و User3204 و Ethan Llamas و Y.Leclercq و Aos.1905 و RL GNZLZ و M 93 و JustAnotherCarDesigner و CarsofGlasgow و Zoerides و Danjer و Trans-nyan.',
  'cred.cabin.4': '١٣٩ صورة مصدرها مش مسجل في السجل عندنا، ومش هنخمّن مصدرها. و٤ صور جاية من العميل نفسه. الباقي كله مصدره مكتوب في السجل — لو حابب تعرف مصدر صورة معينة، قولنا اسم العربية وهنقولك.',
  'cred.draw.h': 'رسمة الكيت',
  'cred.draw.1': 'الرسمات اللي على صفحات العربيات شغل إن شيلد: بنرسمها على شيتات كيتات المورد Sphinx365 Egypt.',
  'cred.draw.2': 'القطع والأرقام من شيت المورد زي ما هي، والرسم والتلوين والترتيب والتسميات شغل إن شيلد.',
  'cred.rev.h': 'تقييمات العملاء',
  'cred.rev.1': 'الآراء اللي على الموقع آراء عملاء حقيقيين على خرائط Google، منشورة زي ما كتبوها من غير تعديل ولا قص. بنعرض اللي منها فيه كلام مكتوب.',
  'cred.mark.h': 'أسماء الماركات وشعاراتها',
  'cred.mark.1': 'أسماء الماركات وشعاراتها ملك أصحابها، ومستعملة هنا للتعريف بالعربية اللي بنجهزلها الكيت بس.',
  'cred.mark.2': 'مفيش بينا وبين أي ماركة علاقة رعاية أو اعتماد، ومفيش ماركة بتراجع أو بتقر الموقع ده.'
};
function creditsBlock() {
  const HTML_KEYS = { 'cred.cabin.3': 1 };
  const body = CRED_SECTIONS.map(function (sec) {
    const h = sec[0];
    const items = sec[1].map(function (k) {
      if (HTML_KEYS[k]) return '<li><span data-i18n-html="' + k + '">' + CRED_AR[k] + '</span></li>';
      return '<li><span data-i18n="' + k + '">' + esc(CRED_AR[k]) + '</span></li>';
    }).join('');
    return '<div class="m-head"><h2 data-i18n="' + h + '">' + esc(CRED_AR[h]) + '</h2></div>' +
      '<ul class="cred-list">' + items + '</ul>';
  }).join('');
  return pageOpen(
    crumb([['/', 'الرئيسية', 'crumb.home'], [null, 'حقوق الصور', 'cred.h1']]) +
    '<div class="m-head"><h1 data-i18n="cred.h1">حقوق الصور</h1></div>' +
    '<p class="cred-intro" data-i18n="cred.intro">الصور اللي على الموقع جاية من مصادر مختلفة، وده بيان بها.</p>' +
    body +
    '<p class="ap-back"><a href="/" data-i18n="crumb.home">الرئيسية</a> · <a href="/models" data-i18n="ev.modelAll">كل الموديلات</a></p>'
  );
}

function simpleBlock(title, line, crumbName, links, keys) {
  keys = keys || {};
  const at = (k) => (k ? ' data-i18n="' + k + '"' : '');
  return pageOpen(
    crumb([['/', 'الرئيسية'], [null, crumbName]]) +
    '<div class="m-head"><h1' + at(keys.h1) + '>' + esc(title) + '</h1><p' + at(keys.p) + '>' + esc(line) + '</p></div>' +
    (links || '')
  );
}

/* ---------- المخرج ---------- */
export function buildSsr(opts) {
  const kind = opts.kind || {};
  const cat = opts.cat || {};
  const hit = opts.hit || null;
  const cards = opts.cards || new Set();
  const wa = opts.wa || '';
  const price = opts.price || '';
  const trim = String(opts.trim || '').trim();
  try {
    if (kind.kind === 'model' && hit && hit.brand && hit.model) return modelBlock(hit.brand, hit.model, cards, wa, price, trim);
    if (kind.kind === 'brand' && hit && hit.brand) return brandBlock(hit.brand, wa);
    if (kind.kind === 'year') return yearBlock(cat, kind.year, wa);
    if (kind.kind === 'section') {
      if (kind.name === 'brands') return brandsBlock(cat);
      if (kind.name === 'models') return modelsBlock(cat);
      if (kind.name === 'electric') return electricBlock(cat);
      if (kind.name === 'material') return materialBlock(cat);
      if (kind.name === 'work') return simpleBlock('شغلنا — إن شيلد', 'صور من شغل إن شيلد: كيتات حماية داخلية على عربيات حقيقية.', 'شغلنا',
        '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/brands" data-i18n="work.allMakes">كل الماركات</a></p>',
        { h1: 'work.h1', p: 'work.p' });
      if (kind.name === 'search') return simpleBlock('بحث قطع الحماية — إن شيلد', 'دوّر على عربيتك أو على قطعة حماية معينة.', 'بحث',
        '<p class="ap-back"><a href="/models" data-i18n="work.allModels">كل الموديلات</a> · <a href="/brands" data-i18n="work.allMakes">كل الماركات</a></p>');
      if (kind.name === 'credits') return creditsBlock();
    }
  } catch (e) { return ''; }
  return '';
}


/* ---------- الرئيسية: الأقسام في الرد نفسه ----------
   الرئيسية كانت بتوصل فاضية، والجافاسكريبت بيرسم الأقسام بعد ما الكتالوج
   (٩٠٠ ك.ب) يوصل، فالصفحة على نت ضعيف بتفضل شل. الدالة دي بتكتب نفس الأقسام
   في الـHTML اللي بيرجع من السيرفر؛ app.js بيعيد رسمها زي ما هي لما يشتغل،
   فمفيش نسختين. */
export function homeBlocks(opts) {
  const cat = opts.cat || {};
  const cards = opts.cards || new Set();
  const gallery = opts.gallery || [];
  const logos = opts.logos || {};
  const brands = (cat.brands || []).filter((b) => b && b.id);
  const out = { featured: '', cats: '', brands: '', work: '', pieces: '' };

  /* الأكثر مبيعاً: نفس قاعدة app.js، الكارت لازم يكون معاه صورة (كارت مرسوم) */
  const byId = new Map(brands.map((b) => [b.id, b]));
  const feat = [];
  for (const key of (cat.featured || [])) {
    const parts = String(key).split('/');
    const b = byId.get(parts[0]);
    const m = b && parts[1] ? (b.models || []).find((x) => x.id === parts[1]) : null;
    if (!b || !m) continue;
    const handle = m.handle || m.id;
    if (!cards.has(handle)) continue;
    feat.push([b, m, handle]);
  }
  out.featured = feat.slice(0, 12).map(([b, m, handle]) => {
    const href = esc(pathFor(b.id, m.id));
    const yrs = yearsText(m);
    const ar = esc(nameAr(b, m));
    return '<article class="feat-card is-photo ssr-card">' +
      '<a class="fc-img" href="' + href + '"><img loading="lazy" decoding="async" src="/assets/img/cards/' + esc(handle) + '.webp?v=6" alt="' + ar + '"></a>' +
      '<div class="fc-body"><a class="fc-name" href="' + href + '">' + ar + '</a>' +
      '<span class="fc-ar" dir="ltr">' + esc(nameEn(b, m)) + '</span>' +
      (yrs ? '<span class="fc-years">' + esc(yrs) + '</span>' : '') + '</div></article>';
  }).join('');

  /* الأقسام: نفس كروت app.js، بلينكات حقيقية مش hash */
  const CATS = [
    ['سيارات', '/models', '/assets/img/hero/car-1.jpg'],
    ['سيارات كهربائية', '/electric', '/assets/img/hero/ev-d.jpg'],
    ['شحن لجميع المحافظات', '/models', '/assets/img/hero/ship-d.jpg'],
    ['التركيب عند المنزل', '/models', '/assets/img/hero/home-d.jpg']
  ];
  out.cats = CATS.map(([label, href, img]) =>
    '<a class="cat-tile cat-tile--svc" href="' + href + '">' +
    '<span class="cat-photo"><img src="' + img + '" alt="" loading="lazy" decoding="async"></span>' +
    '<span class="cat-name">' + esc(label) + '</span></a>').join('');

  /* الماركات: كلها، أبجدي عربي زي قايمة الصفحة */
  const sorted = brands.slice().sort((x, y) => String(x.ar || x.name || '').localeCompare(String(y.ar || y.name || ''), 'ar'));
  out.brands = sorted.map((b) => {
    const L = logos[b.id];
    const mark = (L && L.file)
      ? '<span class="bl' + (L.plate === 'dark' ? ' is-dark' : '') + '"><img src="' + esc(L.file) + '" alt="" width="192" height="192" loading="lazy" decoding="async"></span>'
      : '<span class="bl is-empty" aria-hidden="true"></span>';
    return '<a class="brand-card ssr-card" href="' + esc(brandPath(b.id)) + '">' + mark +
      '<span class="ar">' + esc(b.ar || b.name || '') + '</span>' +
      '<span class="en" dir="ltr">' + esc(b.name || '') + '</span>' +
      '<span class="cnt">' + (b.models || []).length + ' موديل</span></a>';
  }).join('');

  /* سابقة الأعمال: أول تلاتة، وكلها بتودي على صفحة الشغل */
  out.work = gallery.slice(0, 3).map((it) => {
    const shot = it.type === 'video' ? (it.poster || '') : (it.src || '');
    const cap = it.capAr || it.capEn || '';
    const img = shot
      ? '<img decoding="async" src="/' + esc(String(shot).replace(/^\/+/, '')) + '" alt="' + esc(cap) + '">'
      : '<span class="wt-noimg"></span>';
    return '<a class="work-tile is-photo" href="/work">' + img + (cap ? '<span class="wt-cap">' + esc(cap) + '</span>' : '') + '</a>';
  }).join('');

  /* القطع: نفس اللي app.js بيرسمه، صورة القطع وتحت منها التلات أصناف */
  const PIECES = ['الشاشات', 'العدادات', 'البيانو بلاك'];
  out.pieces = '<div class="pieces-ref-wrap">' +
    '<a class="pieces-ref-btn" href="/assets/img/pieces/interior-pieces.jpg?v=2" target="_blank" rel="noopener">' +
    '<img class="pieces-ref" src="/assets/img/pieces/interior-pieces.jpg?v=2" alt="" width="1072" height="960" decoding="async">' +
    '<span class="pieces-zoom">دوس للتكبير</span></a></div>' +
    '<div class="group-list is-three">' + PIECES.map((k) => '<article class="group-card"><h3>' + esc(k) + '</h3></article>').join('') + '</div>';

  return out;
}

/* يحط الأقسام جوه الشل. حاوية مش موجودة = الصفحة تفضل زي ما هي. */
export function fillHome(html, blocks) {
  /* كل استبدال بيبدأ من الناتج اللي قبله، مش من الصفحة الأصلية، وإلا كل
     حاوية بتمسح اللي قبلها. */
  const put = (src, tag, id, inner) => {
    if (!inner) return src;
    const re = new RegExp('(<' + tag + '[^>]*id="' + id + '"[^>]*>)(</' + tag + '>)');
    if (!re.test(src)) return src;
    return src.replace(re, (m, open) => open + inner + '</' + tag + '>');
  };
  let out = html;
  out = put(out, 'div', 'featuredGrid', blocks.featured);
  out = put(out, 'div', 'catGrid', blocks.cats);
  out = put(out, 'div', 'brandGrid', blocks.brands);
  out = put(out, 'div', 'workStripGrid', blocks.work);
  out = put(out, 'div', 'kitGrid', blocks.pieces);
  if (blocks.work) out = out.replace('<section class="section" id="workStrip" hidden>', '<section class="section" id="workStrip">');
  return out;
}
