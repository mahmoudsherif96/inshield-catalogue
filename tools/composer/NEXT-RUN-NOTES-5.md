# state at 16:00, 2026-12-18 (supersedes NOTES-4)

## the watermark class is closed in the composer
- stamp template: /tmp/b/STAMP-MASK.npy - recovered by intersecting the dark masks of 24
  sheets (identical stamp, differing art). Nothing hand-drawn. KEEP IT.
- the stamp is a constant blend: delta inside the mask -12.3..-13.4, IQR 0..3.5, control 0.0.
- TWO bugs were in the scale path, both fixed:
  1. _scaled_sheet built its carry masks from the OLD ramp (no deadband) -> every plate
     taking the 0.94 retry bypassed the fix. im-ls6: 152,640 scaled vs 4,106 unscaled.
  2. the 1/k contrast restore brightened what leaked. (This is the same restore that
     manufactured ex2's 240k this afternoon.)
- subtraction alone does NOT clear the residue (152,640 -> 152,640); the deadband is what
  clears it. Both are in.
- five stamped plates now: ex2 5,308 / im-ls6 4,036 / cadillac 2,992 / mg-7 658 / (tiggo-8-pro
  not rebuilt). All keep OUR legend with التابلوه. im-ls6 and mg-7 eyeballed at 6x: art whole.
- ink_delta is now measured on the carry masks, mask-excluded, same array: 0.51-10.11%.
  It is a WEAK gate (a downstream loss would pass). The strong one is wmfix.py plate-vs-plate.

## env flags in sheetpath.py
WM_MAX (25000), WM_DB (14), WM_DBW (6), WM_TOL (4), INK_FLOOR (1.0), NOSCALE, WM_WHITEINK (off).

## next
1. Rebuild the 65 into a fresh dir with the current composer (REB2 is stale).
2. Run the fixture across them (wmfix.py: removal off vs on, plate vs plate) as the ship gate.
3. Before-and-after ranking across the 487 -> one message to parent with numbers first.
4. Then the spelling scan: live plates' legend bands for التابلو vs التابلوه, split OURS vs
   HIS-KEPT (hongqi-h9 is HIS-KEPT and carries التابلو; bestune-t99 is HIS-KEPT by the owner's
   instruction). Change nothing until parent decides.

## 16:31 - the 65 are rebuilt (REB3)
- all 65 plates in /tmp/b/REB3, watermark_px max 9,325 (arcfox-alfa-t), none over 25k.
- plate-vs-plate vs REB2: 53 of 65 above 2% ink reduction, worst jetour-x95 27.9%, x70 19.2%,
  f-pace 14.9%. Eyeballed x70 at 1:1 (new vs old) and x95 at 6x: every piece present, lines
  softer, nothing missing.
- two plates fail the composer's 1% ink gate: mercedes-benz-gt-class 1.89%, cle-class 1.73%.
- proposed to parent: raise INK_FLOOR to 2.5%, ship on watermark+fixture, eyeball the nine
  between 5% and 28%. Waiting on their answer.
- REB3.log lost most result lines to the 100s timeouts; the numbers above were measured
  directly off the plates, not parsed from the log.

## still open
- before/after ranking across the 487 (only the 5 stamped ones measured so far).
- spelling scan: التابلو vs التابلوه and الابواب vs الأبواب in the legend band, OURS vs HIS-KEPT.
  hongqi-h9 is HIS-KEPT and carries التابلو. Change nothing without the parent's decision.
- build time: jobs 6 is much faster than jobs 16 on this box (25 plates/100s vs 4).

## 16:49 - clean set REB6 is the candidate
- composer: deadband OFF by default (WM_DB=0); stamp subtraction on; scaled path no longer
  bypasses the fix; per-plate state reset (_reset_state) - without it a parallel batch
  produced different bytes for the same sheet (jaguar-f-pace).
- REB6: 65 plates. watermark 65/65 under 25k, max 24,154 (bestune-t99). ink delta <=0.09% on
  64 of 65; geely-ex2 5.37% (the only plate still built with WM_DB=14 - delete its file and
  rebuild with WM_DB=14 or the next batch run overwrites it at WM_DB=0).
- bestune-t99 at 1:1: no readable SPHINX365 -> ships on the eye test, not the count.
- HIS-KEPT spelling cases confirmed by eye: hongqi-h9, bestune-t99 both read التابلو.

## first steps next run
1. Byte check across all 65: build twice, compare md5, rebuild any that differ, re-measure.
2. Then the 487 ranking (before/after watermark) with the same composer.
3. Spelling scan: legend band, التابلو vs التابلوه and الابواب vs الأبواب, split OURS vs HIS-KEPT.
4. Then the batch message to parent with the two numbers.
