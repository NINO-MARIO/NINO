// Unit tests for the NINO Library Reader's isolated per-book progress file.
const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const source = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'knowledge-reader.js'), 'utf8');
const BOOK = 'skills/code/debug/debug-loop/';
const files = new Map();
const F = {
  read: key => files.has(key) ? files.get(key) : undefined,
  write: (key, value) => { if (!F.dropWrites) files.set(key, String(value)); },
  dropWrites: false
};
F.write(BOOK + 'Skill.md', '# Debug Loop');
const S = {
  MAX_PAGES: 100,
  bookOk: dir => {
    dir = String(dir || '');
    if (dir && !dir.endsWith('/')) dir += '/';
    return /^skills\/[^/]+\/[^/]+\/[^/]+\/$/.test(dir) && F.read(dir + 'Skill.md') != null ? dir : null;
  },
  count: dir => { let n = 0; while (n < 100 && F.read(dir + 'pages/' + String(n + 1).padStart(3, '0') + '.md') != null) n++; return n; },
  pathOf: (dir, n) => dir + 'pages/' + String(n).padStart(3, '0') + '.md',
  read: (dir, n) => ({ ok: true, n, text: F.read(dir + 'pages/' + String(n).padStart(3, '0') + '.md') || '' }),
  write: (dir, n, text) => { F.write(dir + 'pages/' + String(n).padStart(3, '0') + '.md', text); return { ok: F.read(dir + 'pages/' + String(n).padStart(3, '0') + '.md') === text }; },
  add: dir => { const n = S.count(dir) + 1; return S.write(dir, n, ''); }
};
const originalOpen = function (dir) { return 'legacy:' + dir; };
const originalClose = function () { return 'legacy-close'; };
const window = { ninoLib: { fs: F }, ninoPages: { store: () => S, count: dir => S.count(dir), open: originalOpen, close: originalClose }, ninoShelf: null };
const context = { window, document: undefined, console, Math, Number, String, Object, Array, Date, isFinite, MutationObserver: undefined };
vm.createContext(context);
vm.runInContext(source, context, { filename: 'js/knowledge-reader.js' });
const P = window.ninoPages;
assert.strictEqual(P.open, originalOpen, 'the original two-page library API is preserved');
assert.strictEqual(P.close, originalClose, 'the original library close API is preserved');
assert.strictEqual(typeof P.openReader, 'function', 'the new Reader has a separate entry point');
assert.strictEqual(typeof P.decorateShelfBook, 'function', 'the new Reader exposes a shelf hook that is safe across script load orders');

