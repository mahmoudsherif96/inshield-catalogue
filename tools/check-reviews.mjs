#!/usr/bin/env node
// ملفين، حقيقة واحدة. لو اختلفوا، الديبلوي بيفشل وبيقول أنهي حقل في أنهي ملفين.
import fs from 'node:fs';
import { compareFiles } from '../worker/reviews.js';

const a = JSON.parse(fs.readFileSync('assets/data/reviews.json', 'utf8'));
const b = JSON.parse(fs.readFileSync('assets/data/google-reviews.json', 'utf8'));
const r = compareFiles(a, b);
if (!r.ok) {
  for (const m of r.mismatches) {
    console.error('::error::assets/data/reviews.json and assets/data/google-reviews.json disagree on "' + m.field + '": ' + JSON.stringify(m.reviews) + ' vs ' + JSON.stringify(m.google));
  }
  process.exit(1);
}
console.log('reviews-ok: both files agree on rating, count, listing and readAt');
