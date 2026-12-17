#!/usr/bin/env node
// بيكتب قسم السلايدر في index.html من slides.json. اللوحة بتعمل نفس الحاجة في
// الكوميت، والسكريبت ده للاستخدام اليدوي وللتحقق.
import fs from 'node:fs';
import { validateSlides, replaceSlider } from '../worker/slides.js';

const data = JSON.parse(fs.readFileSync('assets/data/slides.json', 'utf8'));
const v = validateSlides(data.slides);
if (!v.ok) { console.error('slides.json is not valid: ' + v.error); process.exit(1); }
const html = fs.readFileSync('index.html', 'utf8');
const out = replaceSlider(html, v.slides);
if (out === null) { console.error('index.html has no slider section'); process.exit(1); }
if (out === html) { console.log('slider already up to date'); process.exit(0); }
fs.writeFileSync('index.html', out);
console.log('index.html slider rebuilt from slides.json (' + v.slides.length + ' slides)');
