# Partial asset uploads on deploy

Written 17 Dec 2026, after four deploys in one day landed with files missing while the
workflow reported success. This is what is known, not a diagnosis. Anyone picking this up
should start from the probes below rather than from the three stories.

## What happens

A push triggers `deploy-worker.yml`. The run goes green. Some of the asset files the commit
carried are not in the deployment: their URLs 404, or they serve the previous bytes. Pushing
the same tree again, with no content change, fixes it. So the asset list is correct and the
first attempt lost entries silently.

## The instances

| commit | what it carried | what was missing afterwards | size of the missing file(s) |
| --- | --- | --- | --- |
| c3cf615 (Mulsanne cabin) | 2 json + 1 jpg + 1 thumb webp | the jpg **and** the thumb: both 404'd. The run log said "Uploaded 1 of 4 assets" | jpg 177155, webp 9804 |
| 1f83fdd (four rows re-filed) | 2 json + 4 jpg renames + 3 thumb renames | `baojun-yep-2023.jpg` and `baojun-yep-plus-2024.jpg`: both 404'd, their thumbs served | 112632 and 114458 |
| 9b050b7 (Vito cabin) | 1 catalogue + 1 jpg + 1 thumb | the thumb 404'd and the served catalogue still showed the row's pointer null at 627 of 630 while the jpg itself landed. Log: "Uploaded 1 of 4 assets" | 137309 (jpg landed), thumb ~9k |
| 9983546 (four plates retitled) | 1 manifest + 4 plates | `mg-d5x-2024-...-pre-cut-film.webp` still served the old plate (b42ac292, 91420 bytes) instead of 60a420c2 at 78704 | 78704 |

## What they have in common

- Every run reported success. Nothing in the run status, the log tail, or the exit code
  distinguishes a complete deploy from an incomplete one.
- Every missing file was a binary under `assets/`. JSON always landed: `catalogue.json`,
  `group-*.json` and `pages-manifest.json` were correct in all three cases.
- A redeploy of the identical tree fixed it each time.
- Two workflow runs were created for the same SHA a second apart in all three cases. That
  also happened on deploys that landed complete (267c6de, 945a14b, b04e36e), so duplicate
  runs are a candidate contributor, not sufficient on their own.

## What does NOT hold

- Not "always the last file". In c3cf615 the two missing files were the last two in sorted
  order; in 1f83fdd and 9983546 the missing files were the alphabetically first image
  entries.
- Not "always the largest". 177155 and 78704 were the largest in their pushes, but in
  1f83fdd the two missing jpgs were the two smallest of the four (112632 and 114458, against
  140586 and 123741 that landed).
- Not a size threshold: 114458 landed elsewhere and 78704 went missing.

## Working hypothesis, unproven

`wrangler deploy` uploads assets by diffing the tree against the *currently deployed*
version. If two runs for one SHA race, each computes its diff against the same old
deployment; the later one to finish becomes the deployment of record, and any file that only
the other run uploaded may be absent from it. That would explain why a plain redeploy fixes
it - the second attempt diffs against a baseline that is already missing the file, so it
uploads it.

If that is right, the fix is to serialise deploys: a `concurrency` group on the workflow with
`cancel-in-progress: false`, so a second run for the same commit waits rather than racing.
That is a workflow file, which the push token cannot carry (no workflow scope), so it needs
someone who can push `.github/workflows/`.

## What to do until then

`tools/deploy.mjs` now waits before it pushes: if any workflow run is still in flight it polls every 10s, up to five minutes,
and only then pushes. The race is created at push time, so not pushing into an unfinished run removes the overlap at its
source. If the wait times out it pushes anyway and says so - the served probe is still the last word.


Probe served bytes after every deploy, with a cache-buster, and compare md5 against the file
as committed. Do not treat a green run as proof. The one-file pushes have not failed yet;
every failure so far carried four or more assets, so a multi-asset push is the case that
needs the probe.
