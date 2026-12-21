/* عامل الشهادات: بيرسم ملفات PDF (شهادة الضمان والشهادة النموذجية) لوحده.

   ليه عامل منفصل: مكتبات الرسم (pdf-lib + fontkit + تشكيل العربي) ٤٫٥ م.ب،
   وكانت بتتحمّل مع كل تشغيل للموقع عشان مسارين نادرين. بعد الفصل كود الموقع
   نزل من ٥٫٢٦ م.ب لـ٠٫٧٤ م.ب، فالتشغيل البارد بقى رخيص والموقع ما بقاش يقع.

   الرسم نفسه ما اتغيّرش: نفس buildCertOne وbuildCertPdf، ونفس الخطوط والختم
   (بتتجاب من الموقع نفسه على الشبكة، فمفيش نسخة تانية من الملفات في الريبو). */
import { buildCertOne } from './certone-srv.js';
import { buildCertPdf } from './certpdf-srv.js';
import { certPdfData } from './certdata.js';

const SITE = 'https://inshield-catalogue.inshield-eg.workers.dev';

/* أصول الموقع (الخطوط والختم) بتتقري من نفس المكان اللي الموقع بيخدمها منه. */
const SITE_ASSETS = {
  fetch(req) {
    const u = new URL(req.url);
    return fetch(SITE + u.pathname + (u.search || ''));
  }
};

function envWithAssets(env) {
  return Object.assign({}, env, { ASSETS: SITE_ASSETS });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const e = envWithAssets(env);

    if (url.pathname === '/render' && request.method === 'POST') {
      let body = null;
      try { body = await request.json(); } catch (err) { return new Response('bad json', { status: 400 }); }
      const rec = body && body.rec;
      if (!rec || typeof rec !== 'object') return new Response('no record', { status: 400 });
      try {
        const bytes = await buildCertOne(e, request, rec, body.num);
        return new Response(bytes, { status: 200, headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store' } });
      } catch (err) {
        return new Response('render failed: ' + String((err && err.message) || err), { status: 500 });
      }
    }

    if (url.pathname === '/sample' && request.method === 'GET') {
      try {
        const d = certPdfData({ name: 'اسم العميل', model: 'Mercedes-Benz G-Class', plate: 'ط ص ل 4821', at: Date.now() },
          'INS-2026-0000', '', ['كابوت', 'سقف', 'شنطة', 'أبواب', 'رفارف'], { y: 4, m: 11, pct: 98 });
        const pdf = await buildCertPdf(e, request, d);
        return new Response(pdf, { status: 200, headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store' } });
      } catch (err) {
        return new Response('sample failed: ' + String((err && err.message) || err), { status: 500 });
      }
    }

    return new Response('not found', { status: 404 });
  }
};
