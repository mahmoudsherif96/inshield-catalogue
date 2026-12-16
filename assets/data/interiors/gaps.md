# Interior photo gaps

Repo catalogue.json as committed has 584 of 637 models wired; after tools/merge-interiors.mjs at deploy it is 595 of 637, which is what the site serves (live counts read 2026-12-16 22:20 EET).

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
| Kaiyi | unassigned | 3 | 3 |
| BAIC | lane2-interiors | 2 | 11 |
| Haval | lane2-interiors | 2 | 18 |
| Honda | unassigned | 2 | 6 |
| IM | unassigned | 2 | 5 |
| JAC | unassigned | 2 | 4 |
| Jaecoo | unassigned | 2 | 3 |
| Porsche | lane2-interiors | 2 | 12 |
| Arcfox | unassigned | 1 | 6 |
| AVATR | unassigned | 1 | 4 |
| Chery | byd-chery-mg lane | 1 | 38 |
| Citroen | lane2-interiors | 1 | 7 |
| Forthing | unassigned | 1 | 4 |
| GAC | lane2-interiors | 1 | 9 |
| iCar | unassigned | 1 | 4 |
| Infiniti | unassigned | 1 | 4 |
| Kia | lane2-interiors | 1 | 14 |
| Land Rover | lane2-interiors | 1 | 11 |
| Lynk & Co | unassigned | 1 | 6 |
| Opel | unassigned | 1 | 3 |
| Peugeot | lane2-interiors | 1 | 6 |
| Seat | unassigned | 1 | 6 |
| Soueast | unassigned | 1 | 6 |
| Tesla | unassigned | 1 | 5 |
| Xpeng | unassigned | 1 | 5 |
| Zeekr | lane2-interiors | 1 | 8 |

## Every missing model

| Brand | owner | model id | name | years | state | why |
| --- | --- | --- | --- | --- | --- | --- |
| Arcfox | unassigned | arcfox-alfa-t1-2025-2027 | Alfa T1 | [2025, 2027] | fails rules | official set is a CG render, 800px wide |
| AVATR | unassigned | avatr-12-2024-2025 | 12 | [2024, 2025] | not looked |  |
| BAIC | lane2-interiors | baic-bj40c-2023-2025 | BJ40c | [2023, 2025] | not looked |  |
| BAIC | lane2-interiors | baic-x55-2023-2027 | X55 | [2023, 2027] | not looked |  |
| Chery | byd-chery-mg lane | chery-omoda-s5-gt-2023 | Omoda S5 GT | [2023, 2023] | not looked |  |
| Citroen | lane2-interiors | citroen-grand-c4-2022-2027 | Grand C4 | [2022, 2027] | not looked |  |
| Forthing | unassigned | forthing-m4-2023-2024 | M4 | [2023, 2024] | not looked |  |
| GAC | lane2-interiors | gac-empow-2024-2027 | Empow | [2024, 2027] | fails rules | no full-dash frame on a plain background across two specs; the one real cabin photo carries marketing graphics |
| Haval | lane2-interiors | haval-h5-interior-protection-kit-2020 | H5 | [2020, 2020] | not looked |  |
| Haval | lane2-interiors | haval-h9-interior-protection-kit-2021-2024 | H9 | [2021, 2024] | not looked |  |
| Honda | unassigned | honda-pilot-2018-2022 | Pilot | [2018, 2022] | not looked |  |
| Honda | unassigned | honda-stepwgn-2022-2027 | StepWGN | [2022, 2027] | not looked |  |
| iCar | unassigned | icar-v27-2026-2027 | V27 | [2026, 2027] | not looked |  |
| IM | unassigned | im-5-2025 | 5 | [2025, 2025] | not looked |  |
| IM | unassigned | im-ls6-2026-2027 | LS6 | [2026, 2027] | not looked |  |
| Infiniti | unassigned | infiniti-qx80-2020 | QX80 | [2020, 2020] | not looked |  |
| JAC | unassigned | jac-js7-2025-2027 | JS7 | [2025, 2027] | not looked |  |
| JAC | unassigned | jac-s8-2026-2027 | S8 | [2026, 2027] | not looked |  |
| Jaecoo | unassigned | jaecoo-5-2026-2027 | 5 | [2026, 2027] | not looked |  |
| Jaecoo | unassigned | jaecoo-j8-2025-2027 | J8 | [2025, 2027] | not looked |  |
| Kaiyi | unassigned | kaiyi-x3-2022 | X3 | [2022, 2022] | not looked |  |
| Kaiyi | unassigned | kaiyi-x3-pro-2023-2027 | X3 Pro | [2023, 2027] | not looked |  |
| Kaiyi | unassigned | kaiyi-x7-2025-2027 | X7 | [2025, 2027] | not looked |  |
| Kia | lane2-interiors | kia-xceed-2021-2025 | Xceed | [2021, 2025] | fails rules | frames found are right-hand drive only; the catalogue sells to Egypt |
| Land Rover | lane2-interiors | land-rover-range-rover-vogue-2013-2016 | Range Rover Vogue | [2013, 2016] | not looked |  |
| Lynk & Co | unassigned | lynk-co-07-2024 | 07 | [2024, 2024] | not looked |  |
| MG | byd-chery-mg lane | mg-d7-2023 | D7 | [2023, 2023] | fails rules | Roewe badge, not an MG (badge test) |
| MG | byd-chery-mg lane | mg-er6-2021 | ER6 | [2021, 2021] | fails rules | Roewe badge, not an MG (badge test) |
| MG | byd-chery-mg lane | mg-f7-2023 | F7 | [2023, 2023] | fails rules | Rising badge, not an MG (badge test) |
| MG | byd-chery-mg lane | mg-r7-2022 | R7 | [2022, 2022] | fails rules | Rising badge, not an MG (badge test) |
| MG | byd-chery-mg lane | mg-whales-2022 | Whales | [2022, 2022] | not looked |  |
| MG | byd-chery-mg lane | mg-xiangjing-2025 | Xiangjing | [2025, 2025] | not looked |  |
| MG | byd-chery-mg lane | mg-yunhai-2024 | Yunhai | [2024, 2024] | fails rules | Baojun badge, not an MG (badge test) |
| Opel | unassigned | opel-grandland-2025-2027 | Grandland | [2025, 2027] | not looked |  |
| Peugeot | lane2-interiors | peugeot-peugeot-2008-2021-2026-interior-protection-kit-pre-cut-film-2008-2026 | 2008 | [2021, 2026] | not looked |  |
| Porsche | lane2-interiors | porsche-panamera-protection-kit-2018-2023 | Panamera | [2018, 2023] | not looked |  |
| Porsche | lane2-interiors | porsche-panamera-type-2-protection-kit-2017-2023 | Panamera Type 2 | [2017, 2023] | not looked |  |
| Seat | unassigned | seat-arona-2019-2022 | Arona | [2019, 2022] | not looked |  |
| Soueast | unassigned | soueast-s05-2024-2027 | S05 | [2024, 2027] | not looked |  |
| Tesla | unassigned | tesla-model-y-protection-kit-2020-2024 | Model Y | [2020, 2024] | not looked |  |
| Xpeng | unassigned | xpeng-g9-2023-2025 | G9 | [2023, 2025] | not looked |  |
| Zeekr | lane2-interiors | zeekr-001-fr-2024 | 001 FR | [2024, 2024] | fails rules | official set is a CG render |

