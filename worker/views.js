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
      return new Response(null, { status: 204 });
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
