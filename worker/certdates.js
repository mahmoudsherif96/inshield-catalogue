/* حساب مدة الضمان بالتقويم، مش بالمللي ثانية.
   القاعدة: خمس سنين من تاريخ التركيب، ويوم الانتهاء نفسه داخل الضمان.
   يعني التركيب 19/12/2026 ← الانتهاء 19/12/2031، والضمان شغال طول يوم 19/12/2031
   وبيسقط أول ما التاريخ يبقى 20/12/2031. */
const DAY = 864e5;

function ymd(iso) {
  if (!iso) return null;
  const s = String(iso).slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  return { y: +m[1], m: +m[2], d: +m[3] };
}
function pad(n) { return String(n).padStart(2, '0'); }
function fmt(a) { return a ? pad(a.d) + ' / ' + pad(a.m) + ' / ' + a.y : ''; }
function iso(a) { return a ? a.y + '-' + pad(a.m) + '-' + pad(a.d) : ''; }
function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
function addYears(a, n) {
  const y = a.y + n;
  const d = Math.min(a.d, daysInMonth(y, a.m));   /* 29 فبراير في سنة مش كبيسة ← آخر يوم في الشهر */
  return { y: y, m: a.m, d: d };
}
function cmp(a, b) { return (a.y - b.y) || (a.m - b.m) || (a.d - b.d); }
function days(a, b) { return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / DAY); }
function addMonths(a, n) {
  const t = a.m - 1 + n;
  const y = a.y + Math.floor(t / 12);
  const m = (t % 12 + 12) % 12 + 1;
  return { y: y, m: m, d: Math.min(a.d, daysInMonth(y, m)) };
}
/* الشهور المتبقية بالتقويم، مع تقريب الجزء الناقص:
   بنقف على نفس اليوم من الشهر، ولو اليوم اللي فاضل في الشهر الأخير نصّه أو أكتر
   بنعدّه شهر كامل - عشان الرقم يطابق اللي أي حد بيعدّه بصوابعه.
   مفيش خصم لشهر عشان يوم الشهر لسه مجاش (ده اللي كان بيقلل شهر). */
function monthsWhole(a, b) {
  if (cmp(b, a) <= 0) return 0;
  let m = (b.y - a.y) * 12 + (b.m - a.m);
  let anchor = addMonths(a, m);
  if (cmp(anchor, b) > 0) { m -= 1; anchor = addMonths(a, m); }
  const next = addMonths(a, m + 1);
  const span = days(anchor, next);
  const part = days(anchor, b);
  return Math.max(0, m + (span > 0 && part / span >= 0.5 ? 1 : 0));
}

/* تاريخ النهارده في القاهرة، مش UTC - عشان الشهادة اللي تتطبع ١ صباحاً تبقى صح */
export function cairoToday(now) {
  const d = now ? new Date(now) : new Date();
  const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return s; /* yyyy-mm-dd */
}

export function warrantyWindow(fittedIso, todayIso) {
  const start = ymd(fittedIso);
  if (!start) return null;
  const end = addYears(start, 5);
  const today = ymd(todayIso || cairoToday());
  if (!today) return null;
  const totalDays = days(start, end);
  const leftDays = days(today, end);
  const expired = cmp(today, end) > 0;           /* يوم الانتهاء نفسه لسه داخل */
  const notStarted = cmp(today, start) < 0;
  /* البار بيتحرك بنسبة اليوم، بمنزلة عشرية، عشان ميعلّقش على ١٠٠٪ شهر كامل */
  const used = expired ? 100 : notStarted ? 0 : Math.min(100, Math.max(0, (totalDays - leftDays) / totalDays * 100));
  const pctUsed = Math.round(used * 10) / 10;
  const remainingPct = expired ? 0 : Math.max(0.1, Math.round((100 - used) * 10) / 10);
  const months = expired || notStarted ? 0 : monthsWhole(today, end);
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  let label;
  if (expired) label = 'Expired on ' + fmt(end);
  else if (cmp(today, end) === 0) label = 'Expires today';
  else if (months === 0) label = 'Less than a month left';
  else label = years + (years === 1 ? ' year, ' : ' years, ') + remMonths + (remMonths === 1 ? ' month' : ' months');
  return {
    start: start, end: end, today: today,
    startLabel: fmt(start), endLabel: fmt(end), endIso: iso(end),
    expired: expired, notStarted: notStarted,
    years: years, months: remMonths, totalMonths: months,
    pctLeft: remainingPct, pctUsed: pctUsed,
    label: label
  };
}
