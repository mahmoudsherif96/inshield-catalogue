/* عدّاد فتح صفحات العربيات — Durable Object واحد، SQLite جواه.
   كل فتحة صفحة عربية = صف واحد في (اليوم، الماركة، الموديل) بيتزوّد واحد.
   مفيش كوكيز ومفيش أي حاجة عن الزائر بتتخزن: لا IP ولا جهاز ولا مسار تصفح.
   السقف اليومي للصفوف الجديدة بيمنع أي حد يحاول يملأ الجدول بمفاتيح مفتعلة. */
const DAY_CAP = 5000;

export class ViewCounter {
  constructor(state, env) {
    this.state = state;
    this.sql = state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS views (day TEXT NOT NULL, brand TEXT NOT NULL, model TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, last TEXT, PRIMARY KEY (day, brand, model))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, keys INTEGER NOT NULL DEFAULT 0)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS taps (day TEXT NOT NULL, brand TEXT NOT NULL, model TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, last TEXT, PRIMARY KEY (day, brand, model))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, worker INTEGER NOT NULL DEFAULT 0, kv_read INTEGER NOT NULL DEFAULT 0, kv_write INTEGER NOT NULL DEFAULT 0)');
    /* مصدر الزيارة: تصنيف واحد + هوست المُحيل + تاجات اللينك. مفيش مسار ولا
       كويري ولا أي حاجة عن الشخص — الهوست بس، زي ما الطلب نفسه طلب. */
    this.sql.exec('CREATE TABLE IF NOT EXISTS sources (day TEXT NOT NULL, bucket TEXT NOT NULL, host TEXT NOT NULL DEFAULT \'\', usrc TEXT NOT NULL DEFAULT \'\', umed TEXT NOT NULL DEFAULT \'\', ucamp TEXT NOT NULL DEFAULT \'\', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, bucket, host, usrc, umed, ucamp))');
  }

  async fetch(request) {
    const u = new URL(request.url);
    if (u.pathname === '/hit') {
      const d = u.searchParams.get('d');
      const b = u.searchParams.get('b');
      const m = u.searchParams.get('m');
      if (!d || !b || !m) return new Response('bad', { status: 400 });
      const seen = [...this.sql.exec('SELECT 1 AS x FROM views WHERE day = ? AND brand = ? AND model = ? LIMIT 1', d, b, m)];
      if (!seen.length) {
        const row = [...this.sql.exec('SELECT keys FROM days WHERE day = ?', d)][0];
        const keys = row ? row.keys : 0;
        if (keys >= DAY_CAP) return new Response(null, { status: 204 });
        if (row) this.sql.exec('UPDATE days SET keys = keys + 1 WHERE day = ?', d);
        else this.sql.exec('INSERT INTO days (day, keys) VALUES (?, 1)', d);
      }
      const now = new Date().toISOString();
      this.sql.exec('INSERT INTO views (day, brand, model, n, last) VALUES (?, ?, ?, 1, ?) ON CONFLICT(day, brand, model) DO UPDATE SET n = n + 1, last = excluded.last', d, b, m, now);
      /* نفس الفتحة بتتكتب على صف المصدر كمان: تصنيف + هوست + تاجات. */
      const sb = (u.searchParams.get('s') || 'direct').slice(0, 20);
      const sh = (u.searchParams.get('r') || '').slice(0, 80);
      const su = (u.searchParams.get('us') || '').slice(0, 40);
      const sm = (u.searchParams.get('um') || '').slice(0, 40);
      const sc = (u.searchParams.get('uc') || '').slice(0, 40);
      this.sql.exec('INSERT INTO sources (day, bucket, host, usrc, umed, ucamp, n) VALUES (?, ?, ?, ?, ?, ?, 1) ON CONFLICT(day, bucket, host, usrc, umed, ucamp) DO UPDATE SET n = n + 1', d, sb, sh, su, sm, sc);
      return new Response(null, { status: 204 });
    }
    /* نقرة واتساب: رقم واحد بيتزوّد، مفيش أي حاجة عن الشخص. */
    if (u.pathname === '/tap' && request.method === 'POST') {
      const d = u.searchParams.get('d'), b = (u.searchParams.get('b') || '').slice(0, 60), m = (u.searchParams.get('m') || '').slice(0, 80);
      if (!d) return new Response('bad', { status: 400 });
      this.sql.exec('INSERT INTO taps (day, brand, model, n, last) VALUES (?, ?, ?, 1, ?) ON CONFLICT(day, brand, model) DO UPDATE SET n = n + 1, last = excluded.last', d, b, m, new Date().toISOString());
      return new Response(null, { status: 204 });
    }
    /* قراءة يوم واحد: كام صفحة عربية اتفتحت النهاردة. */
    if (u.pathname === '/day') {
      const d = u.searchParams.get('d');
      if (!d) return new Response('bad', { status: 400 });
      const r = [...this.sql.exec('SELECT COALESCE(SUM(n),0) AS n, MAX(last) AS last FROM views WHERE day = ?', d)][0];
      const t = [...this.sql.exec('SELECT COALESCE(SUM(n),0) AS n FROM taps WHERE day = ?', d)][0];
      /* المصدر: التصنيفات التلاتة اللي على الكارت، والهوستات اللي ورا التصنيف الأول. */
      /* واتساب = الباقي، فصفوف «مباشر» اللي اتكتبت قبل ما تتغير القاعدة بتتجمّع معاه. */
      /* المصدر بأربع خانات: فيسبوك، جوجل، إعلانات (لينك متوسّم)، وواتساب = الباقي.
         التصنيف بيتحسب من الهوست والتاج المخزّنين، مش من عمود التصنيف، عشان
         الصفوف القديمة تفضل مقروءة لو القاعدة اتغيرت. */
      const src = { facebook: 0, google: 0, ads: 0, whatsapp: 0, hosts: [] };
      try {
        for (const row of this.sql.exec(
          "SELECT CASE WHEN usrc != '' AND usrc != 'whatsapp' THEN 'ads' "
          + "WHEN host LIKE '%facebook%' OR host LIKE 'fb.%' OR host LIKE '%fbcdn%' THEN 'facebook' "
          + "WHEN host LIKE '%google%' THEN 'google' ELSE 'whatsapp' END AS b, SUM(n) AS n "
          + 'FROM sources WHERE day = ? GROUP BY b', d)) {
          if (Object.prototype.hasOwnProperty.call(src, row.b)) src[row.b] = row.n;
        }
        for (const row of this.sql.exec("SELECT host, SUM(n) AS n FROM sources WHERE day = ? AND host != '' GROUP BY host ORDER BY n DESC, host ASC LIMIT 5", d)) {
          src.hosts.push({ host: row.host, n: row.n });
        }
      } catch (e) { /* لو الجدول لسه مش موجود، الأرقام تفصل على صفر بدل ما اليوم كله يقع */ }
      return Response.json({ day: d, opens: r ? r.n : 0, last: r ? r.last : null, taps: t ? t.n : 0, sources: src });
    }
    /* أيام الفترة: عشان «أكتر يوم» يبقى رقم مقروء مش تخمين. */
    if (u.pathname === '/days') {
      const n = Math.min(90, Math.max(1, parseInt(u.searchParams.get('n') || '14', 10) || 14));
      const rows = [...this.sql.exec('SELECT day, SUM(n) AS n FROM views GROUP BY day ORDER BY day DESC LIMIT ?', n)]
        .map((r) => ({ day: r.day, opens: r.n }));
      const best = [...this.sql.exec('SELECT day, SUM(n) AS n FROM views GROUP BY day ORDER BY n DESC, day ASC LIMIT 1')][0] || null;
      const tr = [...this.sql.exec('SELECT day, SUM(n) AS n FROM taps GROUP BY day')];
      const taps = {}; tr.forEach((x) => { taps[x.day] = x.n; });
      return Response.json({ days: rows.reverse().map((r) => ({ day: r.day, opens: r.opens, taps: taps[r.day] || 0 })),
        busiest: best ? { day: best.day, opens: best.n } : null,
        tapsTotal: tr.reduce((a, x) => a + x.n, 0) });
    }
    /* عدّاد استهلاكنا إحنا: بيزوّد أرقام اليوم، مش بيستبدلها. */
    if (u.pathname === '/meter' && request.method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch (e) { return new Response('bad', { status: 400 }); }
      const d = String(body.d || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Response('bad', { status: 400 });
      const n = (k) => Math.max(0, Math.min(1e7, Math.round(+body[k] || 0)));
      this.sql.exec('INSERT INTO usage (day, worker, kv_read, kv_write) VALUES (?, ?, ?, ?) ON CONFLICT(day) DO UPDATE SET worker = worker + excluded.worker, kv_read = kv_read + excluded.kv_read, kv_write = kv_write + excluded.kv_write', d, n('worker'), n('kv_read'), n('kv_write'));
      return new Response(null, { status: 204 });
    }
    if (u.pathname === '/usage') {
      const d = u.searchParams.get('d') || '';
      const row = [...this.sql.exec('SELECT worker, kv_read, kv_write FROM usage WHERE day = ?', d)][0] || { worker: 0, kv_read: 0, kv_write: 0 };
      const best = [...this.sql.exec('SELECT day, worker FROM usage ORDER BY worker DESC, day ASC LIMIT 1')][0] || null;
      return Response.json({ day: d, worker: row.worker, kv_read: row.kv_read, kv_write: row.kv_write, busiest: best ? { day: best.day, worker: best.worker } : null });
    }
    /* صفوف يوم واحد: كام صفحة مختلفة اتفتحت وكام مرة، عشان شكل الزيارات يتقاس. */
    if (u.pathname === '/day-rows') {
      const d = u.searchParams.get('d');
      if (!d) return new Response('bad', { status: 400 });
      const rows = [...this.sql.exec('SELECT brand, model, n, last FROM views WHERE day = ? ORDER BY n DESC, brand ASC, model ASC LIMIT 1000', d)]
        .map((r) => ({ brand: r.brand, model: r.model, n: r.n, last: r.last }));
      const total = rows.reduce((a, x) => a + x.n, 0);
      return Response.json({ day: d, total, pages: rows.length, rows });
    }
    /* مسح نقرات يوم: للتنضيف بعد التجربة، بيرجع عدد الصفوف المتمسوحة. */
    if (u.pathname === '/taps-clear' && request.method === 'POST') {
      const d = u.searchParams.get('d');
      if (!d) return new Response('bad', { status: 400 });
      const before = [...this.sql.exec('SELECT COUNT(*) AS n FROM taps WHERE day = ?', d)][0];
      this.sql.exec('DELETE FROM taps WHERE day = ?', d);
      return Response.json({ ok: true, day: d, cleared: before ? before.n : 0 });
    }
    /* أعلى عربيات بنقرة واتساب: نفس شكل /top بس من جدول النقرات. */
    if (u.pathname === '/top-taps') {
      const days = u.searchParams.get('days') === '30' ? 30 : 7;
      const since = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
      const rows = [...this.sql.exec('SELECT brand, model, SUM(n) AS n FROM taps WHERE day >= ? GROUP BY brand, model ORDER BY n DESC, brand ASC, model ASC LIMIT 200', since)];
      return Response.json({ days, since, rows });
    }
    /* من أول ما العدّاد اشتغل: مجموع كل الفتحات والنقرات، وأول يوم. */
    if (u.pathname === '/total') {
      const v = [...this.sql.exec('SELECT COALESCE(SUM(n),0) AS n, MIN(day) AS first, MAX(last) AS last FROM views')][0] || {};
      const t = [...this.sql.exec('SELECT COALESCE(SUM(n),0) AS n, MAX(last) AS last FROM taps')][0] || {};
      return Response.json({ opens: v.n || 0, firstDay: v.first || null, taps: t.n || 0,
        last: [v.last, t.last].filter(Boolean).sort().pop() || null });
    }
    if (u.pathname === '/top') {
      const days = u.searchParams.get('days') === '30' ? 30 : 7;
      const since = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
      const rows = [...this.sql.exec('SELECT brand, model, SUM(n) AS n FROM views WHERE day >= ? GROUP BY brand, model ORDER BY n DESC, brand ASC, model ASC LIMIT 200', since)];
      const t = [...this.sql.exec('SELECT COALESCE(SUM(n), 0) AS n, MAX(last) AS last FROM views WHERE day >= ?', since)][0];
      return Response.json({ days, since, total: t ? t.n : 0, last: t ? t.last : null, rows });
    }
    return new Response('not found', { status: 404 });
  }
}
