/* عامل الشهادات: بيرسم ملفات PDF (شهادة الضمان والشهادة النموذجية) لوحده.

   ليه عامل منفصل: مكتبات الرسم (pdf-lib + fontkit + تشكيل العربي) ٤٫٥ م.ب،
   وكانت بتتحمّل مع كل تشغيل للموقع عشان مسارين نادرين. بعد الفصل كود الموقع
   نزل من ٥٫٢٦ م.ب لـ٠٫٧٤ م.ب، فالتشغيل البارد بقى رخيص والموقع ما بقاش يقع.

   الرسم نفسه ما اتغيّرش: نفس buildCertOne وbuildCertPdf، ونفس الخطوط والختم.
   الأصول بتتجاب من الموقع، ولو الموقع ما ردّش بنجيبها من الريبو مباشرة. */
import { buildCertOne } from './certone-srv.js';
import { buildCertPdf } from './certpdf-srv.js';
import { certPdfData } from './certdata.js';

const SITE = 'https://inshield-catalogue.inshield-eg.workers.dev';
const RAW = 'https://raw.githubusercontent.com/mahmoudsherif96/inshield-catalogue/main';

/* أصول الموقع (الخطوط والختم): الموقع الأول، والريبو خطة بديلة. */
const SITE_ASSETS = {
  async fetch(req) {
    const u = new URL(req.url);
    const path = u.pathname + (u.search || '');
    let first = null;
    try { first = await fetch(SITE + path); } catch (err) { first = null; }
    if (first && first.ok) return first;
    try { return await fetch(RAW + path); } catch (err) {
      return first || new Response('asset ' + path, { status: 502 });
    }
  }
};

function envWithAssets(env) {
  return Object.assign({}, env, { ASSETS: SITE_ASSETS });
}

function fail(where, err) {
  const msg = String((err && err.stack) || (err && err.message) || err);
  return new Response(where + ': ' + msg.slice(0, 400), { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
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
        return fail('render failed', err);
      }
    }

    if (url.pathname === '/sample' && request.method === 'GET') {
      try {
        const d = certPdfData({ name: 'اسم العميل', model: 'Mercedes-Benz G-Class', plate: 'ط ص ل 4821', at: Date.now() },
          'INS-2026-0000', '', ['كابوت', 'سقف', 'شنطة', 'أبواب', 'رفارف'], { y: 4, m: 11, pct: 98 });
        const pdf = await buildCertPdf(e, request, d);
        return new Response(pdf, { status: 200, headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store' } });
      } catch (err) {
        return fail('sample failed', err);
      }
    }

    return new Response('not found', { status: 404 });
  }
};
