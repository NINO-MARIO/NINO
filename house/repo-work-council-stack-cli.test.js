'use strict';

const assert = require('assert');
const cli = require('./repo-work-council-stack-cli.js');

module.exports = (async () => {
  const valid = { repository: 'NINO-MARIO/NINO', pull_request_number: 399, target_base_ref: 'main' };
  const fake = {
    collectStackSnapshot: async (request, options) => ({
      ok: true,
      snapshot: { root_pr_number: request.pull_request_number },
      report: { synthesis: { ready_to_retarget: true, decision: 'ready_for_retarget_review' } },
      seenToken: options.token,
    }),
  };
  assert.strictEqual((await cli.run({ input: '' })).exitCode, 2);
  assert.strictEqual((await cli.run({ input: 'x'.repeat(cli.MAX_INPUT_BYTES + 1) })).exitCode, 2);
  assert.strictEqual((await cli.run({ input: '{' })).exitCode, 2);
  const ready = await cli.run({ input: JSON.stringify(valid), env: { GITHUB_TOKEN: 'secret-not-output' }, collector: fake });
  assert.strictEqual(ready.exitCode, 0);
  assert.strictEqual(ready.output.ok, true);
  assert.strictEqual(JSON.stringify(ready.output).includes('secret-not-output'), false);
  const blocked = await cli.run({ input: JSON.stringify(valid), env: {}, collector: {
    collectStackSnapshot: async () => ({ ok: true, snapshot: {}, report: { synthesis: { ready_to_retarget: false, decision: 'blocked' } } }),
  } });
  assert.strictEqual(blocked.exitCode, 4);
  const unavailable = await cli.run({ input: JSON.stringify(valid), env: {}, collector: {
    collectStackSnapshot: async () => ({ ok: false, errors: ['github_api_http_403'] }),
  } });
  assert.strictEqual(unavailable.exitCode, 3);
  console.log('PASS Council stack CLI assertions');
})();
