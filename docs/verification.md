# How we verify a deploy

Three rules, each written after it cost us something real.

## 1. A test that asserts a response is not a test of the page

A header check and a status-code check both passed while the admin panel was a
shell for every visitor: the site-wide CSP had no inline allowance and the panel
is a single page whose script lived in the page. Nothing in the suite could see
it, because nothing in the suite rendered the page.

When a route's behaviour is JavaScript, verify it by an interaction in a real
browser: click the thing that only works if the script ran, and look at what
changed. A tab that switches, a field that fills, a count that updates.

## 2. When a test asserts a response and a human would experience a page, the
test needs the page

Same rule from the other side: if you add a header or a policy that governs a
page, the test for it must prove that page can still run its own code. The
hardening suite asserts the admin page carries no inline script, that its script
is a file the policy already allows, and that the public pages stay strict.

## 3. A green deploy is not a landed change on the edge

After a push, the edge keeps serving the previous response for a short while -
around ninety seconds on this site, and it also served a 404 for a brand-new
path during that window. A check that lands inside it produces a false alarm.
Re-check before concluding anything is broken, and never "fix" what the window
is showing.

## 4. The file is not the site

The worker serves `assets/data/catalogue.json` with the panel's published deltas
laid on top, and the deltas win: `featured.electric` replaces the whole list,
`pieces[id]` replaces a row's pieces, `photos[id] = null` deletes a row's
interior. A data change made only in the repo therefore deploys green and
changes nothing a customer sees. Before claiming a data fix is live, read the
served JSON, not the file.

## 5. A publish is visible from another edge up to a minute later

A panel publish writes to KV, and KV is eventually consistent: a request from a
different edge can still be answered from the previous value for up to about
sixty seconds. A fetch made from a script right after pressing publish is
therefore not evidence that the publish failed - it is evidence that it has not
arrived yet. The check that settles it is the stamp: the published document
carries `updated` (or `publishedAt`), so read it again until the stamp moves,
and only then judge the content. This looked exactly like a broken fix twice
while the gallery and slides fixes were being verified; nothing was broken.

## 6. A silent failure is the one to go looking for

The panel had three faults of the same family in one morning, and the order of
their danger is not the order of their noise. A publish that returns 500 gets
reported within minutes. A publish that returns 200, writes half of what it
promised, and shows no error - the reviews aggregate moving while the review
cards did not - can run for days with the owner believing it works, because
nothing complains and the page looks fine. When a fix makes a silent failure
visible, or removes one, that is worth more than making a loud failure quiet.

The practical rule that follows: when one instance of a fault turns up, assume
the shape repeats and go looking before reporting. The gallery read returned the
repo file and never the published overlay; the same three lines were in slides
and in the reviews aggregate, and a fourth area - the reviews cards - sent data
to the repo only, so it never reached the store at all. One report covering all
four took two commits. Four separate discoveries would have taken four, and
three of them would have been found by him rather than by us.

Auditing for it is mechanical: for every field the panel can publish, name the
key in KV that carries it and the served URL that reads it. A field with no key
is either served some other way on purpose (home sections keep their own key and
a last-good render) or it is the bug.

## 7. A truncated label is silent, and so is a page view

Two things that cost nothing to get wrong and everything to miss.

**A gate has to read the rendered text back.** A plate whose legend is cut
mid-word - الكنسا for الكونسول, الشا for a longer word - looks finished to every
check that confirms the text was written. The changan and so-interior plates both
passed that way: the entries were drawn, the file was saved, and the last row was
erased or clipped by a later stage. What caught it was reading the finished image
back and comparing it to the entries it was supposed to carry. Any check that
confirms an instruction rather than its result is a check that cannot fail.

**A page view is not free.** One page view costs 17 KV reads on this worker - 13
after the per-request memo and the 30-second edge cache - because the document,
/theme.css, /fonts.css, catalogue.json, pages-manifest.json, gallery.json,
reviews.json and google-reviews.json each read the published overlay, and some
read it more than once. The free plan allows 100,000 KV reads a day, so a habit of
re-fetching a page to watch for a change burns a day's headroom in an afternoon.
Verify from the asset, not the page: a plate is proved by the served webp's hash,
a row's pieces by the served catalogue.json, and a publish by the stamp moving.
Open a page when the question is genuinely about the rendered page, and then once.
