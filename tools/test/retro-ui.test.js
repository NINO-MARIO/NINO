'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const fonts = fs.readFileSync(path.join(root, 'js/fonts.js'), 'utf8');
const doc = fs.readFileSync(path.join(root, 'docs/NINO_RETRO_SCI_FI_KAWAII_UI.md'), 'utf8');
for (const family of ['Itim','Mali','Kodchasan','Pixelify Sans','Silkscreen','VT323','Tiny5','Jersey 10','Chakra Petch']) assert.ok(fonts.includes(family), 'existing font picker must retain '+family);
for (const status of ['in-progress','planned','under-review','experimental','not-ready','complete']) {
  assert.ok(css.includes('[data-status="'+status+'"]'), 'missing status chip variant: '+status);
  assert.ok(doc.includes('`'+status+'`'), 'missing documented meaning for '+status);
}
assert.match(css,/\.nino-status-chip:before/, 'status chip needs a non-color state marker');
assert.match(css,/prefers-reduced-motion:reduce/, 'motion effects need reduced-motion fallback');
assert.match(css,/--nino-micro-font/, 'microtype needs dedicated fallback stack');
assert.match(css,/#nf-sheet \[data-f\]\.on/, 'font picker selected state must be styled');
assert.match(css,/\.nino-status-chip\{[\s\S]*?font:600 12px\/1\.25/, 'status labels must remain readable at 12px or larger');
assert.match(doc,/CSS only styles a state explicitly supplied by a feature/i);
assert.match(doc,/Microtype is for secondary labels only/i);
console.log('retro UI typography/status-chip contract: PASS');
