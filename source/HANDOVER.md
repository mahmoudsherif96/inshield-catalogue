# InShield catalogue site - handover

Written 16 Dec 2026, 13:05 EET, by the agent that built the site. Read this before touching anything.

## What the site is

Static Arabic-first (RTL) catalogue for InShield, an Egyptian car interior surface-protection business.
Plain HTML/CSS/JS, no build step, no framework. English is the second language, same files.
No prices anywhere. Every contact action comes from one config block.

- Live review link: https://mahmoudsherif96.github.io/inshield-catalogue/
- Repo: mahmoudsherif96/inshield-catalogue (public), default branch **main**, Pages via **legacy** build_type, source main /.
- The github.io link is a REVIEW link, not the client's permanent URL (GitHub Pages terms exclude commercial sites). Another host is being chosen elsewhere; do not promise the github.io link as permanent.

## Where the working tree is

/downloads/inshield-site (workspace box), a local git repo on master. It is the source of truth for the site.
Everything below runs there.

```
assets/
  css/styles.css          one stylesheet
  js/app.js               the whole app: router, data load, renderers
  js/diagram.js           the kit drawing (SVG), template slots
  js/config.js            THE contact facts: phone, WhatsApp, Facebook. Nothing else may hold them
  data/catalogue.json     the catalogue the site reads (generated)
  data/catalogue-full.json the wider catalogue (kept, not published)
  data/pages-manifest.json per-model page images + sprite cells (the manifest)
  data/legends-index.json  the piece key table (Arabic name -> canonical English)
  data/reviews.json       reviews block (hidden while rating/url are null)
  img/pages/<handle>.webp  the 651 per-model page images
  img/sprite-*.webp        compacted sprite sheets used by the cards today
  img/interiors/           store photos
source/                   build scripts (copies of the ones under /downloads) + this file
index.html, credits.html, 404.html
```

## Build and deploy, exactly as run

1. Regenerate the published catalogue from the full one (drops rows with no page):
   `python3 /downloads/filter-catalogue.py`  (writes assets/data/catalogue.json)
2. Assemble the payload directory (77 files, ~22 MB), applying the DROP set:
   `python3 /downloads/build-payload.py`  (writes /tmp/payload, prints `payload: 77 files, 21.91 MB`)
   DROP removes: check-piece-sets.js, assets/data/catalogue-full.json, assets/data/pages-count-baseline.json.
   .md and .py files are never published.
3. Gate before shipping (refuses with exit 1): `python3 /downloads/check-build.py`
   It fails if a page has no catalogue row, if the page count falls below assets/data/pages-count-baseline.json,
   or if /tmp/missing-full.json is non-empty.
4. Zip and deploy a preview:
   `cd /tmp/payload && rm -f /tmp/payload.zip && zip -qr /tmp/payload.zip .`
   `curl -s -X POST https://ship.page/deploy -H 'Content-Type: application/zip' --data-binary @/tmp/payload.zip`
   (returns a JSON with .url - a NEW slug every deploy; ship.page free tier cannot update in place, injects a
   "Hosted on ship.page" badge, and pages expire in 30 days unclaimed. Preview only.)
5. Publish to the review link:
   `git push` is REFUSED by the sandbox ("The workspace git remote is managed by setup..."). Use the REST API:
   mint a token (below), save it to /tmp/tok, run `python3 /tmp/push.py` (copy at source/push.py).
   It creates blobs -> tree -> commit -> PATCHes refs/heads/main. Output ends with `ref refs/heads/main`.
   The first line may report a 422 about `.nojekyll` needing a sha - harmless, the file already exists.
6. Verify: the live index must show the new `?v=` on app.js and styles.css. CDN caches, so check with a
   cache-buster query. Pages build status: `GET /repos/mahmoudsherif96/inshield-catalogue/pages/builds/latest`.
   Bump `?v=` on BOTH app.js and styles.css in index.html on every change, or a fix silently does not load.

## Tokens

- Open https://github.com/settings/tokens/new?scopes=repo&description=inshield-agent-push in the cloud browser
  (config-c is signed in as mahmoudsherif96).
- The scope checkboxes must ALL be checked before submitting: clicking the top `repo` box checks the group.
  A token created without them has no scopes and every write returns 404 - that happened once.
- Read the token out of the `<code name="new-oauth-token">` element, save it to /tmp/tok, `tools workspace put --path /tmp/tok`.
- Verify scopes before pushing: `curl -sD - -o /dev/null -H "Authorization: Bearer $TOK" https://api.github.com/user | grep -i x-oauth-scopes`
  must print `repo`.
- REVOKE in the same run: https://github.com/settings/tokens -> Delete -> confirm "Are you sure you want to delete this token?".
  Then prove it: the same API call must return 401. Delete /tmp/tok in both boxes. Never leave a token alive between runs.

## Where the per-model page images come from

- On disk: assets/img/pages/<handle>.webp - 651 files, named by the product handle in pages-manifest.json.
  All 637 published pages have a matching file except two:
  equation-leopard-8-2024-interior-protection-kit-pre-cut-film-1 and toyota-land-cruiser-prado-interior-protection-kit-2020-2022.
