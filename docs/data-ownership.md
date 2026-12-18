# Who owns which field

Two sources of truth is the bug. This is the split I would put in place, and the
one check that keeps it honest.

## The store owns what the panel can edit

- the featured strip: keys, order, title
- the electric list
- a row's pieces
- a row's interior photo
- gallery, reviews, home sections, theme, slides
- rows the panel added that the repo has never seen

Rule: for these fields the store is the only writer. The repo does not carry a
competing value. Where the repo still holds one it is a *seed*, used only until
the store has a value for that field, and it is never edited by hand again.

## The repo owns everything else

- the row set and row identity: brand, id, handle, name, years, trims
- the plates, the cards, the brand marks, the code
- the shipped copy and its translations

These change through a commit, with the gates, and a deploy puts them live.

## What stops them disagreeing

1. **One door for each field.** A data change to a store-owned field goes
   through a publish, never a commit. Today the only publish door is the panel,
   in a browser, with his session. Add an operator publish tool - same
   validation, same routes, owner token - so an ops fix does not need his
   laptop. Without it, people edit the file because it is the only door they
   have, and the change silently loses.
2. **A gate that fails on a repo edit to a store-owned field.** The pull tool
   already copies the store into the file. Keep that snapshot, and have the
   deploy gates compare: if `electric`, `pieces` or `photos` in the working tree
   differ from the last pulled snapshot, the deploy stops and says which field
   and which row. That turns tonight's silent overwrite into a red gate.
3. **A publish is a publish.** Nothing writes a store-owned field except a
   publish that passed its own validation, and every publish records who and
   when. `pull-published` reads; it never writes the store.
4. **Deletes are explicit.** `null` means removed, absent means never set. The
   merge must distinguish them; today `photos[id] = null` deletes the row's
   interior even when the file has a value, which is correct under this rule and
   must stay that way.

## What this costs

- Two pull-then-commit steps for a row whose identity and pieces both change:
  the identity through a commit, the pieces through a publish.
- The file stops being a full picture of the site. The served JSON already is
  not; the merge is. That is the price of one writer per field.

## The alternative, and why not

Make the repo the only source and have the panel commit instead of storing. It
fails on the thing that has bitten this site all night: the repo token is dead,
so every panel edit would wait on a working credential, and a dead token would
take the panel down with it.

## Known defect: the pieces editor writes the wrong field (panel, not data)

The panel's «قطع الكيت» editor writes a row's `pieces`, but the kit page renders
`kitRows[].pieces` - the legend drawn on the plate. On a row with one kit row the
page shows the kit-row legend and ignores what the editor wrote, so an edit made
there looks saved, publishes, and never reaches the customer. Two BMW rows were
found crossed this way: one had the editor's value and the legend disagreeing in
each direction.

Until the panel writes `kitRows[].pieces` (or writes both and keeps them equal),
the editor is decorative for any row that has a kit row. Whoever picks this up:
write the pieces to the kit row, and make the deploy gate fail when a row's
`pieces` and its single `kitRows[0].pieces` disagree on the same canonical part.

## The published overlay: KV beats the repo, including by deleting a field

The served `/assets/data/catalogue.json` is not the file in the repo. The worker
merges a KV document (`published:v1`) over the repo catalogue at request time
(`applyPublished` in `worker/index.js`), and that document carries three maps:
`pieces` (per-row piece lists edited in the panel), `photos` (per-row cabin
photo) and `featured` (keys and the electric list).

The `photos` map has a destructive case: a **null** value means "the photo was
removed in the panel", and the merge then does `delete m.interior`. So a row
whose photo was cleared in the panel loses its interior on every request, no
matter what the repo holds or what the deploy published. The repo copy, the
deploy log and the staged ledger will all say the photo is wired while the
served row has no `interior` field at all.

Wiring a photo onto such a row therefore needs the panel, not a commit: upload
the image through the admin photo control and publish, which writes
`photos[<row>] = <path>` and the image bytes into KV together. Until then the
file sits served and unused.

