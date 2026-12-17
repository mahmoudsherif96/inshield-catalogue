# Interior photo gaps

Repo catalogue.json as committed has 584 of 637 models wired; after tools/merge-interiors.mjs at deploy it is 610 of 637, which is what the site serves (live counts read 2026-12-16 23:10 EET).

## Every empty row says which kind of empty it is

Three states, and every row below carries one of them:

- **no frame** - the row was searched and no usable frame exists in what we could reach.
- **fails rules** - frames exist, but every one of them breaks a rule: a render, the wrong brand badge, right-hand drive, people or legible third-party text in the frame, or a background that is not plain.
- **not looked** - nobody has searched this row yet. It is not evidence that no frame exists.

A row may not move to **no frame** until a lane has searched it and reported what it looked at. Until then it stays **not looked**, which is the honest state, not a placeholder to be tidied away.

## Gaps per brand

| Brand | owner | missing | models in catalogue |
| --- | --- | --- | --- |
| MG | byd-chery-mg lane | 7 | 27 |
| BAIC | lane2-interiors | 2 | 11 |
| Haval | lane2-interiors | 2 | 18 |
| IM | unassigned | 2 | 5 |
| JAC | unassigned | 2 | 4 |
| Jaecoo | unassigned | 2 | 3 |
| Kaiyi | unassigned | 2 | 3 |
| Arcfox | unassigned | 1 | 6 |
| Chery | byd-chery-mg lane | 1 | 38 |
| Forthing | unassigned | 1 | 4 |
| GAC | lane2-interiors | 1 | 9 |
| Honda | unassigned | 1 | 6 |
| Lynk & Co | unassigned | 1 | 6 |
| Soueast | unassigned | 1 | 6 |
| Zeekr | lane2-interiors | 1 | 8 |

## Every missing model

| Brand | owner | model id | name | years | state | why |
| --- | --- | --- | --- | --- | --- | --- |
| Arcfox | unassigned | arcfox-alfa-t1-2025-2027 | Alfa T1 | [2025, 2027] | fails rules | official set is a CG render, 800px wide |
| BAIC | lane2-interiors | baic-bj40c-2023-2025 | BJ40c | [2023, 2025] | not looked |  |
| BAIC | lane2-interiors | baic-x55-2023-2027 | X55 | [2023, 2027] | not looked |  |
| Chery | byd-chery-mg lane | chery-omoda-s5-gt-2023 | Omoda S5 GT | [2023, 2023] | not looked |  |
| Forthing | unassigned | forthing-m4-2023-2024 | M4 | [2023, 2024] | not looked |  |
| GAC | lane2-interiors | gac-empow-2024-2027 | Empow | [2024, 2027] | fails rules | no full-dash frame on a plain background across two specs; the one real cabin photo carries marketing graphics |
| Haval | lane2-interiors | haval-h5-interior-protection-kit-2020 | H5 | [2020, 2020] | not looked |  |
| Haval | lane2-interiors | haval-h9-interior-protection-kit-2021-2024 | H9 | [2021, 2024] | not looked |  |
| Honda | unassigned | honda-stepwgn-2022-2027 | StepWGN | [2022, 2027] | not looked |  |
| IM | unassigned | im-5-2025 | 5 | [2025, 2025] | not looked |  |
| IM | unassigned | im-ls6-2026-2027 | LS6 | [2026, 2027] | not looked |  |
| JAC | unassigned | jac-js7-2025-2027 | JS7 | [2025, 2027] | not looked |  |
| JAC | unassigned | jac-s8-2026-2027 | S8 | [2026, 2027] | not looked |  |
| Jaecoo | unassigned | jaecoo-5-2026-2027 | 5 | [2026, 2027] | not looked |  |
| Jaecoo | unassigned | jaecoo-j8-2025-2027 | J8 | [2025, 2027] | not looked |  |
| Kaiyi | unassigned | kaiyi-x3-pro-2023-2027 | X3 Pro | [2023, 2027] | not looked |  |
| Kaiyi | unassigned | kaiyi-x7-2025-2027 | X7 | [2025, 2027] | not looked |  |
| Lynk & Co | unassigned | lynk-co-07-2024 | 07 | [2024, 2024] | not looked |  |
| MG | byd-chery-mg lane | mg-d7-2023 | D7 | [2023, 2023] | fails rules | Roewe badge, not an MG (badge test) |
| MG | byd-chery-mg lane | mg-er6-2021 | ER6 | [2021, 2021] | fails rules | Roewe badge, not an MG (badge test) |
| MG | byd-chery-mg lane | mg-f7-2023 | F7 | [2023, 2023] | fails rules | Rising badge, not an MG (badge test) |
| MG | byd-chery-mg lane | mg-r7-2022 | R7 | [2022, 2022] | fails rules | Rising badge, not an MG (badge test) |
| MG | byd-chery-mg lane | mg-whales-2022 | Whales | [2022, 2022] | not looked |  |
| MG | byd-chery-mg lane | mg-xiangjing-2025 | Xiangjing | [2025, 2025] | not looked |  |
| MG | byd-chery-mg lane | mg-yunhai-2024 | Yunhai | [2024, 2024] | fails rules | Baojun badge, not an MG (badge test) |
| Soueast | unassigned | soueast-s05-2024-2027 | S05 | [2024, 2027] | not looked |  |
| Zeekr | lane2-interiors | zeekr-001-fr-2024 | 001 FR | [2024, 2024] | fails rules | official set is a CG render |