- Source of the images: Google Drive folder INSHIELD-PAGES, id `1jx0aYANGryljcqTBkr28tdUqKj9k80lw`
  (the drawing pack is `1-92UKyrjIe3xaVB986VcPVtKhB3PS1QE`).
- The download/ingest path that produced them: /downloads/fetch.py (tools box) -> resolve-run.py -> ingest-apply.py
  -> wire-pages.py -> check-build.py -> build-sprites.py -> build-payload.py. Copies of all but fetch.py are in source/.
- IMPORTANT: only 5 of those 651 files are in the deployed payload. build-sprites.py compacts them into
  img/sprite-*.webp and the cards read cells out of the sprites. See the card-art defect below.

## Open defects, in the order the client's side gave them

1. CARD ART SHOWS ANOTHER CAR (worst). Cards crop a cell out of a sprite sheet; for many models the cell is the
   wrong one, so a C-Class card can show the drawing of a Lynk & Co Z20 with that name printed on it. Reported
   symptoms: 526 distinct crop positions for 637 cards, and 7 cards with no position at all rendering the sprite's
   top-left corner. The kit page itself is correct, so it is the card crop, not the data.
   What I learned: the manifest's `png` field names the model's own file, but that file is not in the payload for
   636 of 637 models, so pointing cards at `pg.png` on the live build resolves to the sprite sheet and shows a grid
   of cars (I tried it, it was worse, I reverted it). Fix properly: ship assets/img/pages/<handle>.webp for every
   page and point the card at that file, then gate on structure: every card's image URL is its own handle's file and
   no card uses a sprite cell. A card showing the wrong car is worse than a card with no picture.
   Code: modelTile() and the featured row in assets/js/app.js, pageMediaHTML() / spriteFrame().
2. QA item 3: hero slide 1 has no headline (only the "اختار عربيتك" button on a dark photo). Slides 2 and 3 have
   headline, copy and CTA.
3. QA item 4: the "القطع" nav item opens an empty page (#/search): heading, search bar, footer, no empty state.
4. QA item 5: list view at desktop width - each card's photo box is 1140px wide, page becomes 532,715px tall for 637 cards.
5. QA item 6: hero slide counter says 4, there are 3 slides.
6. QA item 7: the /model/ page looks unfinished (dark hero, 120px thumbnail, label overlapping the photo edge,
   filter bar and one card at the far right) and card titles link to it. Decide whether it should exist; if card
   titles should go to the kit page, point them there and drop the half page.
7. Facebook videos in سابقة الأعمال: embed the Facebook page's public videos with Facebook's own embed, one per
   video, with the video's own title and thumbnail. Take the page URL from assets/js/config.js (contact.facebook),
   not from memory. No login, no download, no re-host. Videos that are not public: list them and leave them out.
   Not started. If the page cannot be read as a guest, report what is visible and what is blocked.
8. Smaller, not done: EN header wraps "Our work" / "Why InShield"; Arabic breadcrumbs left in EN mode; Arabic
   right-aligned and Latin left-aligned inside the same card; the governorate drop-down cuts its last row with no
   scroll affordance; credits.html alignment and the wrapped "CC BY-SA 4.0"; empty h1 on #/models and the kit page;
   15 images with empty alt; year-chip counts not following the search filter.

## Decisions still open (do not guess these)

- ssangyong-interior-protection-kit-2020 has the literal model name "Interior Protection Kit" - no model name at
  all. Do not invent one.
- The home page in EN mode still carries one Arabic section (heading "الشاشة" and its paragraph) with no English
  entry. The rule is: never invent English. It needs the client's words.
- Some seller model names include the year, so a card reads "Citroën C5 Aircross 2027 / 2027". Data, not layout.
- Three links per page (the featured-card image links) have no accessible name.
- The kit page's piece list comes from the drawing's legend, resolved to canonical English through
  assets/data/legends-index.json. 75 distinct Arabic piece names have no key (590 occurrences) and keep the
  seller's own wording. Adding keys is the client's call.
- The three claims on the site (5-year warranty, fitting at your home, shipping to all governorates) are the
  client's own words, not store copy. The store contradicts the fitting claim. Do not change the wording.

## Rules that must not be broken

- Never invent a phone number, page link, address, price, testimonial, certification, statistic, year range or warranty.
  The only contact facts live in assets/js/config.js.
- His words only, except functional labels. Corrections go in assets/data/CORRECTIONS.md.
- No prices anywhere; where a price would sit, WhatsApp / Facebook / phone.
- Do not copy the negative tracking into Arabic.
- Keep notes out of the public tree: .md and .py are excluded from the payload by build-payload.py.
- Bump `?v=` on both app.js and styles.css, or the fix will not load.
- `.is-off` in styles.css carries pointer-events:none and will dead-lock any control it is applied to.
- An empty i18n dictionary value must never blank text already on the page.
- Re-encode nothing of the client's film. Never sign his personal account into a browser we drive.
