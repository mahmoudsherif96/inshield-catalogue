/* بيانات الشهادة بالشكل اللي الرسم بيستخدمه: صفوف نصّية وقطع ومتبقي.
   في ملف لوحده عشان الموقع وعامل الشهادات يستخدموا نسخة واحدة، ومن غير ما
   الموقع يجرّ مكتبة الـPDF (اللي في certpdf-srv.js) عشان دالة صغيرة زي دي. */
export function certPdfData(rec, num, rowsHtml, chips, left) {
  const v = function (x) { return String(x == null ? '' : x).trim(); };
  const at = rec.at ? new Date(rec.at) : null;
  const fmt = function (d) { return d ? (String(d.getDate()).padStart(2, '0') + ' / ' + String(d.getMonth() + 1).padStart(2, '0') + ' / ' + d.getFullYear()) : ''; };
  const rows = [];
  if (v(rec.name)) rows.push(['الاسم', v(rec.name), '']);
  if (v(rec.model)) rows.push(['العربية', v(rec.model), '']);
  if (v(rec.plate)) rows.push(['رقم اللوحة', v(rec.plate), 'ltr']);
  if (at) rows.push(['تاريخ التركيب', fmt(at), 'ltr']);
  return { num: String(num || ''), rows: rows, chips: chips || [], left: left || null };
}
