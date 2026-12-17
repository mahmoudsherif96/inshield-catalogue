# Pulling a photograph

A pull is one action, not two: the `pulled` record and the deletion of the image
file happen together, in the same commit. "Pulled" must never mean "I said I
pulled it".

Recipe, for every row that leaves the catalogue:

1. Move the row's full ledger entry out of `entries` and into that group file's
   `pulled` array, unchanged, so the provenance survives the pull.
2. Add `pulled_reason` in plain words: what is wrong in the frame, and where in
   the frame it is. A reason that only says "bad photo" is not a reason.
3. Search every `group-*.json` for a second entry with the same id and remove it,
   or the next merge re-wires the row.
4. Delete the image file from `assets/img/interiors/`.
5. Run `node tools/check-pulled.mjs`. A row whose file is gone but whose entry
   survived is the failure this step exists to catch.

Rows with no ledger entry still get a `pulled` record with `model`, `file` and
`pulled_reason`, because a row can have a photograph without ever having had
provenance recorded.

If a pull is later replaced by a new photograph, say so in the record with
`superseded_by`, and give the replacement a new version in its `serve_as`
(`?v=N`), so that a cached copy cannot outlive the file it replaced. A
replacement written at the same path as the pulled file cannot be told apart
from it afterwards.
