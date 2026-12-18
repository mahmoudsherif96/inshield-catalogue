# Plate rules, learned the hard way (18 Dec 2026)

Two rules first. Everything below is how to apply them. Every constant here was measured off
the five live plates in this folder or read out of `compose_plate.py` / `legend.py`, not typed
from memory.

## Rule 1 - Badges drawn must equal legend numbers, counted both ways

Count the discs on the drawing, expand every range in the legend, compare, and state both
numbers in the same line as the plate: "13 badges drawn (1..13) against legend 1, 2, 3-5,
6-8, 9, 10-13 = 13 numbers".

- One number per piece. A range (3-4, 5-8, 10-13) is one pill in the legend and one disc per
  number on the drawing.
- If a supplier splits a piece (1.1, 1.2, 1.3), the plate carries one disc reading 1. The
  split belongs in the kit description, not on the drawing. No live plate splits a piece, so a
  sub-badge convention would be ours alone and invented.
- A supplier legend that disagrees with our row's piece list is a finding for the parent, not
  something to render as-is.

## Rule 2 - Place discs by clearance search, not by eye

Copying the supplier's badge positions puts discs on top of line art, and at phone size a disc
over a line reads as a smudge. `compose_plate.place_badges` does this:

1. Ink mask of the finished drawing: luminance > 140 on the grey ground.
2. Summed-area table over the mask, so a box query is O(1).
3. Search outward from the piece in 3px rings, 36 angles per full ring, and take the first
   point where a 21px half-box holds no ink and no already-placed disc (40px minimum between
   centres).
4. If a component is boxed in, the disc sits outside it and reads as a pointer. That is fine.

## Constants, measured

- Canvas 1116x1116. Ground rgb(84,83,86), flat.
- Title: white, cap top y50, baseline y76, cap height 26. Horizontally centred on x~558
  (measured 558-560 across the five plates).
- InShield lockup: x865-1075, y19-93.
- Art: occupies roughly y105-790 and x83-1016 on the live plates, varying by drawing. The
  compose step places art at a chosen height (600-640px used here) centred on (558, 455-470).
- Legend: first row top y844-846 (846 used here), row pitch 36, pill height 30, radius 15.
  The two columns are laid out from measured text widths and the whole block is centred on
  x~558; there is no fixed column x.
- Badge disc radius 16 (32-33px across).
- Palette, from the spec sheet, not from a sampled plate: badge and pill fill rgb(227,227,229),
  numerals rgb(47,49,51), legend text white. A live plate can be the outlier; sampling one
  inherits the defect instead of the standard. Sample only to confirm the spec was read right.
- Arabic needs raqm (`from PIL import features; features.check('raqm')`) or the glyphs will not
  join.

## Procedure that produced an accepted plate

1. Read the supplier sheet's own printed title, never the product title. sphinx365eg has
   shipped the RS6 sheet under an RS5 Sportback product; one drawing serves both C4 and C4 X,
   and both Range Rover Sport and Vogue 2013-2016.
2. Redraw the art from the sheet (`compose_plate.compose`): dark ink only, so the sheet's white
   title and its lighter watermark drop out; the supplier's own orange badges are masked and
   dilated away; then the ink bbox is fitted into the art area.
3. Place the discs with Rule 2, count with Rule 1, then look at the finished plate at full
   size. A pass line is not evidence: a gate that measures the wrong quantity reports clean
   while shipping defects.
4. Diff against the live plate. Only the drawing region should differ, plus the legend and any
   title change the row's own data requires. Title, lockup and untouched legend entries should
   be pixel-identical (max channel difference 0).
5. Ghost supplier titles (`compose_plate.clear_ghost_title`): the old art's title can sit above
   the erase band. In the band below the title, send everything dimmer than near-white
   (lum < 215) back to ground, which leaves our white title alone.
6. Changing a year in a title (`compose_plate.transplant_digit`): transplant the last glyph from
   a plate whose title already reads the right year, aligned on the baseline. Do not re-type
   the title in a guessed font; the title face is not reproducible from the system fonts
   (best match tested scored 0.58 shape IoU).
