# Rows that must not be rebuilt

Three rows whose live plates are **correct as served** and must not be rebuilt.
Two of them because their badge map carries fewer components than the page has
pieces; the third because a stage of the composer erases ink after it has been
drawn. Two different causes, one rule: do not rebuild any of them yet.

Seven rows that were on this list on 18 December have left it: `kia-stinger-2019-2020`
and six more, each because the drawings lane delivered a *new drawing* rather than a
composer rebuild. They are recorded under Superseded below, with what was checked.

**Do not rebuild any row on this list until the badge finder is fixed.** This is
a standing constraint, not a task: nothing queues a rebuild of these rows, and a
future run should trip over this file rather than rediscover it.

| row | plate file | map components | page pieces |
| --- | --- | --- | --- |
| `audi-rs5-sportback-2025` | `assets/img/pages/audi-rs5-sportback-2025-interior-protection-kit-pre-cut-film.webp` | 6 | 8 |
| `arcfox-alfa-t-2024` | `assets/img/pages/arcfox-alfa-t-2024-interior-protection-kit-pre-cut-film.webp` | 20 | 21 |
| `skoda-octavia-a8-2021-2026` (handle `so-interior-protection-kit-2021-2026`) | `assets/img/pages/so-interior-protection-kit-2021-2026.webp` | not a map fault - see below | 7 |

## Superseded: six rows by new drawings (2026-12-18, 22:05)

The drawings lane sent new drawings, not composer rebuilds, for six rows that were
on this list. Each was checked against the fault that put it here - the badge count
against the row's own piece count - and against the plate rules: 1116x1116, no
orange left from the supplier sheet, header lockup and title intact, and no
readable SPHINX365 text anywhere (OCR, two passes, plus a full-size look).

| row | plate | badges on the new drawing | page pieces |
| --- | --- | --- | --- |
| `bmw-5-series-2024-2027` | `bmw-5-series-interior-protection-kit-2024-2027.webp` | 1-19 | 19 |
| `bmw-m5-cs-2025` | `bmw-m5-cs-2025-interior-protection-kit.webp` | 1-13 | 13 |
| `chery-tiggo-5x-2019-2020` | `chery-tiggo-5x-interior-protection-kit-2019-2020.webp` | 1, 2.1, 2.2, 3.1-3.4 | 3 groups |
| `mercedes-benz-eqa-2021-2026` | `mercedes-benz-eqa-class-2021-2026-interior-protection-kit-pre-cut-film.webp` | 1-11 | 11 |
| `rolls-royce-ghost-2018` | `rolls-royce-ghost-protection-kit-2018.webp` | 1-17 | 17 |
| `zeekr-9x-2025-2027` | `zeekr-9x-2025-2027-interior-protection-kit.webp` | 1-23 | 23 |

The EQA drawing arrived carrying the supplier's own `WWW.SPHINX365.COM` line on empty
ground at y1032-1050, x499-725. It was painted out with the plate's own ground colour
(#535355) and nothing else in the file changed: the only differing pixels are that
line's own 2,228, and OCR no longer finds it.

The catalogue badge map for these rows is untouched, so a future composer rebuild
would still come up short. What is fixed is the plate each of them serves.

## Superseded: kia-stinger 2019-2020 (2026-12-18)

The drawings lane sent a v2 plate for this row (`kia-stinger-interior-protection-kit-2019-2020-plate-1116.png`, supplied by the user, 20:29). It is not a rebuild through the badge finder - it is a new drawing whose badges read 1 to 15, with no orange and two legend words corrected. The live plate had four badges all numbered "1".

So the row is off this list as a *plate* row. The catalogue badge map is still 14 components against 15 page pieces, so the numbered overlay built from the map can still come up short. That map is not fixed by a plate and stays a known defect.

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

## The tenth row is a different fault: the recentre erased the legend

`skoda-octavia-a8-2021-2026` (served as `so-interior-protection-kit-2021-2026`)
is on this list for a reason that has nothing to do with the badge map. Its
legend was drawn correctly - band y 876-1062 on a 1116 plate, seven entries, every
box inside the band and inside the plate - and then the **vertical recentre**
shifted the band and dropped the last two rows on the way out. Measured on that
plate: 38,489 light pixels before the recentre, 33,474 after, so 4,991 pixels of
legend lost in a single stage.

The recentre had been running by default since it was backed out for the ID6 and
Honda plates, so it may have been quietly damaging plates nobody looked at. The
guard now in the composer states one rule - the shift may move ink, never lose
it, and the recentre is reverted when the pixel count drops - but until that
class fix has its read-back and width test, the row stays on this list.

**Do not re-enable the recentre without that guard.** A stage that can silently
delete a legend is not worth the centring it buys.

## What to do instead of rebuilding

1. Look at the live plate at 1:1 before assuming anything is wrong with a row.
2. If a row on this list needs a new plate, fix the badge finder first, then
   rebuild it and check the badge count against the page's piece count.
3. If the finder cannot be fixed now, leave the row as it is. A plate missing a
   badge is a worse lie than a plate whose legend repeats an entry.

## Rows that came off this list

`changan-uni-v-2022-2026-pre-cut-film` was on it and is not any more. Its rebuild
used to lose the whole 7-10 Door Trim row and clip entry 3's Arabic to الكنسا.
That turned out to be the same recentre fault: with the guard reverting the
shift, the rebuild now carries all six entries and entry 3 reads الكونسول
الوسطي whole. The new plate is live.

## Not this file's business

Eleven further rows have the opposite shape - a map with *more* components than
the page has pieces - which shows as a duplicated numeral on the live plate.
That is a different class with its own work; it is not a rebuild block and none
of those rows are listed here.

The two causes on this list are not the same fix. Nine rows are waiting on the
badge finder; `skoda-octavia-a8` is waiting on the recentre guard plus the
read-back and width test. Fixing one does not clear the other, and a future run
that reads "badge map" as the only cause will rebuild a row it should not.
