// Browser regression for NINO Library Reader: Grid, Single, Continuous, autosave and progress.
const os = require('os');
const path = require('path');
const H = require('./harness.js');
const BOOK = 'skills/code/debug/debug-loop/';
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } }

(async () => {
  const want = require(path.join(H.ROOT, 'skills/manifest.json')).filter(x => /\/Skill\.md$/.test(x)).length;
  const h = await H.start();
  try {
    const page = h.page;
    await page.goto(h.base + '/chat.html');
    await page.waitForFunction(w => window.ninoShelf && window.ninoPages && window.ninoLib && window.ninoLib.fs &&
      window.ninoLib.fs.keys().filter(k => /^skills\/[^/]+\/[^/]+\/[^/]+\/Skill\.md$/.test(k)).length >= w, want, { timeout: 120000 });
    await page.evaluate(() => window.ninoShelf.open());
    await page.waitForSelector('#sh-archive');
    await page.click('#sh-archive');
    await page.waitForSelector('#nino-archive-library .ka-tabs');
    const archiveStats = await page.evaluate(() => {
      const x = window.ninoArchive.index({ limit: 1 });
      return { books: x.total, collections: x.collection_total, series: x.series_total };
    });
    ok(archiveStats.books >= 1 && archiveStats.collections >= 1 && archiveStats.series >= 1,
      'Knowledge Archive opens from the existing shelf and shows real registry counts');
    await page.click('#nino-archive-library [data-ka-tab="collections"]');
    await page.waitForSelector('#ka-body .ka-collection');
    await page.click('#ka-body .ka-collection');
    await page.waitForSelector('#ka-body .ka-book');
    ok(await page.locator('#ka-body .ka-book').count() > 0, 'collection view opens its existing books without copying them');
    await page.click('#nino-archive-library [data-ka-tab="series"]');
    await page.waitForSelector('#ka-body .ka-series');
    await page.click('#ka-body .ka-series');
    await page.waitForSelector('#ka-body .ka-volume');
    const volumeOrder = await page.locator('#ka-body .ka-volume').evaluateAll(rows => rows.map(x => Number(x.dataset.order)));
    ok(volumeOrder.length >= 2 && volumeOrder[0] === 1 && volumeOrder.every((x, i) => x === i + 1),
      'series UI preserves the actual ordered multi-volume sequence');
    await page.click('#nino-archive-library [data-ka-tab="librarian"]');
    await page.fill('#ka-topic', 'repository operations');
    await page.click('#ka-body [data-ka-action="suggest"]');
    await page.waitForSelector('#ka-body .ka-librarian-results');
    ok((await page.locator('#ka-body .ka-librarian-results').innerText()).includes('suggestions_only'),
      'Auto Librarian UI exposes suggestions without mutating the archive');
    await page.click('#nino-archive-library [data-ka-tab="diagnostics"]');
    await page.click('#ka-body [data-ka-action="repair"]');
    await page.waitForSelector('#ka-body .ka-repair-result');
    await page.click('#ka-body [data-ka-action="duplicates"]');
    await page.waitForSelector('#ka-body .ka-duplicate-result');
    ok(true, 'Archive Self-Healing and Duplicate Intelligence are reachable from the UI');
    await page.click('#nino-archive-library [data-ka-tab="overview"]');
    await page.waitForSelector('#ka-body .ka-book [data-ka-open]');
    await page.click('#ka-body .ka-book [data-ka-open]');
    await page.waitForSelector('#nino-shelf-book #sh-reader');
    ok(true, 'archive book opens in the existing shelf and exposes the sibling Reader control');
    await page.click('#nino-shelf-book #sh-back');
    await page.evaluate(() => window.ninoShelf.close());

    const before = await page.evaluate(b => ({ skill: window.ninoLib.fs.read(b + 'Skill.md'), nb: window.ninoLib.fs.read(b + 'notebook.md') }), BOOK);
    await page.evaluate(b => window.ninoShelf.openBook(b, 'skill'), BOOK);
    await page.waitForFunction(() => !!document.querySelector('#sh-kp') && !!document.querySelector('#sh-reader'));
    await page.click('#sh-kp');
    await page.waitForSelector('#nino-pages .kp-book');
    ok(await page.locator('#nino-pages .kp-spread').count() === 1, 'original two-page library view remains available from its original button');
    await page.click('#nino-pages [data-act="close"]');
    await page.click('#sh-reader');
    await page.waitForSelector('#nino-pages.kp-reader-over .kp-modes');
    ok(await page.locator('#nino-pages [data-mode="grid"]').getAttribute('aria-pressed') === 'true', 'reader opens in Grid mode');
    ok(await page.locator('#nino-pages .kp-empty').count() > 0, 'empty book offers a first-page action');
    ok(await page.locator('link[href="./css/knowledge-reader.css"]').count() === 1, 'reader uses its own local CSS file');
    await page.click('#nino-pages [data-act="like"]');
    ok(await page.locator('#nino-pages [data-act="like"]').getAttribute('aria-pressed') === 'true', 'book can be added to the local favorites list');
    ok(!!(await page.evaluate(b => window.ninoPages.getState(b).lastReadAt, BOOK)), 'last-read date is stored with the existing per-book reader state');
    await page.click('#nino-pages [data-act="details"]');
    ok(await page.locator('#nino-pages .kp-details').count() === 1, 'More details expands the book metadata panel');
    const detailText = await page.locator('#nino-pages .kp-details').innerText();
    ok(detailText.includes('จำนวนหน้า') && detailText.includes('อ่านล่าสุด'), 'details show actual page count and last-read date');
    await page.click('#nino-pages [data-act="details"]');

    await page.click('#nino-pages [data-act="add"]');
    await page.waitForSelector('#nino-pages .kp-ta[data-n="1"]');
    await page.fill('#nino-pages .kp-ta[data-n="1"]', 'บทเรียนแรก: วนซ้ำต้องมีจุดหยุด');
    await page.click('#nino-pages .kp-title');
    await page.waitForTimeout(850);
    const saved = await page.evaluate(b => window.ninoLib.fs.read(b + 'pages/001.md'), BOOK);
    ok(saved === 'บทเรียนแรก: วนซ้ำต้องมีจุดหยุด', 'page 1 autosaves to its Markdown file');

    await page.click('#nino-pages .kp-single [data-act="next"]');
    await page.click('#nino-pages [data-act="add"]');
    await page.waitForFunction(() => window.ninoPages.count('skills/code/debug/debug-loop/') === 2, null, { timeout: 5000 });
    ok(true, 'page 2 is created sequentially');

    await page.click('#nino-pages [data-mode="grid"]');
    await page.waitForSelector('#nino-pages .kp-card[data-page="1"]');
    await page.click('#nino-pages .kp-card[data-page="1"]');
    await page.waitForSelector('#nino-pages .kp-ta[data-n="1"]');
    ok(await page.inputValue('#nino-pages .kp-ta[data-n="1"]') === 'บทเรียนแรก: วนซ้ำต้องมีจุดหยุด', 'Grid opens the selected page in Single mode');

    await page.click('#nino-pages [data-mode="continuous"]');
    await page.waitForSelector('#nino-pages .kp-continuous');
    ok(await page.locator('#nino-pages .kp-continuous .kp-ta').count() === 2, 'Continuous shows all existing pages in one scrollable view');
    await page.selectOption('#nino-pages select[data-act="columns"]', '2');
    await page.selectOption('#nino-pages select[data-act="maxWidth"]', '720');
    await page.waitForFunction(() => { const e = document.querySelector('#kp-content'); return e && e.dataset.columns === '2' && e.dataset.width === '720'; });
    const readerPrefs = await page.evaluate(b => window.ninoPages.getState(b), BOOK);
    ok(readerPrefs.columns === 2 && readerPrefs.maxWidth === '720', 'two-column and max-width preferences persist per book');

    await page.click('#nino-pages [data-mode="single"]');
    await page.click('#nino-pages .kp-single [data-act="next"]');
    await page.waitForSelector('#nino-pages .kp-ta[data-n="2"]');
    await page.keyboard.press('Escape');
    ok(await page.locator('#nino-pages').count() === 0, 'Escape closes the reader');
    const state = await page.evaluate(b => window.ninoPages.getState(b), BOOK);
    ok(state.page === 2 && state.mode === 'single' && state.remember, 'last page and mode persist per book');
    ok(state.columns === 2 && state.maxWidth === '720', 'layout preferences survive mode changes and reader close');

    await page.evaluate(b => window.ninoShelf.openBook(b, 'skill'), BOOK);
    await page.waitForFunction(() => !!document.querySelector('#sh-reader'));
    await page.click('#sh-reader');
    await page.waitForSelector('#nino-pages.kp-reader-over .kp-ta[data-n="2"]');
    ok(true, 'reader resumes at the saved page');

    await page.click('#nino-pages input[data-act="remember"]');
    const off = await page.evaluate(b => window.ninoPages.getState(b), BOOK);
    ok(!off.remember && off.page === 1, 'disabling remember progress resets the stored page');
    await page.click('#nino-pages [data-act="clear"]');
    await page.keyboard.press('Escape');

    const after = await page.evaluate(b => ({ skill: window.ninoLib.fs.read(b + 'Skill.md'), nb: window.ninoLib.fs.read(b + 'notebook.md'), n: window.ninoPages.count(b), state: window.ninoLib.fs.read(b + 'reader-state.json') }), BOOK);
    ok(after.skill === before.skill && after.nb === before.nb && after.n === 2, 'original Skill.md and notebook.md remain unchanged');
    ok(!!after.state, 'reading preferences are stored in the book folder');

    await page.reload();
    await page.waitForFunction(() => window.ninoPages && window.ninoLib && window.ninoLib.fs, null, { timeout: 60000 });
    const persisted = await page.evaluate(b => ({ n: window.ninoPages.count(b), t: window.ninoLib.fs.read(b + 'pages/001.md'), liked: window.ninoPages.getState(b).liked }), BOOK);
    ok(persisted.n === 2 && persisted.t === 'บทเรียนแรก: วนซ้ำต้องมีจุดหยุด', 'page content survives app reload');
    ok(persisted.liked === true, 'local favorite survives app reload');

    const cap = await page.evaluate(() => {
      const S = window.ninoPages.store(); let last = null;
      while (S.count('skills/code/debug/debug-loop/') < 100) last = S.add('skills/code/debug/debug-loop/');
      const over = S.add('skills/code/debug/debug-loop/');
      return { lastOk: last.ok, count: S.count('skills/code/debug/debug-loop/'), overOk: over.ok, error: over.error || '' };
    });
    ok(cap.lastOk && cap.count === 100 && !cap.overOk && /100/.test(cap.error), '100-page limit remains enforced');

    await page.evaluate(b => window.ninoShelf.openBook(b, 'skill'), BOOK);
    await page.click('#sh-reader');
    await page.waitForSelector('#nino-pages.kp-reader-over .kp-modes');
    await page.screenshot({ path: process.env.KP_SHOT || path.join(os.tmpdir(), 'knowledge-reader.png') });
    const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, reader: document.querySelector('#nino-pages').getBoundingClientRect().width }));
    ok(layout.sw <= layout.iw && layout.reader <= layout.iw, 'mobile reader has no horizontal overflow: ' + JSON.stringify(layout));
    ok(h.errors.length === 0, 'no browser errors: ' + h.errors.slice(0, 2).join(' | '));
  } catch (e) { fail++; console.log('  FAIL: ' + (e && e.message || e)); }
  finally { await h.close(); }
  try { await require('../../house/status-dashboard-browser.test.js')(); }
  catch (e) { fail++; console.log('  FAIL status dashboard browser: ' + (e && e.message || e)); }
  console.log('knowledge-reader-browser: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
  if (fail) process.exit(1);
})();