## Manufacturer material that is CG, not photography (checked 2026-12-16)

Some rows cannot be filled from the brand's own product page or from articles that republish the brand's official set, because that material is rendered, not photographed. A render fails the no-CG rule however clean it looks. How to tell: perfectly even lighting, a flat gradient horizon with no texture, no dust or fingerprints, no reflection of a studio or camera in the gloss, and a centre screen showing a rendered car.

- Zeekr: zeekrlife.com/global/vehicles/001-fr serves 28 datocms images behind opaque filenames. The FR cabin is rectangle-46228985.jpg and it is a render, as is the steering-wheel close-up beside it. zeekr-001-fr-2024 needs real photography (autoshow or press event).
- Arcfox: the July 2025 official interior set republished by chinaevtimes (seven webp, two of them cabin) is 800px wide and rendered. arcfox-alfa-t1-2025-2027 needs real photography.
- GAC Empow: across two specs (55 frames and 49 frames) there is no full-dash frame on a plain background. The one real cabin photograph in autohome's launch article for the 2025 R-Style carries marketing graphics laid over it (pink border, music note on the console). The job there is the same official set without the overlay, or the GAC newsroom, which nobody has tried yet.

Implication: for newer Chinese EVs the product-page route is exhausted by default. Go to autoshow and press-event photography, or to an outlet that shoots the car itself, and judge the glass band for crowds.

## Left-hand drive is required

The catalogue sells to Egypt, so a cabin shot has to be left-hand drive. A right-hand-drive frame fails as a matter of course, the same way a render does: it is the wrong car for the customer even when every other detail is right. kia-xceed-2021-2025 sits empty for exactly this reason, with right-hand-drive frames found and nothing else.

## The logo rule, 16-17 Dec 2026

The owner's words, relayed the same night: «خلي الصور بأصلها عادي وكل عربية لو ظهر اللوجو بتاع الماركة مفيش مشكلة»: keep the photographs as they are; a car showing its own brand's badge is not a problem.

What stays out is a watermark, another company's name, dealer signage or a price board in frame, because none of those is the car's own badge.

The test is **whose badge it is, not whether there is a badge.** A badge belonging to the row's manufacturer or to one of that manufacturer's sub-brands passes. A badge belonging to a different manufacturer fails, and the row is a gap.

- geely-ex2-2024-2027 passes with a note. The wheel boss carries a GEOME letterform, and GEOME is Geely's own badge in the market the car was photographed in. Ruled on 16 Dec: keep the card, do not walk the UK frame, do not carry the row as an exception. Wired.
- mg-er6-2021 stays exactly where it is: its Rising badge is the car's own badge under the rule. Ruled on 17 Dec. Wired, not a gap.
- Fails, so the row is a gap: rising-f7-2023, roewe-d7-2023, baojun-xiangjing-2025, baojun-yunhai-2024 (Baojun diamond, pulled 17 Dec) and rising-r7-2022 (Roewe R, pulled 17 Dec), all five being Chinese sister products sold under a different badge in Egypt, plus mg-whales-2022 (a 荣威 Roewe badge on an MG row, pulled 17 Dec after being placed the same hour). Roewe fails on an MG row because Roewe is a separate marque sold as a different brand, not because the mark is a wordmark. README-pulls.md carries the class and why it is a class.
- The same test decides renders: if you cannot tell a configurator render from a photograph, it does not go on the page. That is what caught the Zeekr and the Arcfox above.

This overrules the earlier wording in this file that let a home-market badge pass with a note. That wording was the rule in force when the MG Whale was placed, and it is why the Whale went up before it came down.

## Known rendering behaviour, not a defect: the results grid settles for about two seconds

The search results grid keeps the previous render's cards in the DOM under the new count for a moment while a new query settles, so a screenshot taken within a second of typing can show the old cards beside the new number. Waiting about two seconds gives a stable, correct render every time.

This is for the audit lane's brief: it is a known rendering behaviour, not a bug. Do not file it as a defect, and do not screenshot mid-settle.

## Source rules the cabin lanes established (2026-12-16)

Hard-won tonight, and they save tomorrow's searching. Each one is a route that works or a route to stop using.

1. Caradisiac "essai" galleries: the full-size frame is the same URL with the size token swapped to `S0`.
2. L'Argus numbered series: `/actualite-automobile/<id>-miniphotos.html` serves 1280x853 frames.
3. Netcarshow: out. Watermarks, and filenames that do not match the pictures.
4. Paultan: out. Watermarks, and the cars are right-hand drive.
5. press.porsche.com: usable, but mostly exteriors; attachment ids come in blocks of six.
6. Autohome's `getpiclist` endpoint enumerates honestly, but walking `id+1` repeats frames.
7. Manufacturer newsrooms beat portals whenever the pack contains a cabin.

