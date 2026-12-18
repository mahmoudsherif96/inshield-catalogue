# Rows that must not be rebuilt

Nine rows whose badge map carries fewer components than the page has pieces.
Their live plates are **correct as served** and name every piece. They are
listed here because rebuilding one of them with the current composer silently
loses badges, and on the worst of them loses the whole legend as well.

**Do not rebuild any row on this list until the badge finder is fixed.** This is
a standing constraint, not a task: nothing queues a rebuild of these rows, and a
future run should trip over this file rather than rediscover it.

| row | plate file | map components | page pieces |
| --- | --- | --- | --- |
| `audi-rs5-sportback-2025` | `assets/img/pages/audi-rs5-sportback-2025-interior-protection-kit-pre-cut-film.webp` | 6 | 8 |
| `chery-tiggo-5x-2019-2020` | `assets/img/pages/chery-tiggo-5x-interior-protection-kit-2019-2020.webp` | 1 | 3 |
| `mercedes-benz-eqa-2021-2026` | `assets/img/pages/mercedes-benz-eqa-class-2021-2026-interior-protection-kit-pre-cut-film.webp` | 9 | 11 |
| `zeekr-9x-2025-2027` | `assets/img/pages/zeekr-9x-2025-2027-interior-protection-kit.webp` | 21 | 23 |
| `arcfox-alfa-t-2024` | `assets/img/pages/arcfox-alfa-t-2024-interior-protection-kit-pre-cut-film.webp` | 20 | 21 |
| `bmw-5-series-2024-2027` | `assets/img/pages/bmw-5-series-interior-protection-kit-2024-2027.webp` | 18 | 19 |
| `bmw-m5-cs-2025` | `assets/img/pages/bmw-m5-cs-2025-interior-protection-kit.webp` | 12 | 13 |
| `kia-stinger-2019-2020` | `assets/img/pages/kia-stinger-interior-protection-kit-2019-2020.webp` | 14 | 15 |
| `rolls-royce-ghost-2018` | `assets/img/pages/rolls-royce-ghost-protection-kit-2018.webp` | 16 | 17 |

## Why a short map is invisible until someone rebuilds

A badge that is the drawing's own pixels is indistinguishable from one the
composer draws. So a map shortfall cannot be seen on a live plate at all: the
plate looks complete because it *is* complete, with the missing badges being
the source drawing's. The shortfall only surfaces when the row is rebuilt,
because the rebuild starts from the map and leaves out what the map does not
know about.

That is the whole reason this file exists. The evidence is one row.

## The evidence: audi-rs5-sportback-2025

`audi-rs5-sportback-2025` was rebuilt on 18 December to test exactly this
finding, after the live plate had been checked first:

- live plate (`assets/img/pages/audi-rs5-sportback-2025-interior-protection-kit-pre-cut-film.webp`,
  71,246 bytes): eight badges, numbered 1 to 8, and a legend that names all eight.
- the same row rebuilt with the current composer: five badges, and an empty
  legend where the live plate names all eight.

The rebuild was **not shipped**. The live plate above is the correct one and is
what the site serves today.

Both renders were produced by the drawings lane. The live one is in this repo at
the path in the table; the rebuild render was held by that lane and was never
committed, so there is no second image here to look at. If it is needed as a
reference, ask for it from the drawings lane and add it beside this file rather
than rebuilding the row to reproduce it.

## What to do instead of rebuilding

1. Look at the live plate at 1:1 before assuming anything is wrong with a row.
2. If a row on this list needs a new plate, fix the badge finder first, then
   rebuild it and check the badge count against the page's piece count.
3. If the finder cannot be fixed now, leave the row as it is. A plate missing a
   badge is a worse lie than a plate whose legend repeats an entry.

## Not this file's business

Eleven further rows have the opposite shape - a map with *more* components than
the page has pieces - which shows as a duplicated numeral on the live plate.
That is a different class with its own work; it is not a rebuild block and none
of those rows are listed here.
