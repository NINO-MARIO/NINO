'use strict';
const assert=require('node:assert/strict');
const {assessPullRequest,assessDocsImpact,summarizeWorkflowRun}=require('../ci/pr-freshness.js');
let passed=0;function check(name,fn){fn();passed++;console.log('ok   '+name);}
const sha=n=>String(n).padStart(40,'0');
check('exact event base passes',()=>assert.equal(assessPullRequest({eventBaseSha:sha(1),liveBaseSha:sha(1),comparison:{status:'identical',behind_by:0}}).stale,false));
check('base moved after event is detected',()=>{const r=assessPullRequest({eventBaseSha:sha(1),liveBaseSha:sha(2),comparison:{status:'ahead',behind_by:0}});assert.equal(r.stale,true);assert.match(r.reasons[0],/moved after the PR event/);});
check('PR behind current base is detected',()=>{const r=assessPullRequest({liveBaseSha:sha(1),comparison:{status:'behind',behind_by:3}});assert.equal(r.stale,true);assert.equal(r.behindBy,3);});
check('diverged history is detected',()=>assert.equal(assessPullRequest({liveBaseSha:sha(1),comparison:{status:'diverged',behind_by:1}}).stale,true));
check('head ahead of base is current',()=>assert.equal(assessPullRequest({liveBaseSha:sha(1),comparison:{status:'ahead',behind_by:0}}).stale,false));
check('malformed base SHA fails closed',()=>assert.throws(()=>assessPullRequest({liveBaseSha:'bad',comparison:{status:'ahead',behind_by:0}}),/SHA/));
check('missing and malformed compare data fail closed',()=>{assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:null}),/compare response/);assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:{status:'behind',behind_by:-1}}),/behind_by/);});

check('documentation change is detected',()=>assert.equal(assessDocsImpact({files:['mim/engine/63-adapters.js','docs/MULTI_BRAIN_ARCHITECTURE.md']}).status,'docs-changed'));
check('nested module manual counts as documentation',()=>assert.equal(assessDocsImpact({files:['mim/MANUAL_TH.md']}).status,'docs-changed'));
check('code-only PR requests a documentation review',()=>assert.equal(assessDocsImpact({files:['mim/engine/63-adapters.js'],body:''}).status,'review-required'));
check('explicit reason can declare documentation unnecessary',()=>assert.equal(assessDocsImpact({files:['mim/tests/example.test.js'],body:'<!-- nino-docs: none | reason: test-only assertion coverage; no runtime behavior changed -->'}).status,'not-needed'));
check('short no-documentation reason is not accepted',()=>assert.equal(assessDocsImpact({files:['mim/engine/63-adapters.js'],body:'<!-- nino-docs: none | reason: none -->'}).status,'review-required'));
check('malformed changed-file evidence fails closed',()=>assert.throws(()=>assessDocsImpact({files:null}),/changed file list/));
check('empty changed-file evidence fails closed',()=>assert.throws(()=>assessDocsImpact({files:[]}),/changed file list/));
check('malformed changed-file entry fails closed',()=>assert.throws(()=>assessDocsImpact({files:[null]}),/changed file list/));
const runFixture={id:42,name:'House',conclusion:'success',head_sha:sha(9),head_branch:'feat/example',event:'pull_request',html_url:'https://github.com/NINO-MARIO/NINO/actions/runs/42',pull_requests:[{number:443,head:{sha:sha(9)},base:{ref:'main'}}]};
check('successful workflow report preserves exact SHA and PR association',()=>{const s=summarizeWorkflowRun({run:runFixture,jobs:[{name:'house',conclusion:'success',steps:[{name:'tests',conclusion:'success'}]},{name:'browser',conclusion:'skipped',steps:[]}]});assert.equal(s.needsAttention,false);assert.equal(s.headSha,sha(9));assert.equal(s.pullRequests[0].number,443);assert.deepEqual(s.skippedJobs,['browser']);});
check('failed workflow report identifies failed job and step',()=>{const s=summarizeWorkflowRun({run:{...runFixture,conclusion:'failure'},jobs:[{name:'house',conclusion:'failure',html_url:'https://example.invalid/run',steps:[{name:'Brain tests',conclusion:'failure'}]}]});assert.equal(s.needsAttention,true);assert.equal(s.failedJobs[0].name,'house');assert.equal(s.failedSteps[0].name,'Brain tests');});
check('failed workflow without failed job detail still needs attention',()=>assert.equal(summarizeWorkflowRun({run:{...runFixture,conclusion:'timed_out'},jobs:[{name:'house',conclusion:'cancelled',steps:[]}]}).needsAttention,true));
check('malformed workflow evidence fails closed',()=>{assert.throws(()=>summarizeWorkflowRun({run:{...runFixture,head_sha:'bad'},jobs:[{name:'house'}]}),/identity/);assert.throws(()=>summarizeWorkflowRun({run:runFixture,jobs:[]}),/job evidence/);});
console.log('PR freshness, documentation impact and workflow report tests: '+passed+' passed');