## Replacing a photo without changing the row's path: serve_as and version queries

`/assets/img/interiors/*` is served with `cache-control: public, max-age=604800` (seven days). So when a row's file is replaced in place, the row keeps the same path and browsers keep the old bytes. The fix is a version query on the row, not a new filename.

- In the ledger entry add `"serve_as": "assets/img/interiors/<id>.jpg?v=<N>"` and `"supersedes": true`. The entry's `file` stays the plain path.
- `tools/merge-interiors.mjs` checks the file exists and runs the guard against the plain path, and writes `serve_as` into the catalogue. Rows without `serve_as` behave exactly as before.
- Numbering: `v=2` means the second frame on that path, `v=3` the third, and so on. Never restart at `v=1` for a later replacement; the number has to say which frame a reader is looking at.
- Precedent: cadillac-ct5-2022-2024 and volkswagen-touareg-2019-2026 both serve at `?v=2` today.

## Cabin photos placed with a named caveat (2026-12-17)

Each of these rows now serves a real photograph, but the photo is not an exact match for the whole row. The caveat lives in the group-2 ledger entry and is repeated here so it travels with the row. Row id, what the photo actually is, and which years of the row it does not exactly cover.

- nissan-qashqai-2022-2026 — launch-spec J12 cabin, pre-facelift — does not cover 2025-2026: the 2024 facelift changed the central screen and trim, and the 2025 refresh changed the trim and added Google built-in. Covers 2022-2024.
- seat-ibiza-protection-kit-2020-2024 — facelifted dash with the free-standing screen — does not cover 2020: those cars had the earlier dash with the screen set into the fascia. Covers 2021-2024.
- porsche-macan-2021-2026 — 2022-on facelift cabin with the haptic centre console — does not cover 2021: that year had the pre-facelift console. Covers 2022-2026.
- chery-omoda-s5-gt-2023 — a standard Omoda 5 frame, whose cabin the GT shares — no year gap; the caveat is the car, not the years.
- alfa-romeo-giulia-2016-2024 — 2020 Q4 Ti Sport cabin in red leather, with analogue instrument dials — covers 2016-2022 only; the February 2023 update replaced the dials with a digital panel. Caveats are the colour and the year gap.
- geely-cityray-interior-protection-kit-2025-2027 — Chinese-market 缤越 2027款, identified as the Cityray from the badge and model name — no year gap known; the caveat is the identification, which rests on no Geely document.
- opel-mokka-protection-kit-2022-2026 — a Mokka-e cabin, which is the petrol Mokka's cabin — no year gap; the caveat is the variant.
- mercedes-benz-e-class-2024-2027 — a Chinese-market W214 cabin, standard layout with the portrait central screen — no year gap; two things a customer could notice, neither a defect: the screen UI is in Chinese, which marks it as a Chinese-market car, and another parked car is visible through the driver's window. Stays live; replace only if a clean studio frame for the W214 turns up.

Two further notes that are not about years: porsche-cayenne-2024-2025 sits against an almost featureless background so the place cannot be named, and mercedes-benz-e-class-2024-2027 shows the standard W214 layout with a portrait central screen rather than the optional Superscreen the lane's note named.

## Render-only gap: xpeng-p7-2024-2027 (2026-12-17)

The only large interior frames the interiors lane can find for this row are the manufacturer's official press images, and they are renders, not camera exposures. The rule stands as written: what decides is whether the image is a photograph, not who published it. So the row stays on its kit drawing until a photograph of a physical car turns up. Recorded here rather than treated as a one-row exception, because relaxing it for first-party press renders would apply to every row in the same position at once.

## Cabin card framing and glass description (2026-12-17, from the cabin lane's close-out)

Two rules that are not rejection gates but description and framing requirements. Both cost a card tonight and both will cost the next lane the same if they are not written down.

1. **A cabin card must be a centred, full-dash view.** An off-axis three-quarter shot reads as a magazine photograph next to a set of centred ones, and it cannot show the console or the passenger-side dash, which are the pieces the card exists to illustrate. This sank the first Kia Soul frame after it had already passed every pixel test.
2. **The glass note must describe each window separately** - the windscreen, both side windows and the mirror - and must say when a reflection cannot be identified. "Nothing behind the glass" has been wrong three times in one night: the Sorento, the Range Rover Sport and the E-Class, each of which had a vehicle the note did not mention.

## Legend-Arabic plate fill: the numbers (2026-12-17)

Recorded so the figures travel with the repo rather than with a thread.

- 357 cells on the source plates had ever been empty.
- 345 of those were filled by the narrow pass.
- 9 were filled by the final single-cell pass.
- 4 turned out never to have been empty.
- Net: zero legend cells are left without Arabic.

The drawings lane also caught four of its own false positives, where a full-width Door Trim row had its label box running over existing Arabic, and restored those four plates byte-identical to source.

What not to trust: any re-scan number taken from the rendered files. That detector reads a drawn word ending inside the label box as an empty cell, which is where both the false positives and the wrong "clean" claims came from.

What to trust: a plate is only as good as the source render plus the pixel gate at delivery, which requires every pixel differing by more than 150 levels to fall inside the legend band.
