// Bundle Finder for itch.io: the scraper behind the online page. Each run:
//  1. reads itch.io's Bundles / Co-op / With goal / Sales lists (prices, discounts,
//     end dates, money raised) and the pages of hand-added bundles
//     (extra-bundles.txt) and of new ones;
//  2. discovers bundles itch's lists leave out: every sale and bundle has a number
//     that counts up (itch.io/s/228407, itch.io/b/3019), so it checks each number
//     created since the last run, keeping bundles that are still running;
//  3. refreshes up to --refresh of the oldest saved pages;
//  4. with any time left, walks back through older numbers (--back-range for sales,
//     all co-op bundles), so long-running bundles turn up too.
// Pages and the discovery position are kept in --cache between runs (GitHub's job
// cache). Everything stays within --budget minutes, one request at a time.
//   node scrape.mjs [--out ../site] [--cache dir] [--delay 1500] [--refresh 40]
//                   [--max-age-days 3] [--budget 45] [--back-range 15000]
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
const BUDGET_END = Date.now() + +arg('budget', 45) * 60000;
const BACK_RANGE = +arg('back-range', 15000);
const UA = 'BundleFinder/1.0 (+https://polytricity.itch.io/bundle-finder)';

const LISTS = {
  bundles: 'https://itch.io/bundles',
  coop: 'https://itch.io/bundles/co-op',
  'with-goal': 'https://itch.io/bundles/with-goal',
  sales: 'https://itch.io/sales',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
// one page; follows itch's redirect from /s/<number> to /s/<number>/<name>.
// Returns null for a page that doesn't exist. Pacing adapts: itch.io answers 429
// when asked too fast, so the gap doubles on a 429 and shrinks again after a run
// of successes, settling at the rate itch accepts.
let gap = DELAY, okStreak = 0, throttled = 0;
async function page(url) {
  for (let attempt = 1; ; attempt++) {
    await sleep(gap);
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.status === 429 || r.status >= 500) {
      throttled++; okStreak = 0;
      gap = Math.min(gap * 2, 30000);
      const after = +r.headers.get('retry-after') || 0;
      if (after) await sleep(after * 1000);
      if (attempt < 6) continue;
    }
    if (r.ok) {
      if (++okStreak >= 15 && gap > DELAY) { gap = Math.max(DELAY, Math.round(gap * 0.8)); okStreak = 0; }
      return { text: await r.text(), url: r.url };
    }
    if (r.status === 404 || r.status === 410) return null;
    throw new Error(`${r.status} ${url}`);
  }
}
async function get(url) {
  const p = await page(url);
  if (!p) throw new Error(`404 ${url}`);
  return p.text;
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

const D = { fetched: new Date().toISOString(), lists: {}, extra: [], found: [], details: {} };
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
const outOfTime = () => Date.now() > BUDGET_END;
const save = (p, raw) => {
  const html = trim(raw, /<div class="[a-z_]+_page promotion_page/), ini = init(raw);
  fs.writeFileSync(file(p, '.html'), html);
  fs.writeFileSync(file(p, '.json'), JSON.stringify(ini));
  return { html, ini };
};
const ended = ini => ini && ini.end_date && Date.parse(ini.end_date.replace(' ', 'T') + (/Z$/.test(ini.end_date) ? '' : 'Z')) < Date.now();
// a bundle says "Buy everything for $9"; a sale says "Each item 50% off! or buy everything for $18"
const isBundle = (p, html) => p.startsWith('/b/') ||
  (/class="bundle_price"/.test(html) && !/each item[^!]*% off/i.test(html.replace(/<[^>]*>/g, '')));

// discovery state, kept with the pages
const stateFile = path.join(CACHE, 'discovery.json');
const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : { found: [] };
const maxListed = t => Math.max(0, ...[...paths].filter(p => p.startsWith('/' + t + '/')).map(p => +p.split('/')[2]));
for (const t of ['s', 'b']) {
  if (!state[t]) {
    const top = maxListed(t);
    state[t] = { next: top + 1, low: top, floor: t === 's' ? Math.max(1, top - BACK_RANGE) : 1 };
  }
}
for (const p of state.found) paths.add(p);
D.found = state.found;

let fetched = 0, failed = 0, discovered = 0, checked = 0;
async function fetchPage(p) {
  try { save(p, await get('https://itch.io' + p)); fetched++; }
  catch (e) { failed++; console.warn('skipped', p, e.message); }
}
// check one number; keep it if it is a bundle that is still running
async function check(t, id) {
  checked++;
  let r;
  try { r = await page(`https://itch.io/${t}/${id}`); }
  catch (e) { failed++; console.warn('skipped', t, id, e.message); return true; }
  if (!r) return false;
  const p = new URL(r.url).pathname;
  if (paths.has(p)) return true;
  const ini = init(r.text);
  if (ended(ini)) return true;
  const { html } = save(p, r.text);
  if (!isBundle(p, html)) { fs.rmSync(file(p, '.html')); fs.rmSync(file(p, '.json')); return true; }
  state.found.push(p); paths.add(p); discovered++;
  return true;
}

// 1. hand-added and newly listed bundles (hand-added first: they have no list data)
const extraFirst = (x, y) => D.extra.includes(y) - D.extra.includes(x);
const fresh = [...paths].filter(p => age(p) === Infinity).sort(extraFirst);
for (const p of fresh) { if (outOfTime()) break; await fetchPage(p); }

// 2. every number since the last run, until 30 in a row don't exist yet
for (const t of ['s', 'b']) {
  let misses = 0;
  while (!outOfTime() && misses < 30) {
    misses = (await check(t, state[t].next)) ? 0 : misses + 1;
    state[t].next++;
  }
  state[t].next -= misses;   // the missing ones at the top may just not exist yet
}
console.log(`forward: sales up to ${state.s.next - 1}, co-op bundles up to ${state.b.next - 1}`);

// 3. the oldest saved pages
const stale = [...paths].filter(p => age(p) !== Infinity && age(p) > MAX_AGE).sort((x, y) => age(y) - age(x)).slice(0, REFRESH);
for (const p of stale) { if (outOfTime()) break; await fetchPage(p); }

// 4. back through older numbers with the time that's left, sales and co-op bundles in turn
for (let turn = 0; !outOfTime() && (state.s.low > state.s.floor || state.b.low > state.b.floor); turn++) {
  const t = (turn % 2 === 0 && state.s.low > state.s.floor) || state.b.low <= state.b.floor ? 's' : 'b';
  await check(t, state[t].low);
  state[t].low--;
}
console.log(`backward: sales down to ${state.s.low} (stops at ${state.s.floor}), co-op bundles down to ${state.b.low}`);

// drop discovered bundles that have ended
state.found = state.found.filter(p => {
  const j = fs.existsSync(file(p, '.json')) ? JSON.parse(fs.readFileSync(file(p, '.json'), 'utf8')) : null;
  if (ended(j)) { paths.delete(p); return false; }
  return true;
});
D.found = state.found;
fs.writeFileSync(stateFile, JSON.stringify(state));

let missing = 0;
for (const p of paths) {
  if (!fs.existsSync(file(p, '.html'))) { missing++; continue; }
  const j = fs.readFileSync(file(p, '.json'), 'utf8');
  D.details[p] = { init: j === 'null' ? null : JSON.parse(j), html: fs.readFileSync(file(p, '.html'), 'utf8') };
}
console.log(`pacing: ${throttled} times asked to slow down, ended at one request every ${(gap / 1000).toFixed(1)} s`);
console.log(`pages: ${fetched} fetched, ${checked} numbers checked, ${discovered} new bundles found (${state.found.length} found so far), ${failed} failed, ${missing} still without a page`);

const parser = new DOMParser();
const bundles = buildBundles(D, html => parser.parseFromString('<!DOCTYPE html><html><body>' + html + '</body></html>', 'text/html'));
if (bundles.length < 20) throw new Error(`only ${bundles.length} bundles parsed: itch.io's pages may have changed`);

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'bundles.json'), JSON.stringify({ fetched: D.fetched, bundles }));
for (const f of ['index.html', 'parse.js']) fs.copyFileSync(path.join(root, f), path.join(OUT, f));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`done: ${bundles.length} bundles -> ${OUT}`);
