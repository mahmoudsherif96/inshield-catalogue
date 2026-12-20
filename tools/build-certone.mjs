#!/usr/bin/env node
/* بيبني حزمة الشهادة اللي الوركر بيحمّلها. المصدر واحد (worker/certone.js)،
   والحزمة بتتولد منه - مفيش نسختين من كود الرسم. */
import * as esbuild from 'esbuild';

const stubFs = {
  name: 'stub-fs',
  setup(b) {
    b.onResolve({ filter: /^(node:)?fs$/ }, () => ({ path: 'fs', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export default {};', loader: 'js' }));
  }
};

await esbuild.build({
  entryPoints: ['worker/certone.js'],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  mainFields: ['module', 'main'],
  conditions: ['import', 'default'],
  plugins: [stubFs],
  outfile: 'worker/vendor/certone-bundle.js',
  legalComments: 'inline'
});
console.log('built worker/vendor/certone-bundle.js');
