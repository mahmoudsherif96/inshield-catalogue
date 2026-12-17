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

## mg-whales-2022: placed then pulled, 17 Dec 2026

A Roewe Whale cabin frame (bitauto global, `/global/roewe/whale/`, which is where bitauto sends `/global/mg/whale/`) was placed on this row during the photo-less pass and pulled again twenty minutes later. The steering wheel in the frame carries the 荣威 (Roewe) badge, and that is a different marque's badge visible on the card, which is the same defect that pulled haval-f7 for a Rising Auto R on its wheel. Same body, same parent group, does not matter: the badge on the card is not the badge on the row.

Row is back to its drawing. If an MG-badged Whale cabin is found, place it and mark this note superseded.

## soueast-s05-2024-2027: placed then pulled, 17 Dec 2026

A cabin frame was placed on this row during the photo-less pass and pulled the same hour: the centre console carries the wordmark DEEPAL and the steering wheel carries Deepal's triangle badge. It is a Deepal S05 cabin, not a Soueast. The page it came from resolves to Soueast and the album is titled for the S05, which is how it got past the first check - the identity confusion between the Deepal S05 and the Soueast S05 was already recorded in gaps.md during the sweep, and this is the photograph that came out of it.

Row is back to its drawing. Any future frame for this row has to show a Soueast badge or wordmark in the frame itself, not just come from a page with Soueast in the URL.

## A class, not five one-offs: Chinese sister products sold under a different badge in Egypt

Five rows are in this class: rising-f7-2023, roewe-d7-2023, rising-r7-2022, baojun-yunhai-2024, baojun-xiangjing-2025. Each of those cars exists in China under its own badge and reaches Egypt as a different marque, so a Chinese gallery photographs the right cabin wearing the wrong badge. The frame matches the row in every other way, which is exactly why it gets through: head-on, correct generation, no watermark, no dealer paper, no people.

The badge is the whole defect. When a frame comes down off one of these rows the reason says badge, not "wrong car", because the car is right and the badge is not. An Egyptian-market frame for any of these rows is welcome: the row is fine, the source was the wrong market.

Two came down on 17 Dec under the owner's rule: baojun-yunhai-2024 (Baojun diamond, row sold as MG) and rising-r7-2022 (Roewe R, row sold as MG). The other three were already gaps. This is the second night running that a sister-marque frame looked acceptable on every check except the badge.

Two nearby cases that do NOT generalise from this one, so a later lane does not turn either into a rule:

- forthing-m4 stays: its wheel says FORTHING, which is the marque on the row.
- mg-er6-2021 stays by the owner's explicit ruling of 17 Dec even though its wheel carries a Rising badge. That is his call on that row, not a licence to keep a sister badge elsewhere.

## Replacing a photograph: the thumbnail is part of the change

When a row's interior is replaced or refilled, its 400px card thumbnail in
`assets/img/interiors/s/` is rebuilt in the same commit, always. Not when the
timestamp happens to look newer.

`tools/make-card-thumbs.mjs` keeps a thumbnail whose mtime is not older than its
source. In a fresh checkout every file carries the checkout time, so a thumbnail
left on disk from before a pull compares as current and the deploy keeps it. The
result passes every gate we have: the pointer is right, the jpg is right, the
deploy is green, and the card shows the car we took down. That happened on 17 Dec
to porsche-macan-protection-kit-2019-2021, where the frame was pulled, the row
refilled with the Macan cabin, and the thumbnail of the pulled frame was still
there.

So: rebuild the thumbnail in the same commit as the file and the pointer, then
fetch the served `/assets/img/interiors/s/<name>.webp` and look at it before
calling the row done. The served card is the only place this failure is visible.
