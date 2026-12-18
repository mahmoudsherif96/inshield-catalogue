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
