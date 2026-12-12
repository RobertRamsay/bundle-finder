# Bundle Finder for itch.io

Search and filter every itch.io bundle and sale: keywords (titles, creators and every item's title, blurb and genre), discount, price range, price per item, number of items, genre, platform, end date. Sort by discount, price, price per item, items, money raised / buyers (goal bundles), ending soonest, newest.

- **In the browser:** https://polytricity.itch.io/bundle-finder (or https://robertramsay.github.io/bundle-finder/)
- **Offline (Windows):** the download on the itch page. `Update bundles.cmd` fetches the bundles itself with PowerShell.

## How it works

- `parse.js` turns itch.io's Bundles / Sales list pages and each bundle's own page into plain records. The page and the scraper both use it.
- `scraper/scrape.mjs` (Node 22) downloads the lists and bundle pages one at a time and writes `site/bundles.json` plus the page. itch.io's lists only show a selection, so it also discovers bundles by number (every sale and bundle has one that counts up): each run checks the numbers created since the last run and, with time left over, walks back through older ones. Ordinary discounts are skipped; only bundles are kept. `scraper/extra-bundles.txt` adds bundles by hand. `.github/workflows/update.yml` runs it every day and publishes `site/` on GitHub Pages.
- `index.html` reads a local `data.js` when there is one (the Windows download), otherwise the published `bundles.json`.
- `fetch.ps1` / `Update bundles.cmd`: the Windows download's own fetcher (writes `data.js`, caches pages for 20 hours).
- `extra-bundles.txt`: bundle links itch.io's lists leave out.

itch.io doesn't publish how many copies a bundle has sold; only goal bundles show money raised and buyers.

Made by polytricity. Not made by or affiliated with itch.io. MIT licence (see LICENSE).
