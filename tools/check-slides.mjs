#!/usr/bin/env node
// السلايدر: slides.json هو المصدر، والقسم في index.html لازم يكون نسخته بالظبط.
// لو حد عدّل واحدة من غير التانية، الديبلوي بيفشل هنا بدل ما الصفحة تبان نصها قديم.
import fs from 'node:fs';
import { validateSlides, renderSlider } from '../worker/slides.js';

const data = JSON.parse(fs.readFileSync('assets/data/slides.json', 'utf8'));
const v = validateSlides(data.slides);
if (!v.ok) {
  console.error('slides.json is not valid: ' + v.error);
  process.exit(1);
}
const want = renderSlider(v.slides);
const html = fs.readFileSync('index.html', 'utf8');
const start = html.indexOf('    <section class="hslider is-two"');
if (start === -1) {
  console.error('index.html has no slider section');
  process.exit(1);
}
const endMark = '    </section>\n';
const end = html.indexOf(endMark, start);
if (end === -1) {
  console.error('the slider section in index.html is not closed the way the renderer writes it');
  process.exit(1);
}
const got = html.slice(start, end + endMark.length);
if (got !== want) {
  console.error('index.html and slides.json disagree about the slider.');
  console.error('run: node tools/build-slides.mjs   (the panel does this itself on publish)');
  const a = got.split('\n'), b = want.split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      console.error('first difference at line ' + (i + 1) + ':');
      console.error('  index.html: ' + (a[i] === undefined ? '(nothing)' : a[i]));
      console.error('  slides.json: ' + (b[i] === undefined ? '(nothing)' : b[i]));
      break;
    }
  }
  process.exit(1);
}
console.log('slider-ok: ' + v.slides.length + ' slides, index.html matches slides.json');