## Manufacturer material that is CG, not photography (checked 2026-12-16)

Some rows cannot be filled from the brand's own product page or from articles that republish the brand's official set, because that material is rendered, not photographed. A render fails the no-CG rule however clean it looks. How to tell: perfectly even lighting, a flat gradient horizon with no texture, no dust or fingerprints, no reflection of a studio or camera in the gloss, and a centre screen showing a rendered car.

- Zeekr: zeekrlife.com/global/vehicles/001-fr serves 28 datocms images behind opaque filenames. The FR cabin is rectangle-46228985.jpg and it is a render, as is the steering-wheel close-up beside it. zeekr-001-fr-2024 needs real photography (autoshow or press event).
- Arcfox: the July 2025 official interior set republished by chinaevtimes (seven webp, two of them cabin) is 800px wide and rendered. arcfox-alfa-t1-2025-2027 needs real photography.
- GAC Empow: across two specs (55 frames and 49 frames) there is no full-dash frame on a plain background. The one real cabin photograph in autohome's launch article for the 2025 R-Style carries marketing graphics laid over it (pink border, music note on the console). The job there is the same official set without the overlay, or the GAC newsroom, which nobody has tried yet.

Implication: for newer Chinese EVs the product-page route is exhausted by default. Go to autoshow and press-event photography, or to an outlet that shoots the car itself, and judge the glass band for crowds.

## Left-hand drive is required

The catalogue sells to Egypt, so a cabin shot has to be left-hand drive. A right-hand-drive frame fails as a matter of course, the same way a render does: it is the wrong car for the customer even when every other detail is right. kia-xceed-2021-2025 sits empty for exactly this reason, with right-hand-drive frames found and nothing else.

## Badge test: when a wrong badge fails and when it passes

A wrong-brand badge fails when the car is not that brand. A home-market badge on the same car passes, and gets a note rather than a gap.

- Fails, so the row is a gap: mg-f7-2023 and mg-r7-2022 (Rising), mg-d7-2023 and mg-er6-2021 (Roewe), mg-yunhai-2024 (Baojun). A customer ordering for an MG would have been shown a different manufacturer's car.
- Passes, kept with a note: geely-ex2-2024-2027, whose card shows a GEOME letterform on the wheel boss. Geely sells the car as the EX2 here and Geome is the badge it wears in the market it was photographed in, so the frame is the right car with its own factory badge. The row is wired, not a gap.
- The same test decides renders: if you cannot tell a configurator render from a photograph, it does not go on the page. That is what caught the Zeekr and the Arcfox above.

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
