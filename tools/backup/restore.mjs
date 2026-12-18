#!/usr/bin/env node
/* رجوع من النسخة الاحتياطية إلى KV.
 *
 * الاستخدام:
 *   CF_TOKEN=... CF_ACCOUNT_ID=... CF_KV_NAMESPACE=... node tools/backup/restore.mjs [--dir backups] [--only published:v1] [--dry]
 *
 * النسخة اللي ما اتجربتش ما هيش نسخة. السكربت ده هو اللي بيخليها نسخة،
 * وبيشتغل على مفتاح واحد أو على القايمة كلها، وبيطبع اللي هيعمله قبل ما يعمله
 * مع --dry.
 *
 * الصور بترجع من backups/img/ إلى المفاتيح img:<name>.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const get = (flag, dflt) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const dir = get('--dir', 'backups');
const only = get('--only', '');
const dry = args.includes('--dry');

const ACCT = process.env.CF_ACCOUNT_ID;
const NS = process.env.CF_KV_NAMESPACE;
const TOKEN = process.env.CF_TOKEN;
if (!ACCT || !NS || !TOKEN) {
  console.error('لازم CF_ACCOUNT_ID و CF_KV_NAMESPACE و CF_TOKEN');
  process.exit(2);
}

const base = `https://api.cloudflare.com/client/v4/accounts/${ACCT}/storage/kv/namespaces/${NS}/values`;

async function put(key, body, type) {
  if (dry) {
    console.log(`[dry] ${key} ← ${body.length} bytes (${type})`);
    return;
  }
  const res = await fetch(`${base}/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': type },
    body
  });
  if (!res.ok) throw new Error(`${key}: HTTP ${res.status} ${await res.text()}`);
  console.log(`restored ${key}`);
}

const allow = JSON.parse(fs.readFileSync(path.join('tools', 'backup', 'allowlist.json'), 'utf8'));
const keys = (allow.keys || []).filter((k) => !only || k === only);

for (const key of keys) {
  const safe = key.replace(/[/:]/g, '_');
  const file = path.join(dir, `${safe}.json`);
  if (!fs.existsSync(file)) { console.log(`skip ${key} (no file)`); continue; }
  const raw = fs.readFileSync(file);
  JSON.parse(raw.toString('utf8'));   /* ملف مقطوع ما يترجعش */
  await put(key, raw, 'application/json');
}

const imgDir = path.join(dir, 'img');
if (fs.existsSync(imgDir)) {
  for (const name of fs.readdirSync(imgDir)) {
    await put('img:' + name, fs.readFileSync(path.join(imgDir, name)), 'application/octet-stream');
  }
}

console.log(dry ? 'dry run only' : 'done');
