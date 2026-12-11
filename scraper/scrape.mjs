// Bundle Finder for itch.io: daily scraper. Downloads itch.io's bundle and
// sale lists and each bundle's page (politely, one at a time), parses them
// with ../parse.js and writes site/: bundles.json + the page itself.
//   node scrape.mjs [--out ../site] [--cache dir] [--delay 600]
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
const CACHE = arg('cache', null);          // optional: reuse pages from a folder (testing)
const DELAY = +arg('delay', 600);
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
    if ((r.status === 429 || r.status >= 500) && attempt < 5) { await sleep(10000 * attempt); continue; }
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
const extraFile = path.join(root, 'extra-bundles.txt');
if (fs.existsSync(extraFile)) {
  for (const line of fs.readFileSync(extraFile, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const m = /itch\.io(\/[bs]\/\d+\/[A-Za-z0-9_-]*)/.exec(line);
    if (m) { D.extra.push(m[1]); paths.add(m[1]); }
  }
}

let n = 0, failed = 0;
for (const p of paths) {
  n++;
  const key = p.replace(/^\/([bs])\/(\d+)\/.*$/, '$1$2');
  try {
    let html, ini;
    const cached = CACHE && path.join(CACHE, key + '.html');
    if (cached && fs.existsSync(cached)) {
      html = fs.readFileSync(cached, 'utf8');
      const j = fs.readFileSync(path.join(CACHE, key + '.json'), 'utf8');
      ini = j === 'null' ? null : JSON.parse(j);
    } else {
      const raw = await get('https://itch.io' + p);
      html = trim(raw, /<div class="[a-z_]+_page promotion_page/);
      ini = init(raw);
    }
    D.details[p] = { init: ini, html };
  } catch (e) { failed++; console.warn('skipped', p, e.message); }
  if (n % 25 === 0) console.log(`${n} / ${paths.size} bundle pages`);
}

const parser = new DOMParser();
const bundles = buildBundles(D, html => parser.parseFromString('<!DOCTYPE html><html><body>' + html + '</body></html>', 'text/html'));
if (bundles.length < 20) throw new Error(`only ${bundles.length} bundles parsed: itch.io's pages may have changed`);

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'bundles.json'), JSON.stringify({ fetched: D.fetched, bundles }));
for (const f of ['index.html', 'parse.js']) fs.copyFileSync(path.join(root, f), path.join(OUT, f));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`done: ${bundles.length} bundles from ${paths.size} pages (${failed} skipped) -> ${OUT}`);
