# Bundle Finder for itch.io: page text

Short description (max 120 chars):
Search and filter every itch.io bundle and sale: keywords, discount, price, per-item price, genre, platform, end date.

## Description (HTML)

<p><strong>itch.io's Bundles page is one long list with no search.</strong> Bundle Finder downloads it, reads every bundle's own page, and gives you a page to search and filter it all.</p>

<h2>Find a bundle by</h2>
<ul>
<li><strong>Keywords</strong> in bundle titles, creators, and every item's title, blurb and genre (<code>-word</code> leaves a word out)</li>
<li><strong>Discount</strong>: discounted only, or a minimum % off</li>
<li><strong>Price range</strong>, and <strong>price per item</strong></li>
<li><strong>Number of items</strong></li>
<li><strong>Genre</strong> of the items inside</li>
<li><strong>Platform</strong>: Windows, macOS, Linux, Android, plays in the browser</li>
<li><strong>Ending soon</strong> or <strong>new</strong></li>
<li>Bundles, co-op bundles, sales, or goal (charity / fundraiser) bundles</li>
</ul>

<h2>Sort by</h2>
<p>Biggest discount, most saved, cheapest, cheapest per item, most items, most raised, most buyers, ending soonest, newest, A to Z, or itch's own order.</p>
<p>itch.io doesn't publish how many copies a bundle has sold. Goal bundles show money raised and buyers, so "most raised" and "most buyers" rank those.</p>

<h2>How to use it</h2>
<ol>
<li>Unzip it anywhere.</li>
<li>Double-click <strong>Update bundles.cmd</strong>. It downloads the bundle lists (the first time takes a few minutes; pages are kept for 20 hours, so later updates are quick) and opens the finder in your browser.</li>
<li>After that, open <strong>index.html</strong> any time, and run Update bundles.cmd again for fresh prices.</li>
</ol>
<p>Not every bundle is on itch's lists: put any bundle link in <strong>extra-bundles.txt</strong> and it is included.</p>
<p>Windows, nothing to install: it uses PowerShell, which comes with Windows, and your web browser.</p>

<p><em>Made by polytricity. Not made by or affiliated with itch.io.</em></p>

## Settings
- Title: Bundle Finder for itch.io
- URL: bundle-finder
- Kind: Downloadable
- Classification: Tools
- Pricing: $0 or donate
- Upload: release/BundleFinder-1.0.0-windows.zip, Windows (butler channel windows, --userversion 1.0.0)
- Cover: promo/cover.png; screenshot: promo/ui_anon.png
- Tags: itch-io, bundles, deals, utility, search
