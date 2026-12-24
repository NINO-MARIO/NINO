'use strict';
const assert = require('node:assert/strict');
const { createGitHubPrMutationAdapter } = require('../github-pr-mutation-adapter');

(async()=>{
  let received = null;
  const adapter = createGitHubPrMutationAdapter({
    getPullRequest: async () => ({
      state:'open',draft:false,mergeable:true,base:'main',base_sha:'b'.repeat(40),
      head_sha:'a'.repeat(40),checks_head_sha:'a'.repeat(40),
      checks:[{status:'completed',conclusion:'success'}],
    }),
    mergePullRequest: async (number,input) => { received={number,input}; return {merged:true,sha:'c'.repeat(40)}; },
  });
  assert.equal(adapter.mergePullRequest.supportsExpectedHeadSha,true);
  assert.equal(adapter.updateBase.supportsExpectedHeadSha,false);
  const pr=await adapter.getPullRequest(42);
  assert.equal(pr.headSha,'a'.repeat(40));
  assert.equal(pr.checksHeadSha,'a'.repeat(40));
  const result=await adapter.mergePullRequest(42,{expectedHeadSha:'a'.repeat(40),mergeMethod:'squash'});
  assert.equal(result.merged,true);
  assert.equal(received.input.expectedHeadSha,'a'.repeat(40));
  await assert.rejects(()=>adapter.mergePullRequest(42,{expectedHeadSha:'not-a-sha'}),/full expectedHeadSha/);
  await assert.rejects(()=>adapter.updateBase(42,{targetBase:'main'}),/no atomic expected-head/);
  process.stdout.write('github-pr-mutation-adapter: ok\\n');
})().catch(error=>{process.stderr.write(String(error.stack||error)+'\\n');process.exitCode=1;});
