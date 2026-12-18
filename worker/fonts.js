/* خطوط الموقع: العيلة، حجم النص، وزن العناوين، وتباعد السطور.

   كل قيمة افتراضية هنا هي اللي الموقع شغال بيها النهاردة بالظبط، فشحن الملف
   ده ما بيغيّرش شكل الموقع ولا شعرة: /fonts.css بيطلع نفس القيم اللي في
   assets/css/styles.css، وبيتغير بس لما حد ينشر من اللوحة. */

export const FONT_FAMILIES = [
  { id: 'plex', ar: 'IBM Plex Sans Arabic (الخط الحالي)', stack: '"IBM Plex Sans Arabic",system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif' },
  { id: 'cairo', ar: 'Cairo', stack: '"Cairo","IBM Plex Sans Arabic",system-ui,"Segoe UI",Tahoma,sans-serif' },
  { id: 'system', ar: 'خط الجهاز (Segoe UI / Tahoma)', stack: 'system-ui,-apple-system,"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif' }
];

export const FONT_WEIGHTS = [500, 600, 700];
export const FONT_LINES = [1.35, 1.5, 1.7, 1.85];
export const FONT_SCALE_MIN = 0.9;
export const FONT_SCALE_MAX = 1.15;

/* مقياس النص في الموقع — نفس القيم اللي في assets/css/styles.css. */
export const TYPE_STEPS = [['--t1', 12], ['--t2', 14], ['--t3', 16], ['--t4', 19], ['--t5', 21], ['--t6', 23], ['--t7', 26], ['--t8', 30], ['--t9', 34]];

export const FONT_DEFAULT = { family: 'plex', scale: 1, headWeight: 700, lineHeight: 1.5 };

const AR = 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200E,U+2010-2011,U+FB50-FDFF,U+FE70-FEFF';
const LA = 'U+0000-00FF,U+2000-206F,U+20AC';

export function normalizeFonts(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = Object.assign({}, FONT_DEFAULT);
  if (FONT_FAMILIES.some((f) => f.id === src.family)) out.family = src.family;
  const sc = Number(src.scale);
  if (Number.isFinite(sc) && sc >= FONT_SCALE_MIN && sc <= FONT_SCALE_MAX) out.scale = Math.round(sc * 100) / 100;
  const w = Number(src.headWeight);
  if (FONT_WEIGHTS.indexOf(w) > -1) out.headWeight = w;
  const lh = Number(src.lineHeight);
  if (FONT_LINES.indexOf(lh) > -1) out.lineHeight = lh;
  return out;
}

export function fontsFromDoc(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const src = doc.fonts && typeof doc.fonts === 'object' ? doc.fonts : doc;
  if (!src || typeof src !== 'object') return null;
  if (!src.family && !src.scale && !src.headWeight && !src.lineHeight) return null;
  return normalizeFonts(src);
}

export function fontStack(id) {
  const hit = FONT_FAMILIES.filter((f) => f.id === id)[0];
  return (hit || FONT_FAMILIES[0]).stack;
}

export function fontsCss(fonts) {
  const f = normalizeFonts(fonts);
  const faces = [
    ['400', 'cairo-ar-400.woff2', AR],
    ['700', 'cairo-ar-700.woff2', AR],
    ['400', 'cairo-la-400.woff2', LA],
    ['700', 'cairo-la-700.woff2', LA]
  ].map((x) => '@font-face{font-family:"Cairo";font-style:normal;font-weight:' + x[0] + ';font-display:swap;src:url(/assets/fonts/' + x[1] + ') format("woff2");unicode-range:' + x[2] + '}');

  /* بنكتب بس اللي مختلف عن اللي في assets/css/styles.css. القيم الافتراضية هي
     نفس قيم الموقع النهاردة، فطول ما محدش نشر حاجة الملف ده ما بيغيّرش ولا
     بكسل: مفيش :root زيادة ومفيش قاعدة بتغطي حاجة. */
  const root = [];
  const extra = [];
  if (f.scale !== FONT_DEFAULT.scale) {
    root.push('--font-scale:' + f.scale);
    TYPE_STEPS.forEach((s) => root.push(s[0] + ':calc(' + s[1] + 'px * var(--font-scale))'));
  }
  if (f.family !== FONT_DEFAULT.family) {
    const stack = fontStack(f.family);
    root.push('--font-body:' + stack, '--font-head:' + stack);
    extra.push('body{font-family:var(--font-body)}');
    extra.push('h1,h2,h3,h4,h5,h6{font-family:var(--font-head)}');
  }
  if (f.headWeight !== FONT_DEFAULT.headWeight) {
    root.push('--font-head-weight:' + f.headWeight);
    extra.push('h1,h2,h3,h4,h5,h6{font-weight:var(--font-head-weight)}');
  }
  if (f.lineHeight !== FONT_DEFAULT.lineHeight) {
    root.push('--font-line:' + f.lineHeight);
    extra.push('body{line-height:var(--font-line)}');
  }
  const head = '/* خطوط الموقع — من assets/data/fonts.json، بتتعدل من /admin */\n' + faces.join('\n') + '\n';
  if (!root.length) return head;
  return head + ':root{' + root.join(';') + '}\n' + extra.join('\n') + '\n';
}
