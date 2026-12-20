/* شهادة صفحة واحدة - نفس اللي اتوافق عليها بالظبط، بس بتترسم على السيرفر
   من سجل الضمان الحقيقي. الملف ده هو المصدر الوحيد للرسم: one.mjs بينده عليه
   محلياً، والوركر بينده عليه من /api/cert.pdf. */
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { warrantyWindow } from './certdates.js';
import { rowsOf, kit, pctOf } from '../variants.mjs';
import { TE, TA, LABELS, labelAr } from '../seal.mjs';

const A4 = { w: 595.28, h: 841.89 };
const C = (r, g, b) => rgb(r / 255, g / 255, b / 255);
const DEEP = C(11, 58, 35);
const GREEN = C(16, 94, 54);
const LIME = C(146, 224, 170);
const MINT = C(198, 230, 208);
const INK = C(18, 21, 19);
const GREY = C(116, 122, 117);
const HAIR = C(224, 228, 224);
const WHITE = C(255, 255, 255);
const SOFT = C(62, 68, 63);


const LX = 36, RX = A4.w - 36, W = RX - LX, GAP = 14;
const COL = (W - GAP * 3) / 4;
const EN_S = 7.5, EN_LH = 10.0, AR_S = 7.7, AR_LH = 11.1;
const RULE_ABOVE = 12, HEAD_BODY = 13, SEC_AFTER = 20;

function arPara(K, s, x, y, w, size, o) {
  const p = o || {};
  return K.para(s, x, y, w, size, { align: 'right', color: p.color, lineH: p.lineH });
}
function arBullets(K, items, x, y, w, size, o) {
  const p = o || {};
  const lh = p.lineH || size * 1.7;
  let yy = y;
  items.forEach((it) => {
    K.page.drawRectangle({ x: x + w - 2.6, y: yy + size * 0.34, width: 2, height: 2, color: p.dot });
    yy = K.para(it, x, yy, w - 11, size, { align: 'right', color: p.color, lineH: lh });
  });
  return yy;
}
function fit(D, s, w, size, min) {
  let z = size;
  while (z > (min || 6.5) && D.blockWidth(s, z, true) > w) z -= 0.15;
  return z;
}
function centredTracked(D, s, cx, y, size, o) {
  const p = o || {};
  const w = D.trackedWidth(s, size, p);
  D.tracked(s, cx - w / 2, y, size, p);
  return w;
}

/* الختم: حلقة رفيعة، والشعار في النص، والكلام أفقي نضيف - مفيش دوران
   ومفيش حروف على قوس، فبيطلع حاد في الطباعة على أي مقاس. */
function divider(p, y, o) {
  const opt = o || {};
  const strong = opt.strong === true;
  const aLen = strong ? 58 : 46, bLen = strong ? 30 : 26;
  if (opt.accent === false) {
    p.drawLine({ start: { x: LX, y }, end: { x: RX, y }, thickness: 0.4, color: GREEN, opacity: 0.2 });
    return;
  }
  p.drawLine({ start: { x: RX - aLen, y }, end: { x: RX, y }, thickness: strong ? 2.2 : 1.3, color: GREEN });
  p.drawLine({ start: { x: RX - aLen - bLen, y }, end: { x: RX - aLen, y }, thickness: strong ? 1.0 : 0.8, color: GREEN, opacity: strong ? 0.6 : 0.5 });
  p.drawLine({ start: { x: LX, y }, end: { x: RX - aLen - bLen, y }, thickness: strong ? 0.5 : 0.45, color: GREEN, opacity: strong ? 0.32 : 0.26 });
}

