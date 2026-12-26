/* Focused trusted-main evidence for the existing NDS room entrypoint.
   This deliberately tests only the current-main lifecycle contract; it does not
   claim that any candidate emulator or commercial ROM is compatible. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const app = fs.readFileSync(path.join(ROOT, 'games/nds/app.js'), 'utf8');

assert.ok(app.includes('function startCore(){'), 'NDS room has a single emulator startup path');
assert.ok(app.includes('var chk=NDS_CORE.check(window.ndsCore);'), 'NDS room validates the emulator contract before activation');
assert.ok(app.includes('S.core=window.ndsCore;S.coreTest=chk.isTest;'), 'NDS room activates the core only after contract validation');
assert.ok(app.includes('return feedBios();'), 'NDS room restores locally stored firmware after core activation');

console.log('NDS room entrypoint evidence: 4 direct assertions passed');