assert.strictEqual(JSON.stringify(P.getState(BOOK)), JSON.stringify({ page: 1, mode: 'grid', remember: true, spacing: 'comfortable', columns: 1, maxWidth: 'full', liked: false, lastReadAt: null }));
assert.strictEqual(P.saveState(BOOK, { page: 8, mode: 'continuous', remember: true }).ok, true);
assert.strictEqual(JSON.stringify(P.getState(BOOK)), JSON.stringify({ page: 1, mode: 'continuous', remember: true, spacing: 'comfortable', columns: 1, maxWidth: 'full', liked: false, lastReadAt: null }), 'progress clamps to the next available page');
S.add(BOOK); S.add(BOOK); S.add(BOOK);
assert.strictEqual(P.saveState(BOOK, { page: 3, mode: 'single', remember: true }).ok, true);
assert.strictEqual(JSON.stringify(P.getState(BOOK)), JSON.stringify({ page: 3, mode: 'single', remember: true, spacing: 'comfortable', columns: 1, maxWidth: 'full', liked: false, lastReadAt: null }));
P.saveState(BOOK, { page: 2, mode: 'continuous', remember: false });
assert.strictEqual(JSON.stringify(P.getState(BOOK)), JSON.stringify({ page: 1, mode: 'continuous', remember: false, spacing: 'comfortable', columns: 1, maxWidth: 'full', liked: false, lastReadAt: null }));
P.saveState(BOOK, { page: 2, mode: 'unsupported', remember: true, spacing: 'compact' });
assert.strictEqual(P.getState(BOOK).spacing, 'compact', 'continuous spacing preference persists');
assert.strictEqual(P.getState(BOOK).mode, 'grid', 'unsupported modes fall back to Grid');
P.saveState(BOOK, { page: 2, mode: 'continuous', remember: true, spacing: 'compact', columns: 2, maxWidth: '720' });
assert.strictEqual(P.getState(BOOK).columns, 2, 'two-column preference persists');
assert.strictEqual(P.getState(BOOK).maxWidth, '720', 'reader width preference persists');
P.saveState(BOOK, { page: 2, mode: 'single', remember: true, columns: 3, maxWidth: '999' });
assert.strictEqual(P.getState(BOOK).columns, 1, 'unsupported column counts fall back to one');
assert.strictEqual(P.getState(BOOK).maxWidth, 'full', 'unsupported widths fall back to full width');
const readAt = '2026-12-26T03:40:00.000Z';
assert.strictEqual(P.saveState(BOOK, { page: 2, mode: 'single', remember: true, liked: true, lastReadAt: readAt }).ok, true);
assert.strictEqual(P.getState(BOOK).liked, true, 'favorite state is saved per book');
assert.strictEqual(P.getState(BOOK).lastReadAt, readAt, 'last-read timestamp is saved per book');
P.saveState(BOOK, { page: 2, mode: 'single', remember: true, columns: 2 });
assert.strictEqual(P.getState(BOOK).liked, true, 'partial preference updates preserve the favorite flag');
assert.strictEqual(P.getState(BOOK).lastReadAt, readAt, 'partial preference updates preserve the last-read date');
F.write(BOOK + 'reader-state.json', JSON.stringify({ schema: 2, page: 2, mode: 'grid', remember: true }));
assert.strictEqual(P.getState(BOOK).liked, false, 'older reader-state files migrate with a safe favorite default');
assert.strictEqual(P.getState(BOOK).lastReadAt, null, 'older reader-state files do not invent a date');
const shelfSource = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'shelf.js'), 'utf8');
assert.ok(shelfSource.includes('window.ninoPages.decorateShelfBook(dir)'), 'the original shelf calls the Reader hook when the Reader module loads first');
F.dropWrites = true;
assert.strictEqual(P.saveState(BOOK, { page: 3, mode: 'continuous', remember: true, columns: 2, maxWidth: '480' }).ok, false, 'failed writes are reported');
assert.strictEqual(P.saveState('skills/missing/book/dir/', { page: 1 }).ok, false, 'unknown book paths are rejected');
assert.strictEqual(F.read(BOOK + 'Skill.md'), '# Debug Loop', 'the original Skill.md is never changed');

// Regression guard for the Android home movement frame: geometry must be cached,
// and the bubble must not force synchronous layout while the character walks.
const homePage = fs.readFileSync(path.join(__dirname, '..', '..', 'android', 'app', 'src', 'main', 'assets', 'home', 'index.html'), 'utf8');
const block = re => (homePage.match(re) || [])[1] || '';
const stepBlock = block(/function step\(dt\) \{([\s\S]*?)\n  \}/);
const bubbleBlock = block(/function syncHomeBubble\(\) \{([\s\S]*?)\n  \}/);
const doorBlock = block(/function doorPoint\(\) \{([\s\S]*?)\n  \}/);
assert.ok(stepBlock && !/(clientWidth|clientHeight|getBoundingClientRect)/.test(stepBlock), 'walking step uses cached stage dimensions');
assert.ok(bubbleBlock && !/(getBoundingClientRect|offsetWidth|offsetHeight|clientWidth|clientHeight)/.test(bubbleBlock), 'walking bubble sync avoids forced layout reads');
assert.ok(doorBlock && !/(clientWidth|clientHeight|getBoundingClientRect)/.test(doorBlock), 'door geometry uses cached stage dimensions');
assert.ok(homePage.includes('stageSize.width = W;') && homePage.includes('stageSize.height = H;'), 'stage dimensions refresh outside the animation frame');

console.log('knowledge-reader: PASS');
