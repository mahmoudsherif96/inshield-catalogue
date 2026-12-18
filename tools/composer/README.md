# Plate composer (InShield catalogue)

TWO RULES BEFORE YOU START:
1. No plate is ever built in a shared directory. Every build gets its own working
   directory, written inside it, deleted after. A cache shared between plates made the
   same sheet produce different plates depending on what ran before it (2026-12-18).
2. No build is trusted without its provenance stamp. Every result line carries
   `prov <hash>/<hermetic>`: the hash of sheetpath.py + recolour.py that produced it.
   A plate from a stale run used to be indistinguishable from a fresh one.

## What this is
sheetpath.py builds a catalogue plate from one supplier reference sheet:
his drawing, his badges, our colours, our legend from the live catalogue.

## Run
  python3 sheetpath.py <sheet.png> [more sheets...] \
      --outdir <dir> --jobs 4 --catalogue cat-live.json

- the handle is the sheet's filename without .png; it must exist in the catalogue
  or the plate is REFUSED (the legend is never invented).
- LIGHT_BADGES=1 is needed for the light-badge rows.
- env: WM_MAX (25000) watermark gate, WM_DB (0) dark deadband, WM_DBW (0) white
  floor, WM_TOL (4) stamp band tolerance, INK_FLOOR (1.0), NOSCALE.
- geely-ex2-2024-2027 must be built with WM_DB=14 (white-on-light stamp); every
  other plate on this set builds with the defaults.

## Gates it refuses on
- WATERMARK <handle> <px>   surviving watermark above WM_MAX
- INK-LOST <handle> <pct>   his ink dropped past INK_FLOOR
- TITLE-DROPPED             the title was eaten after it was drawn
- FITFAIL                   no legend layout fits, loudly, instead of wrapping
- LEGOVERLAP                two legend text boxes intersect

## Files
- sheetpath.py   the composer
- wmsub.py       stamp subtraction: inside the recovered mask, inside the stamp's
                 own delta band, add back what the overlay took
- wmfix.py       plate-against-plate fixture: same sheet built with the removal
                 off and on, compared at the same size and ground
- inkd.py        older source-vs-plate ink measure; kept as a warning, it was
                 wrong twice (size mismatch, then ground mismatch)
- STAMP-MASK.npy the SPHINX365 PROTECTION mask, recovered by intersecting the
                 dark masks of 24 sheets - identical stamp, differing art
- fixtures/      NEGATIVE = the build that deleted the drawing (a gate must
                 scream on it); POSITIVE = a clean plate (a gate must stay quiet)

## Rules that are not negotiable
- no tracing, no re-stroking, no redrawing his art; additions only
- every plate passes the band check; the legend gate runs per row
- a build that is not byte-reproducible is not verifiable: per-plate state is
  cleared at the start of every build (_reset_state) for exactly this reason

## Hermetic build - do not undo this
Every plate builds in its own temporary working directory (build_or_scale creates one
with tempfile.mkdtemp and deletes it in a finally block). The scale-down path writes a
scaled sheet, a masks .npz and a shapes .json next to it; when those lived in one shared
directory, a later build of the same handle read them back instead of computing its own,
and the same sheet produced different plates depending on what had run before it. On
2026-12-18 that made arcfox-kaola build with our legend from a stale cache and keep his
legend from a clean start - the composer could not actually produce the plate it shipped.

The rule, which outlives this bug: nothing a build needs may be read from a path another
build wrote. If a future feature needs a cache, key it inside the per-plate directory.

## Files needed to run
sheetpath.py, recolour.py (imported as R), STAMP-MASK.npy, fonts/ (the ten plex-ar/plex-la
weights; --fonts defaults to /tmp/fonts, so pass --fonts ./fonts), and the catalogue JSON.
Verified 2026-12-18 by running a clean copy of exactly these files and reproducing
arcfox-kaola byte-identical to the shipped plate (md5 9ab994b1...).

## The 400px cards are NOT the served artifact
The site serves cards at 558x370 made by tools/make-plate-cards.py, cropped on each plate's
own ink. The <handle>-plate-400.png this composer writes is for local checking only; nothing
serves it. Do not fork the crop rule.
