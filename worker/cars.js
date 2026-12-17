/* تعديل العربيات من اللوحة: قطع الكيت وصورة الصالون.
   قاعدة واحدة في الملف ده: كل حقل ليه كاتب واحد.
   - قطع الكيت: الدالة writePieces بتكتب kitRows[].pieces و m.pieces مع بعض،
     فمستحيل واحد منهم يتكتب لوحده. tools/check-piece-copies.mjs بيتحقق بعدها.
   - صورة الصالون: اللوحة ما بتكتبش m.interior خالص. بتكتب سطر في
     assets/data/interiors/group-admin.json، و tools/merge-interiors.mjs هو اللي
     بيحوّله لـ interior في الديبلوي - زي ما بيعمل مع كل صورة تانية. */

export const PHOTO_LEDGER = 'assets/data/interiors/group-admin.json';

export function findModel(cat, id) {
  for (const b of (cat && cat.brands) || []) {
    for (const m of b.models || []) if (m.id === id) return { brand: b, model: m };
  }
  return null;
}

export function rowsForPicker(cat) {
  const out = [];
  for (const b of (cat && cat.brands) || []) {
    for (const m of b.models || []) {
      out.push({
        id: m.id,
        handle: m.handle || '',
        brandId: b.id || '',
        brand: b.name || '',
        brandAr: b.ar || b.name || '',
        name: m.name || '',
        ar: m.ar || '',
        years: (m.years || []).map((y) => (Array.isArray(y) ? y.join('-') : String(y))).join(', '),
        kitRows: (m.kitRows || []).length,
        pieces: piecesOf(m).length,
        interior: m.interior || ''
      });
    }
  }
  return out;
}

/* قايمة القطع اللي بتظهر للعميل: kitRows الأول، وبعدين نسخة الموديل لو مفيش صفوف. */
export function piecesOf(m) {
  const rows = m.kitRows || [];
  if (rows.length === 1) return (rows[0].pieces || []).map((p) => ({ n: p.n || '', en: p.en || '', ar: p.ar || '' }));
  if (rows.length > 1) {
    const first = rows[0].pieces || [];
    const same = rows.every((r) => JSON.stringify(r.pieces || []) === JSON.stringify(first));
    return same ? first.map((p) => ({ n: p.n || '', en: p.en || '', ar: p.ar || '' })) : null;
  }
  return (m.pieces || []).map((p) => ({ n: p.n || '', en: p.en || '', ar: p.ar || '' }));
}

export function validatePieces(list) {
  if (!Array.isArray(list)) return { ok: false, error: 'القطع مش مقروءة' };
  if (list.length > 40) return { ok: false, error: 'أقصى عدد قطع ٤٠' };
  const out = [];
  const seen = {};
  for (let i = 0; i < list.length; i++) {
    const p = list[i] || {};
    const ar = String(p.ar || '').trim();
    const en = String(p.en || '').trim();
    const n = String(p.n || '').trim();
    if (!ar) return { ok: false, error: 'القطعة ' + (i + 1) + ': الاسم العربي مطلوب' };
    if (ar.length > 60 || en.length > 60) return { ok: false, error: 'القطعة ' + (i + 1) + ': الاسم طويل' };
    if (seen[ar]) return { ok: false, error: 'القطعة «' + ar + '» مكررة' };
    seen[ar] = 1;
    const rec = { n: n, en: en, ar: ar };
    if (en) rec.canonical = en;
    out.push(rec);
  }
  return { ok: true, pieces: out };
}

/* الكاتب الوحيد للقطع: الصفوف ونسخة الموديل في نفس اللحظة. */
export function writePieces(m, pieces, when) {
  const rows = m.kitRows || [];
  if (rows.length) {
    for (const r of rows) r.pieces = pieces.map((p) => Object.assign({}, p));
    /* نسخة الموديل بتتكتب بس لما الصفوف كلها بنفس القايمة، عشان ما نطمسش فئات */
    m.pieces = pieces.map((p) => Object.assign({}, p));
  } else {
    m.pieces = pieces.map((p) => Object.assign({}, p));
  }
  m.piecesEditedAt = when;
  return m;
}

/* سطر الليدجر لصورة صالون: الشكل اللي merge-interiors بيفهمه. */
export function photoEntry(modelId, file, when, note) {
  return {
    model: modelId,
    file: file,
    serve_as: file + '?v=' + String(when).replace(/\D/g, '').slice(-6),
    supersedes: true,
    note: note || 'من لوحة الإدارة'
  };
}

export function readLedger(raw) {
  if (!raw) return { version: 1, note: 'صور الصالون اللي جاية من اللوحة. merge-interiors هو اللي بيحوّلها لـ interior.', entries: [] };
  try {
    const d = JSON.parse(raw);
    if (Array.isArray(d)) return { version: 1, entries: d };
    if (!Array.isArray(d.entries)) d.entries = [];
    return d;
  } catch (e) {
    return { version: 1, entries: [] };
  }
}

export function upsertLedger(ledger, entry) {
  ledger.entries = (ledger.entries || []).filter((e) => e && e.model !== entry.model);
  ledger.entries.push(entry);
  return ledger;
}

export function removeFromLedger(ledger, modelId) {
  const before = (ledger.entries || []).length;
  ledger.entries = (ledger.entries || []).filter((e) => e && e.model !== modelId);
  return before !== ledger.entries.length;
}
