#!/usr/bin/env node
// The deploy command. Nothing reaches production without passing through here.
//
//   node tools/deploy.mjs "what changed"      run the gates, then push main
//   node tools/deploy.mjs --dry-run           run the gates, stop before the push
//
// Why a script and not a workflow step: the push token has no workflow scope, so the
// .github/workflows version cannot be pushed at all, and a second copy of the gate list
// would only drift from this one. This guards the only writer, which is us.
//
// Order matters. merge-interiors is the only thing that writes a model's interior field,
// so it runs first and then has to be committed: if it changed catalogue.json and that
// change is not staged, the deploy would ship the old catalogue with new photographs,
// which is the half-old page this whole thing exists to prevent. The gates run against a
// staged dist, because the deployed catalogue is what customers load, not the repo copy.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = process.cwd();
const DRY = process.argv.includes('--dry-run');
const DIST = path.join(os.tmpdir(), 'inshield-deploy-dist');
const REMOTE = 'github.com/mahmoudsherif96/inshield-catalogue.git';

function run(label, cmd, args, opts = {}) {
  process.stdout.write(`\n== ${label}\n`);
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', ...opts });
  if (r.status !== 0) {
    console.error(`\n::error::deploy stopped: ${label} failed (exit ${r.status})`);
    process.exit(r.status || 1);
  }
}

function out(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  return { status: r.status, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim() };
}

/* 1. the ledger writes the catalogue */
run('merge staged interiors', 'node', ['tools/merge-interiors.mjs']);

/* 1b. the sitemap's per-page lastmod is derived from git history, so it is regenerated
   on every deploy: a map left to age would stamp pages with dates that never move. */
run('lastmod map', 'node', ['tools/lastmod.mjs']);

/* 2. that write has to be committed, or the deploy ships a catalogue we did not see */
const catStatus = out('git', ['status', '--porcelain', '--', 'assets/data/catalogue.json']);
if (catStatus.stdout) {
  console.error('\n::error::the merge changed assets/data/catalogue.json and it is not committed:');
  console.error(catStatus.stdout);
  console.error('stage it and run the deploy again');
  process.exit(1);
}

/* 3. a staged dist for the gates that read what we would actually serve */
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
for (const p of ['assets', 'index.html', 'credits.html']) {
  fs.cpSync(path.join(ROOT, p), path.join(DIST, p), { recursive: true });
}

/* 4. the gates, in the order that catches the most common break first.
   check-files comes first: a catalogue pointing at a file nobody shipped is the
   quietest failure of the lot, because every other gate still passes. */
run('every catalogue path resolves', 'node', ['tools/check-files.mjs', DIST]);
run('slider matches its data', 'node', ['tools/check-slides.mjs']);
run('gallery matches its data', 'node', ['tools/check-gallery.mjs']);
run('the two reviews files agree', 'node', ['tools/check-reviews.mjs']);
run('every plate present', 'node', ['tools/check-plates.mjs', DIST]);
run('piece copies agree', 'node', ['tools/check-piece-copies.mjs', DIST]);
run('no pulled row serves a photo', 'node', ['tools/check-pulled.mjs', DIST]);
run('asset versions', 'node', ['tools/check-asset-versions.mjs']);

/* 5. the push itself */
/* The token lives beside the repo, mode 0600 and gitignored, because /tmp is wiped
   whenever the box restarts and a deploy should not fail at 3am for that. INSHIELD_PAT
   wins when it is set, which is how a CI or a one-off run can supply its own. */
const TOKEN_FILE = path.join(ROOT, '.deploy-token');
const token = (process.env.INSHIELD_PAT || (fs.existsSync(TOKEN_FILE) ? fs.readFileSync(TOKEN_FILE, 'utf8') : '')).replace(/\s+/g, '');
if (!token) {
  console.error(`\n::error::gates passed but there is no push token: set INSHIELD_PAT or put one in ${TOKEN_FILE} (mode 0600, gitignored)`);
  process.exit(1);
}
const branch = out('git', ['rev-parse', '--abbrev-ref', 'HEAD']).stdout;
const head = out('git', ['rev-parse', 'HEAD']).stdout;
/* origin/main in a clone that has not fetched for a while is not the live tip, and
   counting against it once told us we were 127 commits ahead when we were level. */
const remote = out('git', ['ls-remote', `https://x-access-token:${token}@${REMOTE}`, 'refs/heads/main']).stdout.split(/\s+/)[0];
const ahead = remote === head ? '0' : out('git', ['rev-list', '--count', `${remote || 'origin/main'}..HEAD`]).stdout;
console.log(`\n== gates passed: ${branch} is ${ahead} commit(s) ahead of the live main`);
if (DRY) {
  console.log('dry run: stopping before the push');
  process.exit(0);
}
if (ahead === '0') {
  console.log('nothing to push');
  process.exit(0);
}

/* ما تدفعش وفيه رن شغال. الرنّين المتزامنين على نفس الكوميت هما اللي بيخلّوا
   أصول تضيع (docs/deploy-partial-upload.md) - والتصادم بيتولد وقت الدفع،
   فالأرخص إننا نستنى بدل ما نكتشفه بعدين بالبروب. */
async function waitForIdleRuns(pat, maxWaitMs) {
  const api = 'https://api.github.com/repos/mahmoudsherif96/inshield-catalogue/actions/runs?per_page=10';
  const started = Date.now();
  for (;;) {
    let live = [];
    try {
      const r = await fetch(api, { headers: { authorization: 'Bearer ' + pat, accept: 'application/vnd.github+json', 'user-agent': 'inshield-deploy' } });
      if (!r.ok) { console.log(`  could not read run status (${r.status}); pushing anyway`); return; }
      const j = await r.json();
      live = (j.workflow_runs || []).filter((w) => w.status !== 'completed');
    } catch (e) { console.log('  could not read run status; pushing anyway'); return; }
    if (!live.length) return;
    if (Date.now() - started > maxWaitMs) {
      console.log(`  still ${live.length} run(s) in flight after ${Math.round(maxWaitMs / 1000)}s; pushing anyway, the served probe decides`);
      return;
    }
    console.log('  waiting for ' + live.map((w) => w.head_sha.slice(0, 7) + ' ' + w.status).join(', '));
    await new Promise((res) => setTimeout(res, 10000));
  }
}
await waitForIdleRuns(token, 5 * 60 * 1000);
run('push', 'git', ['push', `https://x-access-token:${token}@${REMOTE}`, `${branch}:main`]);
console.log('\ndeploy pushed. watch the run: gh run list, or the Actions tab');
