# Bundle Finder is out: search every itch.io bundle

itch.io's Bundles page is one long list with no search. Bundle Finder reads it, and every bundle's own page, and lets you search and filter the lot, right here in the browser.

## What you can do

- **Search by keyword** across bundle titles, creators, and every item inside: titles, blurbs and genres. Put `-word` to leave a word out.
- **Filter** by discount, price range, price per item, number of items, genre, platform (Windows, macOS, Linux, Android, plays in the browser), ending soon or new, and charity / fundraiser bundles.
- **Sort** by biggest discount, most saved, cheapest, cheapest per item, most items, most raised, most buyers, ending soonest or newest.

One thing it can't do: itch.io doesn't publish how many copies a bundle has sold. Goal bundles show money raised and buyers, so "most raised" and "most buyers" rank those.

## Updated every day

A small job reads itch.io's bundle and sale lists once a day and publishes the result, so the page here is always at most a day old, with nothing to download. Prices, discounts and end dates come fresh every day; each bundle's item list is re-read every few days.

## Offline on Windows too

Prefer your own copy? The Windows download fetches the bundles itself with PowerShell (built into Windows) whenever you run it, and lets you add bundles itch's lists leave out.

## Free and open source

Bundle Finder is free and MIT licensed: the code is on GitHub at https://github.com/RobertRamsay/bundle-finder. If it saves you money on a bundle, a small donation is always appreciated.

Made by polytricity. Not made by or affiliated with itch.io.
