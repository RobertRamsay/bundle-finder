// Bundle Finder for itch.io: turns itch.io's list pages and bundle pages
// into plain bundle records (JSON-safe: arrays, no Sets).
// Used by the page (offline data.js) and by scraper/scrape.mjs (bundles.json).
(function (root) {
  'use strict';
  const BASE = 'https://itch.io';

  function money(t) {
    if (!t) return null;
    const m = String(t).replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : null;
  }
  function cur(t) { const m = String(t || '').match(/[$€£¥₹]|\b[A-Z]{3}\b/); return m ? m[0] : '$'; }
  const txt = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  const attr = (el, n) => el ? (el.getAttribute(n) || '') : '';
  function utc(s) { return s ? Date.parse(s.replace(' ', 'T') + (/Z$/.test(s) ? '' : 'Z')) : null; }

  function platformsIn(el, out) {
    el.querySelectorAll('[class*="icon-"], .web_flag').forEach(i => {
      const c = i.getAttribute('class') || '';
      if (/windows/.test(c)) out.add('windows');
      if (/apple/.test(c)) out.add('macos');
      if (/tux/.test(c)) out.add('linux');
      if (/android/.test(c)) out.add('android');
      if (/web_flag/.test(c)) out.add('web');
    });
    return out;
  }
  function stats(el) {
    const s = {};
    if (!el) return s;
    const labels = [...el.querySelectorAll('.stat_label')], values = [...el.querySelectorAll('.stat_value')];
    labels.forEach(l => {
      const v = l.parentElement && l.parentElement.querySelector('.stat_value');
      if (v) s[txt(l).toLowerCase()] = txt(v);
    });
    if (labels.length === values.length) labels.forEach((l, i) => s[txt(l).toLowerCase()] = txt(values[i]));
    return s;
  }
  // what a bundle holds, from itch's own wording ("9 games", "6 asset packs", "3 tools", "12 items")
  function contentsOf(noun) {
    const n = String(noun || '').toLowerCase();
    if (!n || /^items?$/.test(n)) return 'mixed';
    if (/asset|pack|kit|\barts?\b|sprite|texture|font|model/.test(n)) return 'assets';
    if (/tool/.test(n)) return 'tools';
    if (/book|comic|ttrpg|supplement|document|zine|adventure/.test(n)) return 'books';
    if (/game/.test(n)) return 'games';
    return 'mixed';
  }
  const inside = (el, sel) => { for (let p = el.parentElement; p; p = p.parentElement) if (p.matches && p.matches(sel)) return true; return false; };

  // D: { lists: {name: html}, extra: [path], details: {path: {init, html}} }
  // parseHtml: html string -> Document
  function buildBundles(D, parseHtml) {
    const bundles = new Map();
    const get = path => {
      if (!bundles.has(path)) bundles.set(path, { path, url: BASE + path, lists: new Set(), order: 1e9, items: [], platforms: new Set(), thumbs: [], authors: [] });
      return bundles.get(path);
    };

    let order = 0;
    for (const [list, html] of Object.entries(D.lists || {})) {
      parseHtml(html).querySelectorAll('.sale_row').forEach(row => {
        const a = row.querySelector('.sale_title a');
        if (!a) return;
        const b = get(attr(a, 'href'));
        b.lists.add(list);
        b.order = Math.min(b.order, order++);
        b.saleType = attr(row, 'data-sale_type');
        b.title = txt(a);
        b.authors = [...row.querySelectorAll('.sale_author a')].map(txt);
        const gc = row.querySelector('.game_count');
        b.itemCount = parseInt(txt(gc)) || b.itemCount;
        const noun = /^\d+\s+(.+?)(?:\s+for\b|\s+-?\d+%|$)/.exec(txt(gc));
        if (noun) b.noun = noun[1];
        const del = row.querySelector('.total_price'), now = gc && gc.querySelector('strong');
        if (del) b.fullPrice = money(txt(del));
        if (now) { b.price = money(txt(now)); b.currency = cur(txt(now)); }
        const sv = row.querySelector('.savings'); if (sv) b.savings = money(txt(sv));
        const rate = row.querySelector('.sale_flag .rate, .rate'); if (rate && b.savings == null) b.savings = money(txt(rate));
        const end = row.querySelector('.date_format'); if (end) b.end = Date.parse(txt(end));
        platformsIn(row, b.platforms);
        b.thumbs = [...row.querySelectorAll('img.game_thumb')].map(i => attr(i, 'data-lazy_src') || attr(i, 'src')).filter(Boolean);
        const st = stats(row.querySelector('.goal_progress_widget'));
        if (st.raised) { b.raised = money(st.raised); b.goal = money(st.goal); }
      });
    }
    for (const p of D.extra || []) get(p).lists.add('extra');
    for (const p of D.found || []) get(p).lists.add('found');   // discovered by number, not on itch's lists

    for (const [path, det] of Object.entries(D.details || {})) {
      const b = get(path);
      const doc = parseHtml(det.html || '');
      const init = det.init || {};
      if (init.start_date) b.start = utc(init.start_date);
      if (init.end_date && !b.end) b.end = utc(init.end_date);
      if (init.group_noun && !b.noun) b.noun = init.group_noun;
      if (!b.noun) {
        // bundles that aren't on itch's lists: the share text says "... for 5 games"
        const share = doc.querySelector('.twitter_link, .bluesky_link');
        const href = share ? attr(share, 'href') : '';
        let text = '';
        try { text = decodeURIComponent((/[?&]text=([^&]*)/.exec(href) || [])[1] || ''); } catch (e) {}
        const m = /\bfor\s+(\d+)\s+([A-Za-z][A-Za-z ]*?)\s*$/.exec(text.split('\n')[0]);
        if (m) { b.noun = m[2]; if (!b.itemCount) b.itemCount = +m[1]; }
      }
      const t = doc.querySelector('.promotion_title'); if (t && !b.title) b.title = txt(t);
      const host = doc.querySelector('.promotion_host');
      if (host && !b.authors.length) b.authors = [...host.querySelectorAll('a')].map(txt);
      const bp = doc.querySelector('.promotion_meta .bundle_price');
      if (bp && b.price == null) { b.price = money(txt(bp)); b.currency = cur(txt(bp)); }
      const reg = doc.querySelector('.promotion_meta .buy_summary span');
      if (reg && b.fullPrice == null) b.fullPrice = money(txt(reg));
      const sv = doc.querySelector('.promotion_meta .savings'); if (sv && b.savings == null) b.savings = money(txt(sv));
      const meta = txt(doc.querySelector('.promotion_meta'));
      if (/pay what you want|name your own price/i.test(meta)) b.pwyw = true;
      if (b.savings == null) { const m = meta.match(/(\d+)%/); if (m) b.savings = +m[1]; }
      // "Buy everything for $9" is a bundle; "Each item 50% off! or buy everything for $18" is a sale
      if (!b.saleType) b.saleType = doc.querySelector('.bundle_rate') || (doc.querySelector('.bundle_price') && !/each item[^!]*% off/i.test(meta)) ? 'bundle' : 'sale';
      // this bundle's own goal stats, not those of the related sales further down
      const goalEl = [...doc.querySelectorAll('.goal_progress_widget')].find(g => !inside(g, '.sale_row'));
      const st = stats(goalEl);
      if (st.raised) { b.raised = money(st.raised); b.goal = money(st.goal); }
      if (st.contributors) b.contributors = money(st.contributors);
      b.description = txt(doc.querySelector('.formatted_description, .promotion_description, .user_formatted'));
      b.items = [...doc.querySelectorAll('.game_grid_widget .game_cell, .bundle_game_grid_widget .game_cell')].filter(c => !inside(c, '.sale_recommendations, .sale_row')).map(c => {
        // big bundles use itch's compact grid: .label a.title and .user_link instead
        const ta = c.querySelector('.game_title a') || c.querySelector('.label a.title');
        const img = c.querySelector('.game_thumb img');
        const it = {
          title: txt(ta), url: attr(ta, 'href'), text: txt(c.querySelector('.game_text')),
          author: txt(c.querySelector('.game_author') || c.querySelector('.user_row')), genre: txt(c.querySelector('.game_genre')),
          price: txt(c.querySelector('.price_value')), platforms: [...platformsIn(c, new Set())],
          thumb: img ? (attr(img, 'data-lazy_src') || attr(img, 'src')) : ''
        };
        it.platforms.forEach(p => b.platforms.add(p));
        return it;
      });
      if (b.items.length && !b.itemCount) b.itemCount = b.items.length;
      // the items' small covers load much faster than the list's full-size GIFs
      const small = b.items.map(i => i.thumb).filter(Boolean).slice(0, 6);
      if (small.length) b.thumbs = small;
    }

    return [...bundles.values()].filter(b => b.title).map(b => {
      b.kind = b.path.startsWith('/b/') || b.lists.has('coop') ? 'coop' : b.saleType === 'sale' ? 'sale' : 'bundle';
      if (b.price == null && b.savings === 100) b.price = 0;
      b.contents = contentsOf(b.noun);
      if (b.savings == null && b.fullPrice && b.price != null) b.savings = Math.round(100 * (1 - b.price / b.fullPrice));
      b.lists = [...b.lists];
      b.platforms = [...b.platforms];
      return b;
    });
  }

  const api = { buildBundles };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BundleParse = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