function sealFlat(p, D, mark, cx, cy, d) {
  const k = d / 74;              /* كل حاجة جوه الختم بتتحجّم مع القطر */
  const R = d / 2;
  p.drawCircle({ x: cx, y: cy, size: R, borderColor: DEEP, borderWidth: Math.max(0.9, 1.1 * k) });
  p.drawCircle({ x: cx, y: cy, size: R - 3.2 * k, borderColor: DEEP, borderWidth: 0.35 });
  centredTracked(D, 'INSHIELD', cx, cy + 22.5 * k, 5.8 * k, { color: DEEP, bold: true, track: 1.35 * k });
  const sh = 23 * k;
  p.drawImage(mark, { x: cx - sh * 0.472, y: cy - 10.5 * k, width: sh * 0.944, height: sh });
  centredTracked(D, 'WARRANTY', cx, cy - 18.5 * k, 4.4 * k, { color: DEEP, bold: true, track: 0.85 * k });
  centredTracked(D, 'CERTIFICATE', cx, cy - 24.8 * k, 4.4 * k, { color: DEEP, bold: true, track: 0.85 * k });
}

function build(pdf, F, rec, mark, lock) {
  const p = pdf.addPage([A4.w, A4.h]);
  const D = kit(p, F.display);
  const B = kit(p, F.body);
  const w = warrantyWindow(rec.fitted, rec.now);
  const rows = rowsOf(rec);
  p.drawRectangle({ x: 0, y: 0, width: A4.w, height: A4.h, color: WHITE });

  /* ---------- الماست هيد: اللوك أب الكامل ---------- */
  p.drawRectangle({ x: 0, y: A4.h - 40, width: A4.w, height: 40, color: DEEP });
  p.drawImage(lock, { x: LX + 14, y: A4.h - 33, width: 25 * (1211 / 449), height: 25 });
  const num = String(rec.num || '');
  const nl = D.trackedWidth('CERTIFICATE', 6.4, { track: 1.3 });
  D.tracked('CERTIFICATE', RX - nl, A4.h - 20, 6.4, { color: MINT, track: 1.3 });
  D.text(num, RX - D.width(num, 12.5, true), A4.h - 35, 12.5, { bold: true, color: WHITE });
  D.text('Warranty Certificate', LX, A4.h - 60, 12.5, { bold: true, color: INK });
  B.block('شهادة ضمان', RX - B.blockWidth('شهادة ضمان', 9.6, true), A4.h - 60, 9.6, { bold: true, color: GREEN });
  D.text(TE.term, LX, A4.h - 72, 7.4, { color: GREY });
  const termAr = TA.term;
  B.block(termAr, RX - B.blockWidth(termAr, 7.6), A4.h - 72, 7.6, { color: GREY });
  divider(p, A4.h - 82, { strong: true });

  /* ---------- عنوان قسم: الرقم والعربي يمين، الإنجليزي شمال، على قاعدة واحدة ---------- */
  function secHead(number, en, ar, y, arSize) {
    divider(p, y + RULE_ABOVE);
    const nw = D.width(number, 9.2, true);
    let asz = arSize || 9.6;
    const enW = D.trackedWidth(en.toUpperCase(), 7.2, { track: 1.1 });
    const room = RX - nw - 7 - (LX + nw + 7 + enW + 16);
    while (asz > 8.4 && B.blockWidth(ar, asz, true) > room) asz -= 0.1;
    const aw = B.blockWidth(ar, asz, true);
    D.text(number, RX - nw, y, 9.2, { bold: true, color: GREEN });
    B.block(ar, RX - nw - 7 - aw, y, asz, { bold: true, color: INK });
    D.text(number, LX, y + 0.6, 9.2, { bold: true, color: GREEN });
    D.tracked(en.toUpperCase(), LX + nw + 7, y + 0.6, 7.2, { color: DEEP, bold: true, track: 1.1 });
  }

  /* ---------- 01 البيانات ---------- */
  let y = A4.h - 94;
  secHead('01', 'Customer Information', 'بيانات العميل', y, 10);
  y -= HEAD_BODY;
  const byLabel = {};
  rows.forEach((r) => { byLabel[r[0]] = r[1]; });
  const grid = [
    [['Certificate No.', 1], ['Customer Name', 1], ['Phone', 1], ['Plate Number', 1]],
    [['Vehicle Model', 1], ['Model Year', 1], ['Chassis (VIN)', 2]],
    [['Kit', 2], ['Pieces Fitted', 2]],
    [['Installed By', 2], ['Installation Date', 1], ['Warranty Expiry', 1]]
  ];
  const pitch = 26.5;
  grid.forEach((line, li) => {
    let x = LX;
    line.forEach(([label, span]) => {
      const wCell = COL * span + GAP * (span - 1);
      const val = byLabel[label];
      if (val) {
        const lw = D.trackedWidth(label.toUpperCase(), 6.4, { track: 0.7 });
        D.tracked(label.toUpperCase(), x, y, 6.4, { color: GREY, track: 0.7 });
        if (LABELS[label]) {
          let asz = 6.9;
          while (asz > 5.6 && B.blockWidth(LABELS[label], asz) > wCell - lw - 6) asz -= 0.1;
          B.block(LABELS[label], x + lw + 5, y, asz, { color: GREY });
        }
        const size = fit(D, val, wCell, 8.6, 6.9);
        D.block(val, x, y - 12, size, { bold: true, color: INK });
      }
      x += wCell + GAP;
    });
    y -= pitch;
    if (li < grid.length - 1) divider(p, y + 9.5, { accent: false });
  });

  /* ---------- 02 العداد ---------- */
  y -= 12;
  const ch = 29;
  p.drawRectangle({ x: LX, y: y - ch, width: W, height: ch, color: DEEP });
  D.text('02', LX + 10, y - 12, 9.2, { bold: true, color: WHITE });
  D.tracked('WARRANTY STATUS', LX + 10 + D.width('02', 9.2, true) + 7, y - 10.5, 6.4, { color: MINT, track: 1.2 });
  const statAr = 'حالة الضمان';
  B.block(statAr, RX - 10 - 9.2 - 7 - B.blockWidth(statAr, 7.8, true), y - 12, 7.8, { bold: true, color: MINT });
  D.text('02', RX - 10 - D.width('02', 9.2, true), y - 12, 9.2, { bold: true, color: WHITE });
  const pct = pctOf(w);
  D.text(pct, LX + 10, y - 23.5, 15.5, { bold: true, color: w.expired ? MINT : LIME });
  const pw = D.width(pct, 15.5, true);
  D.text(w.label, LX + 34 + pw, y - 23.5, 10, { bold: true, color: WHITE });
  const la = labelAr(w);
  B.block(la, RX - 10 - B.blockWidth(la, 9, true), y - 23.5, 9, { bold: true, color: MINT });
  if (!w.expired) {
    p.drawRectangle({ x: LX + 10, y: y - ch + 2, width: W - 20, height: 2, color: C(38, 92, 62) });
    p.drawRectangle({ x: LX + 10, y: y - ch + 2, width: Math.max(2, (W - 20) * w.pctLeft / 100), height: 2, color: LIME });
  }
  y = y - ch;

  /* ---------- 03 نطاق الضمان ---------- */
  y -= SEC_AFTER;
  secHead('03', 'Warranty Coverage', TA.coverHead, y, 10);
  y -= HEAD_BODY;
  const cw = (W - 26) / 2, xR = RX - cw;
  const en1 = B.para(TE.coverLead, LX, y, cw, EN_S, { color: SOFT, lineH: EN_LH });
  const en2 = B.bullets(TE.cover, LX, en1 - 1, cw, EN_S, { color: SOFT, lineH: EN_LH, dot: GREEN });
  const ar1 = arPara(B, TA.coverLead, xR, y, cw, AR_S, { color: SOFT, lineH: AR_LH });
  const ar2 = arBullets(B, TA.cover, xR, ar1 - 1, cw, AR_S, { color: SOFT, dot: GREEN, lineH: AR_LH });
  y = Math.min(en2, ar2);

  function pair(enFn, arFn) {
    const a = enFn(y);
    const b = arFn(y);
    y = Math.min(a, b);
  }

  /* ---------- 04-07 ---------- */
  y -= SEC_AFTER;
  secHead('04', 'Installation Warranty', TA.instHead, y);
  y -= HEAD_BODY;
  pair((yy) => B.para(TE.inst, LX, yy, cw, EN_S, { color: SOFT, lineH: EN_LH }),
       (yy) => arPara(B, TA.inst, xR, yy, cw, AR_S, { color: SOFT, lineH: AR_LH }));

  y -= SEC_AFTER;
  secHead('05', 'Replacement Policy After 30 Days', TA.repHead, y);
  y -= HEAD_BODY;
  pair((yy) => B.para(TE.rep[1], LX, B.para(TE.rep[0], LX, yy, cw, EN_S, { color: SOFT, lineH: EN_LH }) - 2, cw, EN_S, { color: SOFT, lineH: EN_LH }),
       (yy) => arPara(B, TA.rep[1], xR, arPara(B, TA.rep[0], xR, yy, cw, AR_S, { color: SOFT, lineH: AR_LH }) - 2, cw, AR_S, { color: SOFT, lineH: AR_LH }));

  y -= SEC_AFTER;
  secHead('06', 'Warranty Exclusions', TA.exclHead, y);
  y -= HEAD_BODY;
  pair((yy) => B.bullets(TE.excl, LX, B.para(TE.exclLead, LX, yy, cw, EN_S, { color: GREY, lineH: EN_LH }) - 1, cw, EN_S, { color: SOFT, lineH: EN_LH, dot: GREEN }),
       (yy) => arBullets(B, TA.excl, xR, arPara(B, TA.exclLead, xR, yy, cw, AR_S, { color: GREY, lineH: AR_LH }) - 1, cw, AR_S, { color: SOFT, dot: GREEN, lineH: AR_LH }));

  y -= SEC_AFTER;
  secHead('07', 'Contact Information', TA.contactHead, y);
  y -= HEAD_BODY;
  pair((yy) => B.para(TE.contact, LX, B.para(TE.brand, LX, yy, cw, 8.1, { color: INK, lineH: 11.4 }), cw, 8.1, { color: INK, lineH: 11.4 }),
       (yy) => arPara(B, TA.contact, xR, arPara(B, TA.brand, xR, yy, cw, 8.3, { color: INK, lineH: 12 }), cw, 8.3, { color: INK, lineH: 12 }));

  /* ---------- الختم في النص تحت + التذييل ---------- */
  sealFlat(p, D, mark, A4.w / 2, 79, 68);
  p.drawRectangle({ x: 0, y: 0, width: A4.w, height: 34, color: DEEP });
  D.text('InShield \u2013 Interior Protection', LX, 20, 7.4, { color: WHITE });
  D.text(TE.contact, LX, 10, 7.2, { color: MINT });
  const pg = 'Certificate ' + num + '  \u00b7  1 / 1';
  D.text(pg, RX - D.width(pg, 7.4), 20, 7.4, { color: MINT });
  return { y, p };
}


/* الخطوط والصور بتوصل من برّه: محلياً من الديسك، وعلى الوركر من ASSETS. */
async function face(pdf, bytes) { return pdf.embedFont(bytes, { subset: true }); }

export async function renderCertPdf(o) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const f = o.fonts;
  const laR = await face(pdf, f.laR), laB = await face(pdf, f.laB), laM = await face(pdf, f.laM);
  const arR = await face(pdf, f.arR), arB = await face(pdf, f.arB);
  const kR = await face(pdf, f.kufiR), kB = await face(pdf, f.kufiB);
  const F = {
    display: { r: laR, b: laB, ar: kR, arB: kB },
    body: { r: laR, b: laM, ar: arR, arB: arB }
  };
  const mark = await pdf.embedPng(o.mark);
  const lock = await pdf.embedPng(o.lock);
  const out = build(pdf, F, o.rec, mark, lock);
  const bytes = await pdf.save();
  return { bytes: bytes, bottom: out.y };
}
