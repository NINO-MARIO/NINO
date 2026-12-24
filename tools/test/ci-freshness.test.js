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
\nconsole.log('PR freshness watchdog + documentation impact tests: '+passed+' passed');
