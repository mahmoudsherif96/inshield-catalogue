/* Card derivatives: every cabin photo assets/img/interiors/NAME.(jpg|jpeg|png|webp)
   gets a 400px-wide assets/img/interiors/s/NAME.webp in the deployed site when
   the repo does not already carry one. Run against the staged dist folder.
   Never fails the deploy: a photo that cannot be read is skipped and reported. */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = process.argv[2] || 'dist';
const dir = path.join(root, 'assets', 'img', 'interiors');
const out = path.join(dir, 's');
fs.mkdirSync(out, { recursive: true });
let made = 0, kept = 0, failed = 0;
for (const f of fs.readdirSync(dir)) {
  const m = /^(.+)\.(jpe?g|png|webp)$/i.exec(f);
  if (!m || !fs.statSync(path.join(dir, f)).isFile()) continue;
  const target = path.join(out, m[1] + '.webp');
  if (fs.existsSync(target)) { kept++; continue; }
  try {
    await sharp(path.join(dir, f)).resize({ width: 400, withoutEnlargement: true }).webp({ quality: 72 }).toFile(target);
    made++;
  } catch (e) { failed++; console.log('skip', f, String(e.message || e)); }
}
console.log(`card thumbs: made ${made}, already there ${kept}, skipped ${failed}`);
