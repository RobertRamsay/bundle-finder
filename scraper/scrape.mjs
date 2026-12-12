// Bundle Finder for itch.io: daily scraper. Downloads itch.io's bundle and
// sale lists and each bundle's page (politely, one at a time), parses them
// with ../parse.js and writes site/: bundles.json + the page itself.
// Bundle pages are kept in --cache between runs (GitHub's job cache): each run
// fetches the four list pages (prices, discounts, end dates, money raised),
// new bundles, and up to --refresh of the oldest saved pages, within --budget
// minutes, so itch.io gets a few dozen requests a day.
//   node scrape.mjs [--out ../site] [--cache dir] [--delay 1500] [--refresh 40]
//                   [--max-age-days 3] [--budget 20]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { DOMParser } from 'linkedom';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const require = createRequire(import.meta.url);
const { buildBundles } = require(path.join(root, 'parse.js'));

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const OUT = path.resolve(arg('out', path.join(root, 'site')));
const CACHE = path.resolve(arg('cache', path.join(here, '.cache')));
const DELAY = +arg('delay', 1500);
const REFRESH = +arg('refresh', 40);
const MAX_AGE = +arg('max-age-days', 3) * 86400000;
const BUDGET_END = Date.now() + +arg('budget', 20) * 60000;
const UA = 'BundleFinder/1.0 (+https://polytricity.itch.io/bundle-finder)';

const LISTS = {
  bundles: 'https://itch.io/bundles',
  coop: 'https://itch.io/bundles/co-op',
  'with-goal': 'https://itch.io/bundles/with-goal',
  sales: 'https://itch.io/sales',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    await sleep(DELAY);
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.ok) return r.text();
    if ((r.status === 429 || r.status >= 500) && attempt < 5) {
      const after = +r.headers.get('retry-after') || 0;
      await sleep(Math.max(after * 1000, 15000 * attempt));
      continue;
    }
    throw new Error(`${r.status} ${url}`);
  }
}
function trim(html, startRe) {
  const m = startRe.exec(html);
  let s = m ? m.index : Math.max(0, html.indexOf('<body'));
  let e = html.indexOf('<div class="footer', s);
  if (e < 0) e = html.length;
  return html.slice(s, e).replace(/<script[\s\S]*?<\/script>|<svg[\s\S]*?<\/svg>|<style[\s\S]*?<\/style>/g, '');
}
function init(html) {
  const m = /init_(?:Sale|Bundle)\('[^']*', (\{.*?\})\);/.exec(html);
  try { return m ? JSON.parse(m[1]) : null; } catch { return null; }
}

const D = { fetched: new Date().toISOString(), lists: {}, extra: [], details: {} };
const paths = new Set();
for (const [name, url] of Object.entries(LISTS)) {
  console.log('list', url);
  const html = trim(await get(url), /<div class="browse_sales_page/);
  D.lists[name] = html;
  for (const m of html.matchAll(/class="sale_title"><a href="(\/[bs]\/\d+\/[^"]*)"/g)) paths.add(m[1]);
}
// bundles itch.io's lists leave out: scraper/extra-bundles.txt (the online list) and
// the Windows download's extra-bundles.txt (empty unless someone fills it in)
for (const extraFile of [path.join(here, 'extra-bundles.txt'), path.join(root, 'extra-bundles.txt')]) {
if (!fs.existsSync(extraFile)) continue;
  for (const line of fs.readFileSync(extraFile, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const m = /itch\.io(\/[bs]\/\d+\/[A-Za-z0-9_-]*)/.exec(line);
    if (m) { D.extra.push(m[1]); paths.add(m[1]); }
  }
}

fs.mkdirSync(CACHE, { recursive: true });
const keyOf = p => p.replace(/^\/([bs])\/(\d+)\/.*$/, '$1$2');
const file = (p, ext) => path.join(CACHE, keyOf(p) + ext);
const age = p => fs.existsSync(file(p, '.html')) ? Date.now() - fs.statSync(file(p, '.html')).mtimeMs : Infinity;
// new bundles first, then the oldest saved pages past MAX_AGE (at most REFRESH of them)
const all = [...paths];
// hand-added bundles first: they aren't on itch's lists, so without their page there's nothing to show
const extraFirst = (x, y) => D.extra.includes(y) - D.extra.includes(x);
const fresh = all.filter(p => age(p) === Infinity).sort(extraFirst);
const stale = all.filter(p => age(p) !== Infinity && age(p) > MAX_AGE).sort((x, y) => age(y) - age(x)).slice(0, REFRESH);
let fetched = 0, failed = 0, outOfTime = 0;
for (const p of [...fresh, ...stale]) {
  if (Date.now() > BUDGET_END) { outOfTime++; continue; }
  try {
    const raw = await get('https://itch.io' + p);
    fs.writeFileSync(file(p, '.html'), trim(raw, /<div class="[a-z_]+_page promotion_page/));
    fs.writeFileSync(file(p, '.json'), JSON.stringify(init(raw)));
    fetched++;
    if (fetched % 25 === 0) console.log(`${fetched} / ${fresh.length + stale.length} bundle pages`);
  } catch (e) { failed++; console.warn('skipped', p, e.message); }
}
let missing = 0;
for (const p of all) {
  if (!fs.existsSync(file(p, '.html'))) { missing++; continue; }
  const j = fs.readFileSync(file(p, '.json'), 'utf8');
  D.details[p] = { init: j === 'null' ? null : JSON.parse(j), html: fs.readFileSync(file(p, '.html'), 'utf8') };
}
console.log(`bundle pages: ${fetched} fetched (${fresh.length} new, ${stale.length} refreshed), ${failed} failed, ${outOfTime} left for the next run, ${missing} without a page yet`);

const parser = new DOMParser();
const bundles = buildBundles(D, html => parser.parseFromString('<!DOCTYPE html><html><body>' + html + '</body></html>', 'text/html'));
if (bundles.length < 20) throw new Error(`only ${bundles.length} bundles parsed: itch.io's pages may have changed`);

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'bundles.json'), JSON.stringify({ fetched: D.fetched, bundles }));
for (const f of ['index.html', 'parse.js']) fs.copyFileSync(path.join(root, f), path.join(OUT, f));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`done: ${bundles.length} bundles -> ${OUT}`);
