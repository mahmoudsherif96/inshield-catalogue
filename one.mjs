/* شهادة صفحة واحدة: نفس اللي اتوافق عليها، والرسم نفسه بقى في
   worker/certone.js عشان الموقع يطلع نفس الملف بالحرف.
   ده ملف التشغيل المحلي بس: بيقرا الخطوط والصور من الديسك وبيحفظ الـPDF. */
import fs from 'node:fs';
import { renderCertPdf } from './worker/certone.js';

const Q = '/usr/share/fonts/truetype/quicksand/';
const NA = '/usr/share/fonts/truetype/noto/';

export async function buildOne(rec) {
  const read = (p) => fs.readFileSync(p);
  const out = await renderCertPdf({
    rec: rec,
    fonts: {
      laR: read(Q + 'Quicksand-Regular.ttf'), laB: read(Q + 'Quicksand-Bold.ttf'), laM: read(Q + 'Quicksand-Medium.ttf'),
      arR: read(NA + 'NotoSansArabic-Regular.ttf'), arB: read(NA + 'NotoSansArabic-Bold.ttf'),
      kufiR: read(NA + 'NotoKufiArabic-Regular.ttf'), kufiB: read(NA + 'NotoKufiArabic-Bold.ttf')
    },
    mark: read('/tmp/ish/assets/img/seal-mark.png'),
    lock: read('/tmp/ish/assets/img/lockup-cut.png')
  });
  return out.bytes;
}

const REC = {
  num: '341312', name: 'محمد أحمد', phone: '01212424490',
  model: 'Geely EX2', trim: 'Pro Max', year: '2025',
  plate: 'ط ص ل 4821', vin: 'L6T7844Z0RV000000',
  kit: 'كيت الحماية الداخلية — الطقم الكامل',
  pieces: 'الشاشة · العدادات · الكونسول الوسطى · البيانو بلاك',
  installer: 'أحمد — فرع مدينة نصر',
  fitted: '2026-12-19T00:00:00.000Z'
};

if (process.argv[1] && process.argv[1].endsWith('one.mjs')) {
  const out = process.argv[2] || '/tmp/cert-one.pdf';
  const bytes = await buildOne(REC);
  fs.writeFileSync(out, bytes);
  console.log('wrote', out, bytes.length);
}
