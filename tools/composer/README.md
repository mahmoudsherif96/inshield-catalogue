# Plate composer (InShield catalogue)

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
