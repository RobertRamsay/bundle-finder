Bundle Finder for itch.io
=========================

Search and filter the bundles and sales on itch.io: keywords (in bundle
titles, creators and every item's title, blurb and genre), discount, price
range, price per item, number of items, genre, platform, end date, new.
Sort by biggest discount, cheapest, cheapest per item, most items, most
raised / most buyers (goal bundles), ending soonest, newest.

Runs in the browser on https://polytricity.itch.io/bundle-finder (updated daily).
This download is the offline Windows version: nothing to install.

1. Double-click "Update bundles.cmd". It downloads itch.io's bundle and
   sale lists and each bundle's page (the first time takes a few minutes;
   pages are kept in the cache folder for 20 hours, so later updates are
   quick), then opens index.html.
2. After that, open index.html any time; run "Update bundles.cmd" again
   for fresh prices.

extra-bundles.txt: itch.io's lists don't show every bundle. Put any bundle
or sale link there (one per line) and it is included.

Notes
- itch.io doesn't publish how many copies a bundle has sold. Goal bundles
  show money raised and number of buyers; those are the only popularity
  figures there are, so "Most raised" / "Most buyers" only rank those.
- "itch's own order" is the order itch.io lists them in.
- Options: Update bundles.cmd -NoSales   (bundles only, quicker)
           Update bundles.cmd -MaxAgeHours 2   (refresh bundle pages sooner)

Not made by or affiliated with itch.io. Made by polytricity (polytricity.itch.io).
MIT licence: see LICENSE.txt. Source: https://github.com/RobertRamsay/bundle-finder
