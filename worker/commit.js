/* One atomic commit for every file the panel touches, against the live head.
   files: [{path, content}] where content is a string (text) or Uint8Array,
   or {path, content: null} to delete.

   الكوميت ده مرآة للديبلوي: الموقع بيتغير من التخزين (KV) قبله. عشان كده لو
   الفرع اتحرك وهو بيكتب (حد تاني عمل ديبلوي أو نشر في نفس اللحظة) بنعيد
   المحاولة: بنقرا الهيد الجديد، ونبني نفس الملفات فوقه. من غير كده كان النشر
   بيرجع «تم» والريبو يفضل مش متزامن. */

export function ghHeaders(env) {
  return {
    authorization: 'Bearer ' + env.GITHUB_TOKEN,
    accept: 'application/vnd.github+json',
    'user-agent': 'inshield-admin-panel',
    'content-type': 'application/json'
  };
}

function b64(bytes) {
  const b = new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

/* حارس الملف اللي بيتاكل: النشر المفروض يلمس صف واحد أو مدخل واحد. كوميت
   بيشيل معظم ملف كبير مش تعديل، ده تلف - حصل فعلًا في 2026-12-18 (085ba80:
   catalogue.json نزل من ٦٦٦ سطر لـ١٠). بنقيس قبل ما نكتب أي blob، وبنرفض
   الكوميت كله، والتخزين بيفضل مكتوب فالتغيير شغّال على الموقع ومش محفوظ، وده
   اللي اللوحة بتقوله له. الملفات اللي بقت أصغر بكتير بطبيعتها (حذف مقصود)
   بتعدي بـ force: true. */
/* الحارس بيقيس الفقد النسبي في ملف كبير: ٦٦٦ سطر بقوا ١٠ في 085ba80. عشان ما
   نرفضش تعديل مشروع (مثلاً بنشيل ٣ صور من ٦ في جاليري)، الشرط اتنين مع بعض:
   الملف الأصلي ١٢٠ سطر أو أكتر، والجديد أقل من ٤٠٪ منه. */
const SHRINK_MIN_LINES = 120;
const SHRINK_KEEP = 0.4;

async function headText(env, repo, path, ref) {
  const r = await fetch('https://api.github.com/repos/' + repo + '/contents/' + path + '?ref=' + ref, { headers: ghHeaders(env) });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  if (!j || typeof j.content !== 'string') return null;
  try {
    const bin = atob(j.content.replace(/\n/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch (e) { return null; }
}

async function commitOnce(env, repo, branch, message, files) {
  const get = async (p) => {
    const r = await fetch('https://api.github.com' + p, { headers: ghHeaders(env) });
    if (!r.ok) throw new Error('github ' + p + ' ' + r.status);
    return r.json();
  };
  const post = async (p, body, method) => {
    const r = await fetch('https://api.github.com' + p, { method: method || 'POST', headers: ghHeaders(env), body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('github ' + p + ' ' + r.status + ' ' + (j.message || ''));
    return j;
  };
  const ref = await get('/repos/' + repo + '/git/ref/heads/' + branch);
  const headSha = ref.object.sha;
  const head = await get('/repos/' + repo + '/git/commits/' + headSha);
  for (const f of files) {
    if (f.content === null || typeof f.content !== 'string' || f.force) continue;
    const cur = await headText(env, repo, f.path, headSha);
    if (cur === null) continue;
    const oldLines = cur.split('\n').length;
    const newLines = f.content.split('\n').length;
    if (oldLines >= SHRINK_MIN_LINES && newLines < Math.round(oldLines * SHRINK_KEEP)) {
      throw new Error('guard-shrink ' + f.path + ' ' + oldLines + '->' + newLines);
    }
  }
  const tree = [];
  for (const f of files) {
    if (f.content === null) { tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null }); continue; }
    const bytes = typeof f.content === 'string' ? new TextEncoder().encode(f.content) : f.content;
    const blob = await post('/repos/' + repo + '/git/blobs', { content: b64(bytes), encoding: 'base64' });
    tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const newTree = await post('/repos/' + repo + '/git/trees', { base_tree: head.tree.sha, tree });
  const commit = await post('/repos/' + repo + '/git/commits', { message, tree: newTree.sha, parents: [headSha] });
  const upd = await fetch('https://api.github.com/repos/' + repo + '/git/refs/heads/' + branch, {
    method: 'PATCH', headers: ghHeaders(env), body: JSON.stringify({ sha: commit.sha, force: false })
  });
  if (!upd.ok) {
    const j = await upd.json().catch(() => ({}));
    throw new Error('github ref update ' + upd.status + ' ' + (j.message || ''));
  }
  return { sha: commit.sha, url: 'https://github.com/' + repo + '/commit/' + commit.sha };
}

export async function commitFiles(env, message, files, opts) {
  /* opts.repo بيسمح بالكتابة في ريبو تاني (خاص مثلًا) بنفس التوكن، زي سجل
     الضمان اللي مش مكانه الريبو العام. */
  const repo = (opts && opts.repo) || env.GITHUB_REPO || 'mahmoudsherif96/inshield-catalogue';
  const branch = (opts && opts.branch) || 'main';
  const attempts = (opts && opts.attempts) || 3;
  const wait = [400, 900];
  let last = null;
  for (let a = 0; a < attempts; a++) {
    try {
      return await commitOnce(env, repo, branch, message, files);
    } catch (e) {
      last = e;
      const m = String((e && e.message) || e);
      /* الفرع اتحرك: 409 أو 422 على تحديث المرجع. التوكن (401/403) مش بيترجع
         بالمحاولة، لأن المحاولة التانية مش هتغير حاجة وهتخفي السبب الحقيقي. */
      const race = /^github ref update (409|422)\b/.test(m);
      if (!race || a === attempts - 1) throw e;
      await new Promise((r) => setTimeout(r, wait[a] || 900));
    }
  }
  throw last;
}
