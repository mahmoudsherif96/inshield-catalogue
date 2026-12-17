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