Hit on 2026-12-17 with `citroen-c3-2027`, the only row carrying a null at that
time: the C3L frame had been pulled in the panel, the replacement press frame
was wired in the repo, and the served row still had no photo.

## A panel publish is KV-only while its GitHub credential is dead

**Resolved 2026-12-18, 19:50.** The 401 below is stale: the panel's commit path
worked twice today (085ba80 at 17:44 and 9a021d6 at 19:11, both authored
`mahmoudsherif96` with the panel's «InShield admin: …» message), and every
document the panel owns was checked served-against-repo with no content drift.
The mirror is live. Keep the rule below only for the day the credential dies
again, and read the drift check, not the commit log, before believing it.

The panel is built to do two things on «انشر على الموقع»: write the KV document
the site renders from, and commit the same change to the repo so the next deploy
keeps it. On 2026-12-17 the commit half failed and the publish half succeeded.
The panel reported it on screen, verbatim:

    سبب فشل الكوميت: github /repos/mahmoudsherif96/inshield-catalogue/git/ref/heads/main 401

**A 401 from `github ... /git/ref/heads/main` is the signal.** The panel still
says the change is live, and it is live, because KV was written. What is missing
is the repo. So after that publish the site is correct, `git log` is empty of the
change, and the next deploy from any lane silently reverts it.

Rule if the credential dies again (not now): **every panel publish is
mirrored into the repo by hand in the same session.** For the slider that means
`enH`/`arH` in `assets/data/slides.json` and the matching `data-ar`/`data-en`
attributes in `index.html` (they must agree; `tools/check-slides.mjs` fails the
deploy if they do not). For cabin photos it means the `photos` map path above.
Verify by fetching the served file with a cache-buster, not by reading the
panel's confirmation.

Hit on 2026-12-17 publishing the two English slide headlines: the served home
page carried the new strings immediately, the panel's commit returned 401, and
the repo was mirrored and pushed as `0df0186` minutes later.

## SEO decisions taken on 2026-12-17 (and what is deliberately not done)

Measured state, so nobody re-derives it: 9 fetched routes (/, /brands, /models,
/work, /material, /electric, /search, /brands/<brand>, /brands/<brand>/<model>)
each carry a real `<title>`, a meta description and a self-referencing
canonical; `sitemap.xml` holds 782 URLs; `robots.txt` allows everything except
`/admin` and `/api`.

**Decision: no English URLs and no hreflang.** There is no `/en/` route (it
returns the 404 page) and every English string on the site lives behind the
client-side language toggle, so no English copy is indexable. That is
deliberate. The shop sells to Egyptian customers who search in Arabic, and
invented duplicate-content routes put the pages that already earn at risk. The
toggle stays a client-side preference. Do not add `/en/` routes or `hreflang`
without the owner asking for them.

**Accepted gap: the kit itself is not in the static HTML.** On
`/brands/bmw/3-series-2019-2022` the served document has 0 kit grid cells, 0
badge elements and 0 references to the plate image; the piece list, the badges
and the drawing all appear only after JS runs. What a non-JS crawler gets is the
title, the description, the breadcrumb JSON-LD and the intro. Accepted for now
because Google renders JS and the routes above already carry their metadata;
revisit only if a route is reported as not indexed.

## Card thumbs are derived from the repo, so a KV-only photo has none

`tools/make-card-thumbs.mjs` walks `dist/assets/img/interiors/*` and writes a
400px `s/<name>.webp` beside each photo. A photo published through the panel
lives in KV and never lands in that folder, so it gets no card derivative and
the card requests a thumb that 404s.

Measured on 2026-12-17 over all 661 rows carrying a cabin photo: 660 card
thumbs serve 200 and exactly one 404'd - `assets/img/interiors/s/
admin-mxs2jz1o-7msa6.webp`, the Citroen C3 photo published from the panel that
evening. Fixed by mirroring the file into the repo at the path it is served from
and deriving the thumb the same way the build does (commit `6ba8319`), not by
adding a serve-time thumbnail path. Every panel-published photo needs the same
mirror for this reason.
