'use strict';
const assert=require('node:assert/strict');
const {assessPullRequest}=require('../ci/pr-freshness.js');
let passed=0;function check(name,fn){fn();passed++;console.log('ok   '+name);}
const sha=n=>String(n).padStart(40,'0');
const compare=(status,behind,mergeBase,base=sha(1))=>({status,behind_by:behind,base_commit:{sha:base},merge_base_commit:{sha:mergeBase},head_commit:{sha:sha(3)}});
check('PR on main with exact live ancestry passes',()=>assert.equal(assessPullRequest({eventBaseRef:'main',eventBaseSha:sha(1),liveBaseSha:sha(1),comparison:compare('ahead',0,sha(1))}).stale,false));
check('main moved after event invalidates freshness',()=>{const r=assessPullRequest({eventBaseRef:'main',eventBaseSha:sha(1),liveBaseSha:sha(2),comparison:compare('ahead',0,sha(2),sha(2))});assert.equal(r.stale,true);assert.match(r.reasons.join(' '),/base snapshot does not match current main/);});
check('PR based on a retired feature branch is flagged even when head contains live main',()=>{const r=assessPullRequest({eventBaseRef:'legacy-parent',eventBaseSha:sha(1),liveBaseSha:sha(2),comparison:compare('ahead',0,sha(2))});assert.equal(r.stale,true);assert.match(r.reasons.join(' '),/does not target the moving main base/);});
check('PR behind current main is detected',()=>{const r=assessPullRequest({liveBaseSha:sha(1),comparison:compare('behind',3,sha(3))});assert.equal(r.stale,true);assert.equal(r.behindBy,3);});
check('diverged history is detected',()=>assert.equal(assessPullRequest({liveBaseSha:sha(1),comparison:compare('diverged',1,sha(2))}).stale,true));
check('head ahead of live main is current only when merge-base equals main',()=>assert.equal(assessPullRequest({liveBaseSha:sha(1),comparison:compare('ahead',0,sha(1))}).stale,false));
check('comparison against a stale base SHA is detected',()=>{const r=assessPullRequest({liveBaseSha:sha(1),comparison:compare('ahead',0,sha(1),sha(2))});assert.equal(r.stale,true);assert.match(r.reasons.join(' '),/did not use the exact current main SHA/);});
check('wrong merge-base is detected even when behind count is zero',()=>{const r=assessPullRequest({liveBaseSha:sha(1),comparison:compare('ahead',0,sha(2))});assert.equal(r.stale,true);assert.match(r.reasons.join(' '),/does not descend from the exact current main base/);});
check('malformed live main SHA fails closed',()=>assert.throws(()=>assessPullRequest({liveBaseSha:'bad',comparison:compare('ahead',0,sha(1))}),/SHA/));
check('missing or malformed compare data fails closed',()=>{assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:null}),/compare response/);assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:compare('behind',-1,sha(1))}),/behind_by/);assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:{status:'ahead',behind_by:0,merge_base_commit:{sha:sha(1)}}}),/base SHA/);assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:{status:'ahead',behind_by:0,base_commit:{sha:sha(1)}}}),/merge-base SHA/);});
console.log('Moving-main PR freshness watchdog tests: '+passed+' passed');
